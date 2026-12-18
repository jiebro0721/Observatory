// Used by the client, the server and template preview.
export const dimensions = ['x','y','width','height','z']
export const geometryKeys = [...dimensions,'contentScale','hidden','group','path']
export const builtins = Object.freeze({cards:'资料卡', timeline:'时间线', notes:'笔记', table:'对照表', path:'路径图', overview:'资料概览'})

export function starterLayout() {
  return {columns:2,widgets:[
    {type:'cards',title:builtins.cards,width:488,height:608},
    {type:'timeline',title:builtins.timeline,y:216,width:384,height:392},
    {type:'overview',title:builtins.overview,x:504,y:0,width:384,height:200},
  ]}
}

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

export const autoPosition = w=>w.x===undefined && w.y===undefined

// Move a new widget or a whole preset together. Each pair in the same column
// rules out one interval of vertical offsets. Stop at the first 16-unit gap.
export function placementOffset(frames, occupied) {
  const ranges=[]
  for (const a of frames) for (const b of occupied) {
    if (a.x+a.width+16<=b.x || b.x+b.width+16<=a.x) continue
    ranges.push([b.y-a.y-a.height-16,b.y+b.height+16-a.y])
  }
  let offset=0
  for (const [start,end] of ranges.sort((a,b)=>a[0]-b[0])) {
    if (start>=offset) break
    offset=Math.max(offset,end)
  }
  return offset
}

// Only the main canvas exists. A sidebar node ID must not resolve to an
// unrelated main node, even when both graphs used the same ID.
export function sharedLayout(layout) {
  if (!Array.isArray(layout?.widgets)) return layout
  const hasSideRef=w=>Array.isArray(w?.noteStyle?.references) && w.noteStyle.references.some(ref=>ref?.side!==undefined)
  if (layout.boards===undefined && layout.sideIndependent===undefined &&
      !layout.widgets.some(w=>w?.board!==undefined || w?.side!==undefined || hasSideRef(w))) return layout
  const {boards,sideIndependent,...next}=layout
  next.widgets=layout.widgets.filter(w=>(w?.board??'main')==='main').map(widget=>{
    if (!widget) return widget
    const {board,side,...w}=widget
    if (hasSideRef(w)) {
      const references=w.noteStyle.references.filter(ref=>!ref.side).map(({side,...ref})=>ref)
      w.noteStyle={...w.noteStyle,references}
    }
    return w
  })
  return next
}

function validId(id) {
  return typeof id==='string' && id.length>0 && id.length<=128 && id.isWellFormed() &&
    !/[\s\p{Cc}\p{Bidi_Control}]/u.test(id) && !Object.hasOwn(Object.prototype,id) && id!=='prototype'
}

// Omitted keys retain the existing value. Clearing a group is explicit.
export function setPosition(target, input) {
  for (const key of dimensions) {
    const value = input[key]
    if (value===undefined) continue
    const size = key==='width' || key==='height'
    if (!Number.isFinite(value) || (size ? value<1 || value>100_000 : Math.abs(value)>1_000_000))
      throw new Error('请检查组件的位置、尺寸和层级')
    target[key] = value
  }
  // Default to 1 without changing the projected frame.
  const scale = input.contentScale
  if (scale!==undefined) {
    if (!Number.isFinite(scale) || scale<0.25 || scale>3) throw new Error('组件内容缩放范围为 25% 到 300%')
    target.contentScale = scale
  }
  if (input.hidden!==undefined) {
    if (typeof input.hidden!=='boolean') throw new Error('请检查组件的显示设置')
    target.hidden = input.hidden
  }
  if (input.group!==undefined) {
    if (input.group==='' || input.group===null) delete target.group
    else {
      if (!validId(input.group)) throw new Error('请检查组件分组')
      target.group = input.group
    }
  }
}

// Preserve the effective position, including an implicit stacking order, if
// a preceding widget disappears. Do not backfill unrelated properties.
export function preservePosition(before, widget, index, after, next, nextIndex) {
  const previous = projectedPosition(before,widget,index)
  const projected = projectedPosition(after,next,nextIndex)
  for (const key of dimensions) {
    if (previous[key]===projected[key]) continue
    if (next[key]!==undefined) throw new Error('请保留锁定或未授权组件的位置')
    next[key] = previous[key]
  }
}
