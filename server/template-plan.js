// The Studio and the server must agree about every position before a write.
// No IDs are allocated here, and no templates are loaded from client input.
export const widgetLimit = 32

function unsupported(value, component = false) {
  // Earlier templates have no format tag. Component.version is an edit count.
  const keys = component ? ['schema','schemaVersion'] : ['schema','schemaVersion','version']
  return keys.some(key => value && Object.hasOwn(value,key) && value[key] !== 1)
}

export function templateProblem(template) {
  if (typeof template?.id !== 'string' || !template.id) return '模板不存在，请重新选择'
  const {layout} = template
  const versionError = '无法识别模板版本，请升级观测站'
  if (unsupported(template) || unsupported(layout)) return versionError
  const invalid = '模板布局无效，请重新保存模板'
  if (![1,2].includes(layout?.columns) || !Array.isArray(layout.widgets)) return invalid
  if (layout.widgets.length > widgetLimit) return '模板超过 32 个组件上限'
  for (const w of layout.widgets) {
    if (unsupported(w) || unsupported(w?.component,true)) return versionError
    if (typeof w?.type !== 'string' || !w.type || typeof w.title !== 'string' || !w.title.trim()) return invalid
  }
}

export function planTemplate(current, template, mode) {
  if (mode !== 'append' && mode !== 'replace') return {error:'请选择追加或替换'}
  const error = templateProblem(template)
  if (error) return {error}
  const incoming = template.layout.widgets, before = current.widgets
  const append = mode === 'append'
  const columns = append || before.some(w=>w.locked) ? current.columns : template.layout.columns
  const keep = before.filter(w=>append || w.locked || (w.type==='notes' && w.content))
  const count = keep.length + incoming.length
  if (count > widgetLimit) return {error:'应用后会超过 32 个组件上限',count}
  if (!incoming.length && count === before.length && columns === current.columns) {
    return {error:append?'空白模板没有可追加的组件':'替换后面板没有变化'}
  }

  const slots = Array(count).fill(null)
  for (const [index,w] of before.entries()) {
    if (!append && !w.locked) continue
    if (index >= count) return {error:'模板组件太少，无法填满锁定组件前的位置。'}
    slots[index] = w
  }
  // Leave unlocked handwritten notes in place where possible. Pack them from
  // the end on a shorter panel so they keep their order relative to each other.
  if (!append) {
    let end = count
    for (let i=before.length-1; i>=0; i--) {
      const w = before[i]
      if (w.locked || w.type!=='notes' || !w.content) continue
      end = Math.min(i,end-1)
      while (slots[end]) end--
      slots[end] = w
    }
  }
  let next = 0
  return {columns, slots:slots.map(w=>w ? {widget:w,added:false} : {widget:incoming[next++],added:true})}
}
