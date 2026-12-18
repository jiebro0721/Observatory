import { dimensions, projectedPosition, sharedLayout } from '../server/board-layout.js'

// Geometry is always in board units. Only the viewport's x/y are CSS pixels.
export const GRID = 16
export const MAX_COORD = 1_000_000
export const MAX_SIZE = 100_000
export const clamp = (n, min, max) => Math.max(min, Math.min(n, max))
const coord = n => clamp(n, -MAX_COORD, MAX_COORD)
const size = n => clamp(n, 1, MAX_SIZE)
const geometry = [...dimensions, 'group', 'hidden']
const contentScaleOf = widget => widget.contentScale ?? 1

// Both the board and the nested path use model units, never zoomed pixels.
export const composing = e => !!e.isComposing || !!e.nativeEvent?.isComposing || e.nativeEvent?.keyCode === 229 || e.keyCode === 229
export function keyStep(e) {
  if (e.ctrlKey || e.metaKey || e.altKey || composing(e)) return
  const step = e.shiftKey ? 10 : 1
  if (e.key === 'ArrowLeft') return { x: -step, y: 0 }
  if (e.key === 'ArrowRight') return { x: step, y: 0 }
  if (e.key === 'ArrowUp') return { x: 0, y: -step }
  if (e.key === 'ArrowDown') return { x: 0, y: step }
}

// Compute implicit positions without causing a save on open.
export function projectFrames(layout) {
  const board = sharedLayout(layout)
  return board.widgets.map((widget, i) => ({
    widget, id: widget.id, locked: !!widget.locked, contentScale: contentScaleOf(widget),
    ...projectedPosition(board, widget, i), group: widget.group || '', hidden: !!widget.hidden,
  }))
}

// Whitelist geometry so neither a projected field nor a pointer preview can overwrite content.
export function patchFrames(layout, changes) {
  const byId = new Map(changes.map(change => [change.id, change]))
  const board = sharedLayout(layout)
  return { ...board, widgets: board.widgets.map(widget => {
    const change = byId.get(widget.id)
    if (!change || widget.locked) return widget
    const patch = Object.fromEntries(geometry.filter(k => k in change).map(k => [k, change[k]]))
    if (change.contentScale != null && change.contentScale !== contentScaleOf(widget)) patch.contentScale = change.contentScale
    return { ...widget, ...patch }
  }) }
}

// Removing a neighbour must not pull older, implicitly positioned widgets into its place.
export function removeFrames(source, selected) {
  const layout = sharedLayout(source)
  const ids = new Set(selected)
  const widgets = []
  for (const [index, widget] of layout.widgets.entries()) {
    if (ids.has(widget.id) && !widget.locked) continue
    if (widgets.length === index) { widgets.push(widget); continue }
    const before = projectedPosition(layout, widget, index)
    const after = projectedPosition(layout, widget, widgets.length)
    const patch = Object.fromEntries(dimensions.filter(k => before[k] !== after[k]).map(k => [k, before[k]]))
    widgets.push({ ...widget, ...patch })
  }
  return { ...layout, widgets }
}

export function bounds(frames) {
  if (!frames.length) return null
  const x = Math.min(...frames.map(f => f.x)), y = Math.min(...frames.map(f => f.y))
  return { x, y, width: Math.max(...frames.map(f => f.x + f.width)) - x,
    height: Math.max(...frames.map(f => f.y + f.height)) - y }
}

export function toBoard(point, view) {
  return { x: (point.x - view.x) / view.zoom, y: (point.y - view.y) / view.zoom }
}

export function toScreen(box, view) {
  return { x: box.x * view.zoom + view.x, y: box.y * view.zoom + view.y,
    width: box.width * view.zoom, height: box.height * view.zoom }
}

