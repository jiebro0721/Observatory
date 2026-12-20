import { pathLimits } from '../server/path.js'
import { dateOf, projectPath, timelineDefaults as timeline } from '../server/projection.js'
import { hasExplanation, recordLink } from './record-view.js'
export { projectPath }

const uid = () => crypto.randomUUID()
export const directions = {
  e: [1, 0, '→'], se: [1, 1, '↘'], s: [0, 1, '↓'], sw: [-1, 1, '↙'],
  w: [-1, 0, '←'], nw: [-1, -1, '↖'], n: [0, -1, '↑'], ne: [1, -1, '↗'],
}
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const mix = (a, b, t = 0.5) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

export function offset(origin, direction = 'e', length = 196) {
  const [x, y] = directions[direction]
  const factor = length / Math.hypot(x, y)
  return { x: origin.x + x * factor, y: origin.y + y * factor }
}

export function snapDirection(origin, point) {
  const index = Math.round(Math.atan2(point.y - origin.y, point.x - origin.x) * 4 / Math.PI)
  return offset(origin, Object.keys(directions)[(index + 8) % 8], distance(origin, point))
}

export function unplaced(graph, records) {
  const placed = new Set(graph.nodes.flatMap(n => n.recordIds || []))
  return records.filter(r => !placed.has(r.id))
}

export function readDrop(raw, records) {
  if (!raw || raw.length > 1_000_000) return []
  try {
    const ids = JSON.parse(raw)
    if (!Array.isArray(ids) || ids.length > pathLimits.references) return []
    const available = new Set(records.map(r => r.id))
    return [...new Set(ids)].filter(id => available.has(id))
  } catch { return [] }
}

export function nodeInfo(node, byId) {
  const records = (node.recordIds || []).map(id => byId.get(id)).filter(Boolean)
  return { records, label: node.label || records[0]?.title, date: node.date || (records[0] && dateOf(records[0])) || '' }
}

// Only use the visible bindings from nodeInfo. Explanations are available on
// demand even in older timelines whose captions have no explanation field.
export function nodeMaterials(records, fields, linkFields) {
  const originals = !fields || fields.includes('url')
  const entries = []
  for (const record of records) {
    const explanation = hasExplanation(record) ? record.explanation : ''
    const links = []
    const original = originals && recordLink(record.url)
    if (original) links.push({ href: original })
    for (const field of linkFields) {
      const href = recordLink(record.values?.[field.id])
      if (href) links.push({ href, field })
    }
    if (explanation || links.length) entries.push({ record, explanation, links })
  }
  return entries
}

// Only the unsaved timeline projection has automatic rows. Keep the shared
// ordering/IDs and use the same step for the first extension and the preview.
export function diagramPath(widget, records) {
  const graph = projectPath(widget, records)
  if (widget.path || graph.direction !== 's') return graph
  const step = 68
  return { ...graph, step, nodes: graph.nodes.map((n, i) => ({ ...n, y: i * step })) }
}

// Leave room for the eight handles and for labels on either side of a node.
// Keep the origin in bounds so a positive drag of the only node still moves it.
export function pathFrame(graph) {
  const vertical = ['n', 's'].includes(graph.direction)
  let left = vertical ? -54 : -100, right = 100, top = vertical ? -54 : -86, bottom = -top
  // A single vertical rail can use the remaining container width for text.
  // Fall back to fixed captions for bends, branches or close-set manual rows.
  let rail = graph.direction === 's' && !!graph.nodes.length, previous = -Infinity
  for (const node of graph.nodes) {
    const faces = [node.labelPosition || graph.labelPosition || 'bottom', node.datePosition || graph.datePosition || 'top']
    rail &&= node.x === 0 && node.y - previous >= 64 && faces.every(side => side === 'right' || side === 'hidden')
    previous = node.y
    const both = faces.includes('bottom') || faces.includes('top')
    left = Math.min(left, node.x - (faces.includes('left') ? 224 : both ? 100 : 54))
    right = Math.max(right, node.x + (faces.includes('right') ? 224 : both ? 100 : 54))
    top = Math.min(top, node.y - (faces.includes('top') ? 108 : 54))
    bottom = Math.max(bottom, node.y + (faces.includes('bottom') ? 108 : 54))
  }
  for (const edge of graph.edges) for (const p of edge.points || []) {
    rail = false
    left = Math.min(left, p.x - 16); right = Math.max(right, p.x + 16)
    top = Math.min(top, p.y - 16); bottom = Math.max(bottom, p.y + 16)
  }
  return { left, top, width: rail ? 200 : Math.ceil(right - left), height: Math.ceil(bottom - top), rail }
}

export function pathPoint(frame, bounds, scale, client) {
  return { x: frame.left + (client.clientX - bounds.left) / scale,
    y: frame.top + (client.clientY - bounds.top) / scale }
}

