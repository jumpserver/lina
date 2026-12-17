import CryptoJS from 'crypto-js'
import JSEncrypt from 'jsencrypt'

const formats = {
  'PRIVATE KEY': 'PKCS#8',
  'RSA PRIVATE KEY': 'PKCS#1',
  'EC PRIVATE KEY': 'SEC1',
  'DSA PRIVATE KEY': 'OpenSSL'
}
const curves = {
  '2a8648ce3d030107': ['secp256r1', 256],
  '2b81040022': ['secp384r1', 384],
  '2b81040023': ['secp521r1', 521],
  '2b8104000a': ['secp256k1', 256]
}
const invalid = () => {
  throw new Error('Invalid private key')
}
const hex = (bytes) => CryptoJS.lib.WordArray.create(bytes).toString()

// Read only the DER fields needed to identify the key and locate its public part.
function fields(bytes) {
  const result = []
  for (let i = 0; i < bytes.length; ) {
    const tag = bytes[i++]
    let length = bytes[i++]
    if (length >= 128) {
      const count = length - 128
      if (count < 1 || count > 3) invalid()
      length = 0
      for (let n = 0; n < count; n++) length = length * 256 + bytes[i++]
    }
    if (!Number.isInteger(length) || i + length > bytes.length || result.length > 16) invalid()
    result.push({ tag, value: bytes.subarray(i, i + length) })
    i += length
  }
  return result
}

function sequence(bytes) {
  const entries = fields(bytes)
  if (entries.length !== 1 || entries[0].tag !== 0x30) invalid()
  return fields(entries[0].value)
}

function fingerprint(spki) {
  return CryptoJS.SHA256(spki).toString().toUpperCase().match(/../g).join(':')
}

function rsaSummary(content, parts) {
  if (parts.length !== 9 || parts.some((item) => item.tag !== 2 || !item.value.length)) invalid()
  const rsa = new JSEncrypt()
  rsa.setPrivateKey(content)
  const key = rsa.getKey()
  if (!key?.d || !key.p || !key.q || !key.n || !key.e) invalid()
  return {
    algorithm: 'RSA',
    key_size: key.n.bitLength(),
    curve: '',
    fingerprint_sha256: fingerprint(CryptoJS.enc.Base64.parse(rsa.getPublicKeyB64()))
  }
}

function ecSummary(parts, curveOid) {
  if (
    parts[0]?.tag !== 2 ||
    parts[0].value[0] !== 1 ||
    parts[1]?.tag !== 4 ||
    !parts[1].value.length
  ) {
    invalid()
  }
  const params = parts.find((item) => item.tag === 0xa0)
  const oid = curveOid || (params && fields(params.value)[0]?.value)
  if (!oid) invalid()
  const curve = curves[hex(oid)]
  const pub = parts.find((item) => item.tag === 0xa1)
  if (!curve || !pub) return { partial: true }
  const [name, bits] = curve
  if (parts[1].value.length > Math.ceil(bits / 8)) invalid()
  const point = fields(pub.value)[0]
  if (point?.tag !== 3 || point.value[0] !== 0) invalid()
  if (point.value[1] !== 4) return { partial: true } // Compressed EC point.
  if (point.value.length !== 2 + 2 * Math.ceil(bits / 8)) invalid()
  // SubjectPublicKeyInfo for an uncompressed EC point, including the named curve.
  const der = (tag, body) => [
    tag,
    ...(body.length < 128 ? [body.length] : [129, body.length]),
    ...body
  ]
  const ecPublicKey = [0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01]
  const algorithm = der(0x30, [...der(6, ecPublicKey), ...der(6, oid)])
  const spki = der(0x30, [...algorithm, ...der(3, point.value)])
  return {
    algorithm: 'EC',
    key_size: bits,
    curve: name,
    fingerprint_sha256: fingerprint(CryptoJS.lib.WordArray.create(new Uint8Array(spki)))
  }
}

