// The Studio and the server must agree about every position before a write.
// Persistent widget IDs are allocated only when applying a saved template.
import { boardOptions, boardsOf, checkBoards, setPosition } from './board-layout.js'

export const widgetLimit = 32
export const hasWriting = w=>w.type==='notes' && !!(w.content || w.noteStyle?.references?.length)

export function unsupported(value, component = false) {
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
  try {
    boardOptions(layout)
    for (const b of layout.boards ?? []) if (unsupported(b)) return versionError
    for (const w of layout.widgets) {
      if (typeof w?.type !== 'string' || !w.type || typeof w.title !== 'string' || !w.title.trim()) return invalid
      if (unsupported(w.component,true) || [w,w.path,w.noteStyle,w.side,w.side?.path,w.component?.design].some(x=>unsupported(x)))
        return versionError
      setPosition({},w)
      if (w.side!==undefined) {
        if (!w.side || typeof w.side!=='object' || Array.isArray(w.side)) return invalid
        setPosition({},w.side)
      }
    }
    checkBoards(layout)
  } catch (error) { return error.message }
}

// Keep board IDs used by existing widgets and remap collisions on incoming
// boards. Groups are local to one design and must not join existing groups.
function combine(current, incoming, keep, append) {
  const options={}
  const remap=new Map(), groups=new Map()
  const oldGroups=new Set(keep.flatMap(w=>[w.group,w.side?.group]).filter(Boolean))
  const taken=new Set([...oldGroups,...incoming.widgets.flatMap(w=>[w.group,w.side?.group])])
  let serial=1
  function available(prefix, used) {
    while (used.has(prefix+serial)) serial++
    return prefix+serial++
  }
  if (current.boards || incoming.boards) {
    const used=new Set(keep.flatMap(w=>[w.board ?? 'main',w.side?.board]))
    const old=boardsOf(current).filter(b=>append || used.has(b.id))
    const boards=new Map(old.map(b=>[b.id,b]))
    const ids=new Set([...boards.keys(),...boardsOf(incoming).map(b=>b.id)])
    for (const b of boardsOf(incoming)) {
      const existing=boards.get(b.id)
      if (!existing) boards.set(b.id,b)
      else if (b.id!=='main' && existing.title!==b.title) {
        const id=available('board-',ids)
        remap.set(b.id,id)
        boards.set(id,{id,title:b.title})
      }
    }
    options.boards=[...boards.values()].sort((a,b)=>Number(b.id==='main')-Number(a.id==='main'))
  }
  const side=append ? current.sideIndependent ?? incoming.sideIndependent : incoming.sideIndependent
  if (side!==undefined) options.sideIndependent=side
  function place(w) {
    const out={...w}
    if (remap.has(w.board)) out.board=remap.get(w.board)
    if (oldGroups.has(w.group)) {
      if (!groups.has(w.group)) groups.set(w.group,available('group-',taken))
      out.group=groups.get(w.group)
    }
    return out
  }
  const widgets=incoming.widgets.map(w=>w.side ? {...place(w),side:place(w.side)} : place(w))
  return {options:boardOptions(options),widgets}
}

export function planTemplate(current, template, mode) {
  if (mode !== 'append' && mode !== 'replace') return {error:'请选择追加或替换'}
  const error = templateProblem(template)
  if (error) return {error}
  const before = current.widgets
  const append = mode === 'append'
  const columns = append || before.some(w=>w.locked) ? current.columns : template.layout.columns
  const keep = before.filter(w=>append || w.locked || hasWriting(w))
  const count = keep.length + template.layout.widgets.length
  if (count > widgetLimit) return {error:'应用后会超过 32 个组件上限',count}
  let merged
  try { merged=combine(current,template.layout,keep,append) }
  catch (error) { return {error:error.message} }
  const {options,widgets:incoming}=merged
  if (!incoming.length && count === before.length && columns === current.columns &&
      JSON.stringify(options)===JSON.stringify(boardOptions(current))) {
    return {error:append?'空白模板没有可追加的组件':'替换后面板没有变化'}
  }

  const slots = Array(count).fill(null)
  const free = current.boards || before.some(w=>w.x!==undefined || w.y!==undefined)
  for (const [index,w] of before.entries()) {
    if (!append && !w.locked) continue
    if (index>=count && free) continue
    if (index >= count) return {error:'模板组件太少，无法填满锁定组件前的位置。'}
    slots[index] = w
  }
  // A free board can pack locked widgets too. Their coordinates, including an
  // implicit z-index, are preserved at application time.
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
  return {columns,...options,slots:slots.map(w=>w ? {widget:w,added:false} : {widget:incoming[next++],added:true})}
}