// Scroll in diagram units at actual size. A spread-out selection may not fit
// at 100%, so keep its most recently chosen node visible on each crowded axis.
export function pathScroll(frame, view, targets, previous) {
  function position(axis, start, dimension, extent, scroll) {
    let value = previous?.[scroll] ?? 0
    if (targets.length) {
      const offsets = targets.map(n => n[axis] - frame[start])
      const low = Math.min(...offsets), high = Math.max(...offsets)
      const center = high - low + 48 <= view[extent] ? (low + high) / 2 : offsets.at(-1)
      value = center - view[extent] / 2
    }
    return Math.max(0, Math.min(frame[dimension] - view[extent], value))
  }
  return { scrollLeft: position('x', 'left', 'width', 'clientWidth', 'scrollLeft'),
    scrollTop: position('y', 'top', 'height', 'clientHeight', 'scrollTop') }
}

export function connectedIds(graph, source) {
  const adjacent = new Set([source.id])
  for (const edge of graph.edges) {
    if (edge.from === source.id) adjacent.add(edge.to)
    if (edge.to === source.id) adjacent.add(edge.from)
  }
  return adjacent
}

export function references(widgetId, node, records) {
  return records.map(record => ({ widgetId, recordId: record.id, version: record.version || 1,
    ...(node && { nodeId: node.id }) }))
}

export function withinBox(nodes, first, last) {
  return nodes.filter(n => n.x >= Math.min(first.x, last.x) && n.x <= Math.max(first.x, last.x) &&
    n.y >= Math.min(first.y, last.y) && n.y <= Math.max(first.y, last.y))
}

export function editNode(graph, id, patch) {
  return { ...graph, nodes: graph.nodes.map(n => n.id === id ? { ...n, ...patch } : n) }
}

// Only translate the route when both ends move. On a boundary edge its
// hand-placed bends and curve handles stay anchored in diagram coordinates.
export function moveNodes(graph, ids, dx, dy) {
  if (!ids.size || (dx === 0 && dy === 0)) return graph
  const shift = point => ({ ...point, x: point.x + dx, y: point.y + dy })
  const nodes = graph.nodes.map(n => ids.has(n.id) ? shift(n) : n)
  const edges = ids.size === 1 ? graph.edges : graph.edges.map(e =>
    e.points?.length && ids.has(e.from) && ids.has(e.to) ? { ...e, points: e.points.map(shift) } : e)
  return { ...graph, nodes, edges }
}

export function editEdge(graph, id, patch) {
  return { ...graph, edges: graph.edges.map(e => e.id === id ? { ...e, ...patch } : e) }
}

export function removeNodes(graph, ids) {
  return { ...graph, nodes: graph.nodes.filter(n => !ids.has(n.id)), edges: graph.edges.filter(e => !ids.has(e.from) && !ids.has(e.to)) }
}

export function route(from, to, type = 'line') {
  const dx = to.x - from.x, dy = to.y - from.y
  const bend = Math.min(52, Math.hypot(dx, dy) / 3)
  const normal = t => {
    const { x, y } = mix(from, to, t)
    const k = bend / (Math.hypot(dx, dy) || 1)
    return { x: x + k * dy, y: y - k * dx }
  }
  if (type === 'curve') return { type, points: [normal(1 / 3), normal(2 / 3)] }
  if (type === 'polyline') return { type, points: [dx && dy ? { x: to.x, y: from.y } : normal(0.5)] }
  return { type, points: [] }
}

const join = (from, to, type) => ({ id: uid(), from: from.id, to: to.id, ...route(from, to, type) })
export function connect(graph, from, to) {
  if (!from || !to || from.id === to.id || graph.edges.some(e =>
    (e.from === from.id && e.to === to.id) || (e.from === to.id && e.to === from.id))) return graph
  return { ...graph, edges: [...graph.edges, join(from, to, graph.lineType)] }
}

export function appendRecords(graph, ids, from = graph.nodes.at(-1), point) {
  const nodes = graph.nodes.slice(), edges = graph.edges.slice()
  for (const id of ids) {
    const position = point || (from ? offset(from, graph.direction, graph.step) : { x: 0, y: 0 })
    const node = { id: uid(), x: position.x, y: position.y, recordIds: id ? [id] : [] }
    nodes.push(node)
    if (from) edges.push(join(from, node, graph.lineType))
    from = node
    point = null
  }
  return { ...graph, nodes, edges }
}

export function extend(graph, from, point) {
  return appendRecords(graph, [null], from, point)
}

