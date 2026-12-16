import { projectPath, widgetRecords } from './projection.js'

// Also used by the client and template preview. An absent boards list is a
// legacy layout, so a read never needs to materialize a board or coordinates.
export const boardLimit = 32
export const boardsOf = layout => layout.boards ?? [{id:'main',title:'画板 1'}]
export const dimensions = ['x','y','width','height','z']
export const geometryKeys = [...dimensions,'contentScale','hidden','group','board','path']

export function projectedPosition(layout, widget, index) {
  const columns = layout.columns === 2 ? 2 : 1
  return {
    x:widget.x ?? (index % columns) * 504,
    y:widget.y ?? Math.floor(index / columns) * 444,
    width:widget.width ?? (columns === 2 ? 480 : 840),
    height:widget.height ?? 420,
    z:widget.z ?? index,
  }
}

function position(layout, w, index) {
  return {...projectedPosition(layout,w,index),board:w.board??'main',group:w.group??'',hidden:!!w.hidden}
}

function sidebarPath(w, records) {
  if (w.path) return structuredClone(w.path)
  if (['path','timeline'].includes(w.component?.kind || w.type) && !w.component?.design)
    return projectPath(w,widgetRecords(w,records))
}

// Start a new sidebar from the visible layout. Reopening a saved sidebar
// keeps its own scale, including an implicit 100%, and all manual overrides.
export function snapshotSide(layout, w, index, records=[]) {
  const side={...position(layout,w,index),...w.side}
  if (!w.side && w.contentScale!=null) side.contentScale=w.contentScale
  if (!side.path) {
    const path=sidebarPath(w,records)
    if (path) side.path=path
  }
  return {...w,side}
}

// A component added after the split also needs its own sidebar. For older
// partial snapshots, freeze only defaults a main layout change would move.
export function preserveSidebar(project, next, pinned=w=>w.locked) {
  const before=project.layout
  if (!before.sideIndependent || !next.sideIndependent) return next
  const indices=new Map(before.widgets.map((w,i)=>[w.id,i]))
  const widgets=next.widgets.map((w,i)=>{
    const index=indices.get(w.id)
    if (index===undefined) return snapshotSide(next,w,i,project.records)
    const old=before.widgets[index]
    if (pinned(old) || (old.side && !w.side)) return w
    const previous=position(before,old,index), current=position(next,w,i), patch={}
    for (const key of Object.keys(previous)) {
      if (w.side?.[key]===undefined && previous[key]!==current[key]) patch[key]=previous[key]
    }
    if (!w.side?.path && !old.side?.path && old.path!==w.path && JSON.stringify(old.path)!==JSON.stringify(w.path)) {
      const path=sidebarPath(old,project.records??[])
      if (path) patch.path=path
    }
    return Object.keys(patch).length ? {...w,side:{...w.side,...patch}} : w
  })
  return {...next,widgets}
}

function validId(id) {
  return typeof id==='string' && id.length>0 && id.length<=128 && id.isWellFormed() &&
    !/[\s\p{Cc}\p{Bidi_Control}]/u.test(id) && !Object.hasOwn(Object.prototype,id) && id!=='prototype'
}

export function boardOptions(input) {
  const options = {}
  if (input.boards!==undefined) {
    if (!Array.isArray(input.boards) || !input.boards.length || input.boards.length>boardLimit)
      throw new Error('请保留 1 至 32 张画板')
    const ids = new Set()
    options.boards = Array.from(input.boards, b=>{
      if (!validId(b?.id) || ids.has(b.id)) throw new Error('画板编号无效或重复')
      ids.add(b.id)
      if (typeof b.title!=='string' || !b.title.trim() || b.title.length>64 || !b.title.isWellFormed() ||
          /[\p{Cc}\p{Bidi_Control}\u2028\u2029]/u.test(b.title)) throw new Error('请填写 64 字以内的画板名称')
      return {id:b.id,title:b.title.trim()}
    })
    if (!ids.has('main')) throw new Error('请保留主画板')
  }
  if (input.sideIndependent!==undefined) {
    if (typeof input.sideIndependent!=='boolean') throw new Error('请检查侧栏设置')
    options.sideIndependent = input.sideIndependent
  }
  return options
}

export function checkBoards(layout) {
  const ids = new Set(boardsOf(layout).map(b=>b.id))
  for (const w of layout.widgets) {
    if (!ids.has(w.board ?? 'main') || !ids.has(w.side?.board ?? 'main'))
      throw new Error('请先将组件移到已有画板')
  }
}

// Omitted keys retain the existing value. In particular, a side panel edit
// should never reset the primary position, and clearing a group is explicit.
export function setPosition(target, input) {
  for (const key of dimensions) {
    const value = input[key]
    if (value===undefined) continue
    const size = key==='width' || key==='height'
    if (!Number.isFinite(value) || (size ? value<1 || value>100_000 : Math.abs(value)>1_000_000))
      throw new Error('请检查组件的位置、尺寸和层级')
    target[key] = value
  }
  // Each pane defaults to 1 without changing the projected frame or legacy data.
  const scale = input.contentScale
  if (scale!==undefined) {
    if (!Number.isFinite(scale) || scale<0.25 || scale>3) throw new Error('组件内容缩放范围为 25% 到 300%')
    target.contentScale = scale
  }
  if (input.hidden!==undefined) {
    if (typeof input.hidden!=='boolean') throw new Error('请检查组件的显示设置')
    target.hidden = input.hidden
  }
  for (const key of ['group','board']) {
    if (input[key]===undefined) continue
    if (key==='group' && (input.group==='' || input.group===null)) delete target.group
    else {
      if (!validId(input[key])) throw new Error('请检查组件分组和画板编号')
      target[key] = input[key]
    }
  }
}

// Preserve the effective position, including an implicit stacking order, if
// a preceding widget disappears. Do not backfill unrelated legacy properties.
export function preservePosition(before, widget, index, after, next, nextIndex) {
  const previous = projectedPosition(before,widget,index)
  const projected = projectedPosition(after,next,nextIndex)
  for (const key of dimensions) {
    if (previous[key]===projected[key]) continue
    if (next[key]!==undefined) throw new Error('请保留锁定或未授权组件的位置')
    next[key] = previous[key]
  }
}