// The frame tracks the board. Its controls stay in screen pixels, while the
// body reflows below 1:1 instead of shrinking the text a second time.
export function frameView(frame, zoom) {
  const box = toScreen(frame, { x: 0, y: 0, zoom })
  const scale = Math.max(1, zoom) * contentScaleOf(frame)
  // Totals work as a short strip. A diagram also needs room for navigation.
  const overview = frame.widget?.type === 'overview'
  const diagram = !frame.widget?.component?.design && ['timeline','path'].includes(frame.widget?.component?.kind || frame.widget?.type)
  const minHeight = overview ? 62 : diagram ? 160 : 110
  return { box, scale, compact: zoom < 1 && (box.width < (overview ? 118 : 164) || box.height < minHeight) }
}

export function inView(box, view, viewport) {
  const rect = toScreen(box, view)
  return rect.x < viewport.width && rect.y < viewport.height && rect.x + rect.width > 0 && rect.y + rect.height > 0
}

// Never rewrite the drop point. Prefer a small pan, zooming out only when the
// entire new selection cannot fit, e.g. several cards in a narrow sidebar.
export function revealCamera(view, box, viewport, margin = 24) {
  if (!box || !viewport.width || !viewport.height) return {}
  const screen = toScreen(box, view)
  if (screen.width > viewport.width - margin * 2 || screen.height > viewport.height - margin * 2)
    return fitView(box, viewport, margin, view.zoom)
  const x = clamp(screen.x, margin, viewport.width - margin - screen.width)
  const y = clamp(screen.y, margin, viewport.height - margin - screen.height)
  return x === screen.x && y === screen.y ? {} : { x: view.x + (x - screen.x), y: view.y + (y - screen.y) }
}

export function zoomAt(view, point, target) {
  const at = toBoard(point, view)
  const zoom = clamp(target, 0.00001, 4)
  return { zoom, x: point.x - at.x * zoom, y: point.y - at.y * zoom }
}

export function fitView(box, viewport, padding = 24, maxZoom = 1) {
  if (!box) return { x: padding, y: padding, zoom: 1 }
  const { width, height } = viewport
  const zoom = Math.min(maxZoom, Math.max(1, width - 2 * padding) / Math.max(1, box.width),
    Math.max(1, height - 2 * padding) / Math.max(1, box.height))
  return { zoom, x: (width - box.width * zoom) / 2 - box.x * zoom,
    y: (height - box.height * zoom) / 2 - box.y * zoom }
}

export function miniMap(frames, view, viewport, mapSize) {
  const windowBox = { ...toBoard({ x: 0, y: 0 }, view), width: viewport.width / view.zoom, height: viewport.height / view.zoom }
  const transform = fitView(bounds([...frames, windowBox]), mapSize, 6, Infinity)
  return { transform, windowBox: toScreen(windowBox, transform) }
}

export function marquee(start, end) {
  return { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y) }
}

export function inMarquee(frames, rect) {
  return frames.filter(f => !f.hidden && f.x <= rect.x + rect.width && f.x + f.width >= rect.x &&
    f.y <= rect.y + rect.height && f.y + f.height >= rect.y).map(f => f.id)
}

export function expandGroups(frames, ids) {
  const picked = new Set(ids)
  const groups = new Set(frames.filter(f => picked.has(f.id) && f.group && !f.hidden).map(f => f.group))
  return frames.filter(f => !f.hidden && (picked.has(f.id) || groups.has(f.group))).map(f => f.id)
}

export function selectFrames(frames, selected, ids, toggle) {
  const targets = expandGroups(frames, ids)
  if (!toggle) return targets
  const next = new Set(selected)
  for (const id of targets) {
    if (next.has(id)) next.delete(id)
    else next.add(id)
  }
  return [...next]
}

function snapped(start, length, delta, targets, direction, { zoom = 1, grid, snap }) {
  if (!delta) return { delta }
  // Only the active edge snaps while resizing. When moving, also compare centers.
  const offsets = direction ? [direction < 0 ? 0 : length] : [0, length / 2, length]
  let distance = 6 / zoom, result
  if (snap) {
    for (const offset of offsets) {
      const moving = start + offset + delta
      for (const guide of targets) {
        const gap = guide - moving
        if (Math.abs(gap) < distance || (!result && Math.abs(gap) === distance)) {
          distance = Math.abs(gap)
          result = { delta: delta + gap, guide }
        }
      }
    }
  }
  if (result) return result
  const edge = start + offsets[0]
  return { delta: grid ? Math.round((edge + delta) / GRID) * GRID - edge : delta }
}

