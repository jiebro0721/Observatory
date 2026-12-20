// Check the parsed tree before UI serialization (Infinity would become null)
// and on the host. A stored version may already contain a rounded integer.
export function validateData(input, stored = false) {
  function visit(value, depth) {
    if (depth > 32) throw new Error('JSON 嵌套层数过多')
    if (Array.isArray(value)) value.forEach(item => visit(item, depth + 1))
    else if (value && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value))) {
      for (const [key, item] of Object.entries(value)) {
        if (['__proto__', 'constructor', 'prototype'].includes(key)) throw new Error('JSON 键名无效')
        visit(item, depth + 1)
      }
    } else if (!depth) throw new Error('请填写 JSON 对象或数组')
    else if (typeof value === 'number') {
      if (!Number.isFinite(value)) throw new Error('JSON 数值超出可表示范围，请用双引号将其写为字符串')
      if (!stored && Number.isInteger(value) && !Number.isSafeInteger(value)) {
        throw new Error('JSON 整数超出安全范围，请用双引号将其写为字符串')
      }
    } else if (value !== null && !['string', 'boolean'].includes(typeof value)) throw new Error('JSON 值无效')
  }
  visit(input, 0)
  return input
}
