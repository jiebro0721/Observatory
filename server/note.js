// Also used by the editor. Keep this module independent of layout and Node APIs.
export const noteColors = ['neutral', 'gold', 'mint', 'accent', 'rose']
export const noteLimit = 20000
export const referenceLimit = 256

const object = value => value && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value))
const id = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value) &&
  value !== 'prototype' && !Object.hasOwn(Object.prototype, value)

// References are local locators. Never copy a selection's body, URL or token.
export function cleanNoteReference(value) {
  const invalid = () => { throw new Error('便签引用无效，请重新选择资料或节点') }
  if (!object(value) || !id(value.widgetId)) invalid()
  const { widgetId, recordId, nodeId, side, version, field, start, end } = value
  if (nodeId != null && !id(nodeId)) invalid()
  if (side != null && typeof side !== 'boolean') invalid()
  const ref = { widgetId }
  if (nodeId) {
    ref.nodeId = nodeId
    if (side) ref.side = true
  }
  if (recordId == null) {
    if (!nodeId || [version, field, start, end].some(x => x != null)) invalid()
    return ref
  }
  if (!id(recordId)) invalid()
  ref.recordId = recordId
  if (version != null) {
    if (!Number.isSafeInteger(version) || version < 1) invalid()
    ref.version = version
  }
  if (field != null) {
    if (typeof field !== 'string' || !/^(?:title|text|image|url|date|author|channel|tags|file|table|data|values\.[A-Za-z0-9_-]{1,128})$/.test(field)) invalid()
    ref.field = field
  }
  if (start != null || end != null) {
    if (!['title', 'text'].includes(field) || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start) invalid()
    ref.start = start
    ref.end = end
  }
  return ref
}

export function cleanNoteStyle(value, template = false) {
  if (value == null) return undefined
  if (!object(value)) throw new Error('便签样式无效')
  const style = {}
  if (value.color != null) {
    if (!noteColors.includes(value.color)) throw new Error('请选择便签颜色')
    style.color = value.color
  }
  if (value.opacity != null) {
    if (!Number.isInteger(value.opacity) || value.opacity < 0 || value.opacity > 100) throw new Error('背景不透明度应在 0 到 100 之间')
    style.opacity = value.opacity
  }
  if (!template && value.references != null) {
    if (!Array.isArray(value.references) || value.references.length > referenceLimit) throw new Error('每张便签最多添加 256 个引用')
    const refs = new Map()
    for (const item of value.references) {
      const ref = cleanNoteReference(item)
      refs.set(JSON.stringify(ref), ref)
    }
    style.references = [...refs.values()]
  }
  return Object.keys(style).length ? style : undefined
}