function transformAxis(frames, box, others, axis, dimension, delta, direction, options) {
  const targets = others.flatMap(f => [f[axis], f[axis] + f[dimension] / 2, f[axis] + f[dimension]])
  const aligned = snapped(box[axis], box[dimension], delta, targets, direction, options)
  let offset = aligned.delta, scale = 1
  if (direction) {
    // All members scale around the same opposite edge. Clamp the scale once for the group.
    const min = Math.max(...frames.map(f => Math.min(1, (axis === 'x' ? 112 : 64) / f[dimension])))
    const max = Math.min(...frames.map(f => MAX_SIZE / f[dimension]))
    const requested = 1 + direction * offset / box[dimension]
    scale = clamp(requested, min, max)
    if (requested !== scale) offset = direction * box[dimension] * (scale - 1)
  } else {
    offset = clamp(offset, -MAX_COORD - box[axis], MAX_COORD - Math.max(...frames.map(f => f[axis])))
  }
  const origin = box[axis] + (direction === 1 ? 0 : offset)
  return {
    guide: Math.abs(offset - aligned.delta) < 1e-6 ? aligned.guide : undefined,
    apply: f => ({ [axis]: coord(origin + (f[axis] - box[axis]) * scale),
      [dimension]: size(frames.length === 1 ? f[dimension] + direction * offset : f[dimension] * scale) }),
  }
}

// Every pointermove is evaluated against the starting selection, never an earlier rounded preview.
export function transformFrames(frames, delta, { edge = '', others = [], ...options } = {}) {
  const box = bounds(frames)
  if (!box || frames.some(f => f.locked)) return { frames, guides: {} }
  const dx = edge.includes('w') ? -1 : edge.includes('e') ? 1 : 0
  const dy = edge.includes('n') ? -1 : edge.includes('s') ? 1 : 0
  const x = transformAxis(frames, box, others, 'x', 'width', edge && !dx ? 0 : delta.x, dx, options)
  const y = transformAxis(frames, box, others, 'y', 'height', edge && !dy ? 0 : delta.y, dy, options)
  return { frames: frames.map(f => ({ ...f, ...x.apply(f), ...y.apply(f) })), guides: { x: x.guide, y: y.guide } }
}

// Shift + corner drag scales the whole selection around the opposite corner.
// Project the motion onto its diagonal so a nearly horizontal drag also works.
export function scaleFrames(frames, delta, edge) {
  const box = bounds(frames)
  if (!box || !/^[ns][we]$/.test(edge) || frames.some(f => f.locked)) return frames
  const dx = edge.includes('w') ? -box.width : box.width
  const dy = edge.includes('n') ? -box.height : box.height
  const anchor = { x: box.x + (dx < 0 ? box.width : 0), y: box.y + (dy < 0 ? box.height : 0) }
  let min = 0, max = Infinity
  for (const f of frames) {
    const scale = f.contentScale ?? 1
    min = Math.max(min, .25 / scale, Math.min(1, 112 / f.width), Math.min(1, 64 / f.height))
    max = Math.min(max, 3 / scale, MAX_SIZE / f.width, MAX_SIZE / f.height)
    for (const key of ['x','y']) {
      const offset = f[key] - anchor[key]
      if (offset) max = Math.min(max, (Math.sign(offset) * MAX_COORD - anchor[key]) / offset)
    }
  }
  const ratio = clamp(1 + (delta.x*dx + delta.y*dy)/(dx*dx + dy*dy), min, max)
  return frames.map(f => ({ ...f, x: coord(anchor.x + (f.x-anchor.x)*ratio), y: coord(anchor.y + (f.y-anchor.y)*ratio),
    width: size(f.width*ratio), height: size(f.height*ratio), contentScale: clamp((f.contentScale ?? 1)*ratio, .25, 3) }))
}

