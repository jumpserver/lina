export class ObjectLocalStorage {
  constructor(key, attr) {
    this.key = key
    this.attr = attr
  }

  b64(val) {
    return btoa(unescape(encodeURIComponent(val)))
  }

  getObject() {
    try {
      const value = JSON.parse(window.localStorage.getItem(this.key))
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
    } catch {
      // Storage can be blocked or contain a malformed preference.
      return {}
    }
  }

  get(attr, defaults) {
    const obj = this.getObject(this.key)
    if (!attr && this.attr) {
      attr = this.attr
    }
    const attrSafe = this.b64(attr)
    const val = obj[attrSafe]
    if (val === undefined) {
      return defaults
    }
    return val
  }

  set(attr, value) {
    const obj = this.getObject(this.key)
    if (value === undefined && this.attr) {
      value = attr
      attr = this.attr
    }
    const attrSafe = this.b64(attr)
    obj[attrSafe] = value
    const stored = JSON.stringify(obj)
    try {
      window.localStorage.setItem(this.key, stored)
      return true
    } catch {
      // Optional preferences can ignore this. Explicit saves need to report a failed write.
      return false
    }
  }
}