async function pkcs8Summary(bytes, parts, content) {
  if (parts[1]?.tag !== 0x30 || parts[2]?.tag !== 4 || !parts[2].value.length) invalid()
  const [oid, params] = fields(parts[1].value)
  if (oid?.tag !== 6 || !oid.value.length) invalid()
  const id = hex(oid.value)
  if (id === '2a864886f70d010101') return rsaSummary(content, sequence(parts[2].value))
  if (id === '2a8648ce3d0201') return ecSummary(sequence(parts[2].value), params?.value)
  const algorithm = { '2b6570': 'Ed25519', '2b6571': 'Ed448' }[id]
  // DSA, DH, RSA-PSS and X25519/X448 are parsed by the server on save.
  if (!algorithm || !globalThis.crypto?.subtle) return { partial: true }
  try {
    const key = await crypto.subtle.importKey('pkcs8', bytes, algorithm, true, ['sign'])
    const { kty, crv, x } = await crypto.subtle.exportKey('jwk', key)
    const pub = await crypto.subtle.importKey('jwk', { kty, crv, x }, algorithm, true, ['verify'])
    const spki = await crypto.subtle.exportKey('spki', pub)
    return {
      algorithm,
      key_size: null,
      curve: '',
      fingerprint_sha256: fingerprint(CryptoJS.lib.WordArray.create(spki))
    }
  } catch (error) {
    if (error.name === 'NotSupportedError') return { partial: true }
    invalid()
  }
}

export async function previewPrivateKey(content, filename, allowEncrypted = false) {
  // An issuer (e.g. UKey) may accept passphrase-protected PEM keys. The
  // browser identifies their envelope only and never requests the passphrase.
  if (allowEncrypted) {
    const legacy =
      /^-----BEGIN (RSA|EC|DSA) PRIVATE KEY-----\r?\nProc-Type: 4,ENCRYPTED\r?\nDEK-Info: [A-Z0-9-]+,[a-fA-F0-9]+\r?\n\r?\n([A-Za-z0-9+/=\s]+)\n-----END \1 PRIVATE KEY-----$/.exec(
        content.trim()
      )
    const pkcs8 =
      /^-----BEGIN ENCRYPTED PRIVATE KEY-----\r?\n([A-Za-z0-9+/=\s]+)\n-----END ENCRYPTED PRIVATE KEY-----$/.exec(
        content.trim()
      )
    if (legacy || pkcs8) {
      const bytes = Uint8Array.from(atob(legacy ? legacy[2] : pkcs8[1]), (c) => c.charCodeAt(0))
      if (bytes.length === 0) invalid()
      if (pkcs8) {
        const parts = sequence(bytes)
        if (parts.length !== 2 || parts[0].tag !== 0x30 || parts[1].tag !== 4) invalid()
      }
      return {
        encrypted: true,
        format: pkcs8 ? 'PKCS#8' : 'OpenSSL',
        filename,
        size_bytes: new TextEncoder().encode(content).length
      }
    }
  }
  const pem = /^-----BEGIN ([A-Z ]+)-----\r?\n([A-Za-z0-9+/=\s]+)\n-----END \1-----$/.exec(
    content.trim()
  )
  const format = pem && formats[pem[1]]
  if (!format) invalid()
  const bytes = Uint8Array.from(atob(pem[2]), (c) => c.charCodeAt(0))
  const parts = sequence(bytes)
  if (parts[0]?.tag !== 2 || parts[0].value.length !== 1) invalid()
  let summary
  if (format === 'PKCS#8') summary = await pkcs8Summary(bytes, parts, content)
  else if (format === 'PKCS#1') summary = rsaSummary(content, parts)
  else if (format === 'SEC1') summary = ecSummary(parts)
  else if (parts.length === 6 && parts.every((item) => item.tag === 2)) summary = { partial: true }
  else invalid()
  return { ...summary, format, filename, size_bytes: new TextEncoder().encode(content).length }
}