export function groupBoxes(frames) {
  const units = new Map()
  for (const f of frames) {
    const key = f.group || f
    if (!units.has(key)) units.set(key, [])
    units.get(key).push(f)
  }
  return [...units.values()].map(members => ({ ...bounds(members), members }))
}

// Align or distribute bounding boxes, preserving the spacing *inside* each group.
export function arrangeFrames(frames, action) {
  const units = groupBoxes(frames)
  const distribute = action === 'spaceX' || action === 'spaceY'
  if (units.length < (distribute ? 3 : 2) || frames.some(f => f.locked)) return frames
  const horizontal = ['left', 'center', 'right', 'spaceX'].includes(action)
  const axis = horizontal ? 'x' : 'y', length = horizontal ? 'width' : 'height'
  const factor = { left: 0, center: .5, right: 1, top: 0, middle: .5, bottom: 1 }[action]
  const box = bounds(units)
  units.sort((a, b) => a[axis] - b[axis])
  const total = units.reduce((n, unit) => n + unit[length], 0)
  const gap = (units.at(-1)[axis] + units.at(-1)[length] - units[0][axis] - total) / (units.length - 1)
  let cursor = box[axis]
  return units.flatMap(unit => {
    const target = distribute ? cursor : box[axis] + (box[length] - unit[length]) * factor
    cursor += unit[length] + gap
    return unit.members.map(f => ({ ...f, [axis]: coord(f[axis] + target - unit[axis]) }))
  })
}

export function changeLayer(frames, selected, action) {
  const ids = new Set(selected)
  const stack = [...frames].sort((a, b) => a.z - b.z)
  const moved = stack.filter(f => ids.has(f.id)), rest = stack.filter(f => !ids.has(f.id))
  if (!rest.length || !moved.length || moved.some(f => f.locked)) return []
  const forward = action === 'up' || action === 'front'
  const anchor = forward ? moved.at(-1) : moved[0]
  const index = stack.indexOf(anchor) - (forward ? moved.length - 1 : 0)
  const target = action === 'front' ? rest.length : action === 'back' ? 0 : clamp(index + (forward ? 1 : -1), 0, rest.length)
  const ordered = [...rest.slice(0, target), ...moved, ...rest.slice(target)]
  if (ordered.every((f, i) => stack[i] === f)) return []

  function assign(first, end) {
    const lower = ordered[first - 1]?.z ?? -MAX_COORD, upper = ordered[end]?.z ?? MAX_COORD
    const count = end - first
    const step = Math.min(1, (upper - lower) / (count + 1))
    const start = first ? lower + step : end < ordered.length ? upper - step * count : 0
    const changes = new Map(ordered.slice(first, end).map((f, i) => [f.id, coord(start + step * i)]))
    const level = f => changes.get(f.id) ?? f.z
    // Recheck using the exact stable sort used by the renderer. Equal z values occur in imported layouts.
    if (![...frames].sort((a, b) => level(a) - level(b)).every((f, i) => ordered[i] === f)) return null
    return ordered.slice(first, end).filter(f => f.z !== level(f)).map(f => ({ id: f.id, z: level(f) }))
  }
  let first = target, end = target + moved.length
  const direct = assign(first, end)
  if (direct) return direct
  // If there is no representable gap, renumber only the unlocked run around the selection.
  while (first && !ordered[first - 1].locked) first--
  while (end < ordered.length && !ordered[end].locked) end++
  return assign(first, end) || []
}

export function recordIdsOf(value, records) {
  let ids = value
  if (typeof ids === 'string') {
    try { ids = JSON.parse(ids) } catch { return [] }
  }
  if (!Array.isArray(ids)) return []
  const valid = new Set(records.map(r => r.id))
  return [...new Set(ids.filter(id => typeof id === 'string' && valid.has(id)))]
}

