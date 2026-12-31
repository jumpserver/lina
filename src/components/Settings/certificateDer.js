const invalid = () => {
  throw new Error('Invalid DER encoding')
}

export function fields(bytes) {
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

export function sequence(bytes) {
  const entries = fields(bytes)
  if (entries.length !== 1 || entries[0].tag !== 0x30) invalid()
  return fields(entries[0].value)
}

// Only public X.509 certificates may leave the input during automatic preview.
// Core verifies the chain and its relationship to the Terminal key.
export function validateCertificateBundle(bundle) {
  const blocks = bundle.trim().split(/^-----END CERTIFICATE-----[ \t]*\r?$/m)
  if (blocks.pop() !== '' || blocks.length < 2 || blocks.length > 6) invalid()
  for (const block of blocks) {
    const lines = block.trim().split(/\r?\n/)
    if (lines.shift() !== '-----BEGIN CERTIFICATE-----') invalid()
    const encoded = lines.join('').replace(/[ \t]/g, '')
    const binary = atob(encoded)
    if (btoa(binary) !== encoded) invalid()
    const parts = sequence(Uint8Array.from(binary, (c) => c.codePointAt(0)))
    if (
      parts.length !== 3 ||
      parts[0].tag !== 0x30 ||
      parts[1].tag !== 0x30 ||
      parts[2].tag !== 0x03 ||
      parts.some((part) => !part.value.length)
    ) {
      invalid()
    }
  }
}
