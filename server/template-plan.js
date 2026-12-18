// The Studio and the server must agree about every position before a write.
// Persistent widget IDs are allocated only when applying a saved template.
import { autoPosition, placementOffset, preservePosition, projectedPosition, setPosition, sharedLayout } from './board-layout.js'

export const widgetLimit = 32
export const hasWriting = w=>w.type==='notes' && !!(w.content || w.noteStyle?.references?.length)

export function unsupported(value, component = false) {
  // Earlier templates have no format tag. Component.version is an edit count.
  const keys = component ? ['schema','schemaVersion'] : ['schema','schemaVersion','version']
  return keys.some(key => value && Object.hasOwn(value,key) && value[key] !== 1)
}

export function templateProblem(template) {
  if (typeof template?.id !== 'string' || !template.id) return '模板不存在，请重新选择'
  const layout = sharedLayout(template.layout)
  const versionError = '无法识别模板版本，请升级观测站'
  if (unsupported(template) || unsupported(layout)) return versionError
  const invalid = '模板布局无效，请重新保存模板'
  if (![1,2].includes(layout?.columns) || !Array.isArray(layout.widgets)) return invalid
  if (layout.widgets.length > widgetLimit) return '模板超过 32 个组件上限'
  try {
    for (const w of layout.widgets) {
      if (typeof w?.type !== 'string' || !w.type || typeof w.title !== 'string' || !w.title.trim()) return invalid
      if (unsupported(w.component,true) || [w,w.path,w.noteStyle,w.component?.design].some(x=>unsupported(x)))
        return versionError
      setPosition({},w)
    }
  } catch (error) { return error.message }
}

// Rename a whole incoming group if it would join a retained group. Avoid
// names already in use by any other group in the same template.
function separateGroups(keep, incoming) {
  const taken=new Set(keep.map(w=>w.group))
  const reserved=new Set([...taken,...incoming.map(w=>w.group)])
  const names=new Map()
  let serial=1
  return incoming.map(w=>{
    if (!w.group || !taken.has(w.group)) return w
    if (!names.has(w.group)) {
      while (reserved.has(`group-${serial}`)) serial++
      names.set(w.group,`group-${serial++}`)
    }
    return {...w,group:names.get(w.group)}
  })
}

// Grid presets flow into the available slots. For a mix of grid and free
// positions, keep the source geometry together even when slot indices change.
function placePreset(slots, columns, layout) {
  const mixed=layout.widgets.some(w=>!autoPosition(w))
  const occupied=[], additions=[]
  for (const [i,slot] of slots.entries()) {
    const frame=projectedPosition({columns},slot.widget,i)
    if (!slot.added) occupied.push(frame)
    else {
      const target=mixed?projectedPosition(layout,slot.widget,additions.length):frame
      additions.push({slot,frame,target})
    }
  }
  const offset=placementOffset(additions.map(a=>a.target),occupied)
  for (const {slot,frame,target} of additions) {
    const patch={}
    if (target.x!==frame.x) patch.x=target.x
    if (target.y+offset!==frame.y) patch.y=target.y+offset
    if (target.width!==frame.width) patch.width=target.width
    slot.widget={...slot.widget}
    setPosition(slot.widget,patch)
  }
}

export function planTemplate(current, template, mode) {
  if (mode !== 'append' && mode !== 'replace') return {error:'请选择追加或替换'}
  const error = templateProblem(template)
  if (error) return {error}
  current=sharedLayout(current)
  const layout=sharedLayout(template.layout)
  const before = current.widgets
  const append = mode === 'append'
  const columns = append || before.some(w=>w.locked) ? current.columns : layout.columns
  const keep = before.filter(w=>append || w.locked || hasWriting(w))
  const count = keep.length + layout.widgets.length
  if (count > widgetLimit) return {error:'应用后会超过 32 个组件上限',count}
  const incoming=separateGroups(keep,layout.widgets)
  if (!incoming.length && count === before.length && columns === current.columns) {
    return {error:append?'空白模板没有可追加的组件':'替换后面板没有变化'}
  }

  const slots = Array(count).fill(null)
  const free = before.some(w=>w.x!==undefined || w.y!==undefined)
  for (const [index,w] of before.entries()) {
    if (!append && !w.locked) continue
    if (index>=count && free) continue
    if (index >= count) return {error:'模板组件太少，无法填满锁定组件前的位置。'}
    slots[index] = w
  }
  // A free board can pack locked widgets too. Project their original position
  // before placing any new widgets so preview and application agree.
  if (!append) {
    let end = count
    for (let i=before.length-1; i>=0; i--) {
      const w = before[i]
      if (w.locked ? i<count : !hasWriting(w)) continue
      end = Math.min(i,end-1)
      while (slots[end]) end--
      slots[end] = w
    }
  }
  let next = 0
  const planned=slots.map((w,i)=>{
    if (!w) return {widget:incoming[next++],added:true}
    if (!w.locked || before[i]===w) return {widget:w,added:false}
    const widget={...w}
    preservePosition(current,w,before.indexOf(w),{columns},widget,i)
    return {widget,original:w,added:false}
  })
  const autoPlace=incoming.some(autoPosition)
  if (autoPlace && (keep.length || columns!==layout.columns)) {
    try { placePreset(planned,columns,layout) }
    catch (error) { return {error:error.message} }
  }
  return {columns,slots:planned,autoPlace}
}
