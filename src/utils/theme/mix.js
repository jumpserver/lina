/**
 * Mix two hex colors. `weight` is the percentage of `color1` in the result.
 * Kept in its own module so the palette and the runtime color helpers can both
 * use it without importing each other.
 */
export function mix(color1, color2, weight) {
  function d2h(d) {
    return d.toString(16)
  }

  function h2d(h) {
    return parseInt(h, 16)
  }

  weight = typeof weight !== 'undefined' ? weight : 50
  let color = '#'

  for (let i = 0; i <= 5; i += 2) {
    const v1 = h2d(color1.substr(i, 2))
    const v2 = h2d(color2.substr(i, 2))
    let val = d2h(Math.floor(v2 + (v1 - v2) * (weight / 100.0)))

    while (val.length < 2) {
      val = '0' + val
    }
    color += val
  }
  return color
}