// Reflow is an explicit user operation. A single chain follows the new order.
// For a graph with branches preserve its topology, including disconnected nodes.
export function arrange(graph, records, settings, preset = false) {
  const config = preset ? { ...timeline, lineType: 'line' } : settings
  const base = preset ? appendRecords({ ...graph, ...config }, unplaced(graph, records).map(r => r.id)) : graph
  const byId = new Map(records.map(r => [r.id, r]))
  const rows = base.nodes.map(n => ({ n, time: Date.parse(nodeInfo(n, byId).date) }))
  if (config.order === 'asc' || config.order === 'desc') {
    rows.sort((a, b) => Number(isNaN(a.time)) - Number(isNaN(b.time)) ||
      (a.time - b.time) * (config.order === 'asc' ? 1 : -1))
  }
  const gaps = rows.slice(1).map((r, i) => Math.abs(r.time - rows[i].time) || 0)
  const unit = Math.min(...gaps.filter(Boolean))
  const step = config.step || 196
  const lengths = gaps.map(gap => config.spacing === 'time' && gap ? step * gap / unit : step)
  // A one-day gap and a multi-century gap can coexist. Compress only the
  // excess, preserving a readable minimum for ties and for missing dates.
  const extra = lengths.reduce((total, n) => total + n - step, 0)
  const scale = Math.min(1, (pathLimits.coordinate - 1 - lengths.length * step) / (extra || 1))
  let length = 0
  const nodes = rows.map(({ n }, i) => {
    if (i) length += step + (lengths[i - 1] - step) * scale
    return { ...n, ...offset({ x: 0, y: 0 }, config.direction, length) }
  })
  const before = new Map(base.nodes.map(n => [n.id, n])), after = new Map(nodes.map(n => [n.id, n]))
  const chain = base.edges.length === nodes.length - 1 && base.edges.every((e, i) =>
    e.from === base.nodes[i].id && e.to === base.nodes[i + 1].id)
  const edges = base.edges.map((edge, i) => {
    const a = before.get(edge.from), b = before.get(edge.to)
    const u = chain ? nodes[i] : after.get(edge.from), v = chain ? nodes[i + 1] : after.get(edge.to)
    const next = { ...edge, from: u.id, to: v.id }
    if (edge.points?.length) next.points = edge.points.map((p, j) => {
      const t = (j + 1) / (edge.points.length + 1)
      const old = mix(a, b, t), position = mix(u, v, t)
      return { x: position.x + p.x - old.x, y: position.y + p.y - old.y }
    })
    return next
  })
  return { ...base, ...config, nodes, edges }
}

function subdivide([a, b, c, d], t) {
  const ab = mix(a, b, t), bc = mix(b, c, t), cd = mix(c, d, t)
  const left = mix(ab, bc, t), right = mix(bc, cd, t)
  return { point: mix(left, right, t), first: [ab, left], last: [right, cd] }
}

function splitCurve(points, target) {
  if (!target) return subdivide(points, 0.5)
  // Locate the closest lobe first. Then refine the parameter locally before
  // de Casteljau subdivision so each half traces the original cubic exactly.
  const at = t => distance(target, subdivide(points, t).point)
  let index = 0, best = Infinity
  for (let i = 0; i <= 64; i++) {
    const d = at(i / 64)
    if (d < best) { best = d; index = i }
  }
  let low = Math.max(0, (index - 1) / 64), high = Math.min(1, (index + 1) / 64)
  for (let i = 0; i < 32; i++) {
    const a = (2 * low + high) / 3, b = (low + 2 * high) / 3
    if (at(a) < at(b)) high = b
    else low = a
  }
  return subdivide(points, (low + high) / 2)
}

function splitLine(points, target) {
  let best = Infinity, hit
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], dx = b.x - a.x, dy = b.y - a.y
    const t = target ? ((target.x - a.x) * dx + (target.y - a.y) * dy) / (dx * dx + dy * dy || 1) : 0.5
    const point = mix(a, b, Math.max(0, Math.min(1, t)))
    const d = target ? distance(target, point) : -distance(a, b)
    if (d >= best) continue
    best = d
    hit = { point, first: points.slice(1, i), last: points.slice(i, -1) }
  }
  if (hit.first.length && distance(hit.first.at(-1), hit.point) < 1e-6) hit.first.pop()
  if (hit.last.length && distance(hit.last[0], hit.point) < 1e-6) hit.last.shift()
  return hit
}

export function moreBends(edge, from, to) {
  const { point, first, last } = splitLine([from, ...(edge.points || []), to])
  return { type: 'polyline', points: [...first, point, ...last] }
}

export function insertNode(graph, edge, target, recordIds = []) {
  const from = graph.nodes.find(n => n.id === edge.from), to = graph.nodes.find(n => n.id === edge.to)
  const path = [from, ...(edge.points || []), to]
  const { point, first, last } = edge.type === 'curve' ? splitCurve(path, target) : splitLine(path, target)
  const node = { id: uid(), ...point, recordIds }
  const half = points => ({ points, type: points.length ? edge.type : 'line' })
  const edges = graph.edges.flatMap(e => e.id === edge.id ? [
    { ...edge, to: node.id, ...half(first) }, { ...edge, from: node.id, id: uid(), ...half(last) },
  ] : [e])
  const nodes = graph.nodes.slice()
  nodes.splice(nodes.indexOf(to), 0, node)
  return { ...graph, nodes, edges }
}
