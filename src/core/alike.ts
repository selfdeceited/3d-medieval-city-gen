/** Whether two plain values say the same. The order of fields does not count, and a field without a value is as good as none. */
export function alike(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every(k => alike(x[k], y[k]))
}