export function bindRecords(widget, ids, records) {
  if (widget.locked || !ids.length) return widget
  const additions = new Set(ids)
  const next = { ...widget }
  // Missing means all current AND future records. Never narrow that subscription on drop.
  if (Array.isArray(widget.recordIds)) next.recordIds = [...new Set([...widget.recordIds, ...ids])]
  if (widget.excluded) next.excluded = widget.excluded.filter(id => !additions.has(id))
  if (widget.type === 'notes') {
    const references = [...(widget.noteStyle?.references || [])]
    const versions = new Map(records.map(r => [r.id, r.version || 1]))
    for (const id of additions) {
      if (!references.some(ref => ref.widgetId === 'library' && ref.recordId === id)) {
        references.push({ widgetId: 'library', recordId: id, version: versions.get(id) || 1 })
      }
    }
    next.noteStyle = { ...widget.noteStyle, references }
  }
  return next
}

export function widgetSize(type, components = []) {
  const design = components.find(c => c.id === type)?.design
  if (design) return { width: (design.width || 360) + 32, height: (design.height || 220) + 112 }
  if (type === 'notes') return { width: 336, height: 272 }
  if (type === 'table') return { width: 672, height: 400 }
  if (type === 'overview') return { width: 384, height: 224 }
  if (type === 'timeline') return { width: 384, height: 432 }
  if (type === 'path') return { width: 576, height: 400 }
  return { width: 432, height: 384 }
}

// Only toolbar insertions choose an empty spot. Direct drops, record placement
// and pastes keep their explicit targets, even when the user wants an overlap.
export function placeInGap(widget, frames, camera, viewport) {
  if (!frames.length) return widget
  const {width, height} = widget
  const choices = [{x:widget.x,y:widget.y}]
  for (const f of frames) choices.push(
    {x:f.x + f.width + GRID,y:f.y}, {x:f.x,y:f.y + f.height + GRID},
    {x:f.x - width - GRID,y:f.y}, {x:f.x,y:f.y - height - GRID})
  let best=Infinity, result=widget
  for (const {x,y} of choices) {
    if (coord(x)!==x || coord(y)!==y || frames.some(f=>x < f.x+f.width+GRID && x+width+GRID > f.x &&
      y < f.y+f.height+GRID && y+height+GRID > f.y)) continue
    const box=toScreen({x,y,width,height},camera)
    const overflow=Math.max(0,-box.x)+Math.max(0,box.x+box.width-viewport.width)+
      Math.max(0,-box.y)+Math.max(0,box.y+box.height-viewport.height)
    const score=overflow*2+camera.zoom*Math.hypot(x-widget.x,y-widget.y)
    if(score<best){best=score;result={...widget,x,y}}
  }
  return result
}

// A single save creates the complete set, including one separate widget per record when requested.
export function placeWidgets(choice, { point, center, offset = 0, ids, components, top }) {
  const separate = choice === 'individual', type = separate ? 'cards' : choice
  const dimensions = separate ? { width: 352, height: 304 } : widgetSize(type, components)
  const rows = separate ? ids.map(id => [id]) : [ids]
  const columns = Math.min(4, Math.ceil(Math.sqrt(rows.length)))
  if (!point && rows.length) {
    const lines = Math.ceil(rows.length / columns)
    point = { x: center.x - (columns * (dimensions.width + GRID) - GRID) / 2 + offset,
      y: center.y - (lines * (dimensions.height + GRID) - GRID) / 2 + offset }
  }
  return rows.map((recordIds, i) => {
    const x = coord(Math.round(point.x) + (i % columns) * (dimensions.width + GRID))
    const y = coord(Math.round(point.y) + Math.floor(i / columns) * (dimensions.height + GRID))
    return { type, x, y, ...dimensions, z: coord(top + i + 1), ...(recordIds ? { recordIds } : {}) }
  })
}

export function duplicateWidgets(frames, { top, offset, newId }) {
  const groups = new Map()
  return [...frames].sort((a, b) => a.z - b.z).map((f, i) => {
    if (f.group && !groups.has(f.group)) groups.set(f.group, newId())
    const position = { x: coord(f.x + offset.x), y: coord(f.y + offset.y), width: f.width,
      height: f.height, z: coord(top + i + 1), group: groups.get(f.group) || '', hidden: false }
    // copyOf lets the host preserve the exact component revision without trusting a client snapshot.
    return { type: f.widget.type, copyOf: f.id, locked: false, ...position }
  })
}
