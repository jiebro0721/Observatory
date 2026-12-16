// Pure JSON contract, also used by the client. Project membership is checked
// by the layout transaction, which can see active and recycled records.
export const pathLimits = Object.freeze({ nodes: 2048, edges: 4096, points: 32,
  references: 8192, coordinate: 1_000_000, label: 240, minStep: 48, maxStep: 420 })
export const timelineNodeId = recordId => `tl-${recordId}`

const positions = ['top', 'right', 'bottom', 'left', 'hidden']
const lines = ['line', 'polyline', 'curve']

function check(valid, message = '路径图格式无效') {
  if (!valid) throw new Error(message)
}

function object(value) {
  check(value && typeof value === 'object' && [null, Object.prototype].includes(Object.getPrototypeOf(value)))
}

function id(value) {
  check(typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value) &&
    !Object.hasOwn(Object.prototype, value) && value !== 'prototype', '路径图编号无效')
  return value
}

function option(input, output, key, choices) {
  if (input[key] === undefined) return
  check(choices.includes(input[key]), '路径图显示设置无效')
  output[key] = input[key]
}

function labels(input, output) {
  option(input, output, 'labelPosition', positions)
  option(input, output, 'datePosition', positions)
}

function point(value) {
  object(value)
  const { x, y } = value
  check([x, y].every(n => Number.isFinite(n) && Math.abs(n) <= pathLimits.coordinate), '路径图坐标无效')
  return { x, y }
}

export function cleanPath(value, template = false) {
  // Absence preserves the legacy timeline projection. An intentionally empty
  // graph is different: even the first matching record belongs in the inbox.
  if (value === undefined) return undefined
  object(value)
  check(Array.isArray(value.nodes) && value.nodes.length <= pathLimits.nodes &&
    Array.isArray(value.edges) && value.edges.length <= pathLimits.edges, '请检查路径图的节点和连线数量')
  const graph = { nodes: [], edges: [] }
  labels(value, graph)
  option(value, graph, 'lineType', lines)
  option(value, graph, 'direction', ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'])
  option(value, graph, 'order', ['manual', 'asc', 'desc'])
  option(value, graph, 'spacing', ['equal', 'time'])
  if (value.step !== undefined) {
    check(Number.isInteger(value.step) && value.step >= pathLimits.minStep &&
      value.step <= pathLimits.maxStep, '路径图间距无效')
    graph.step = value.step
  }

  // Explicit allowlists at every level. Even internal IDs can encode record
  // identity (projected timelines). Renumber them deterministically for export.
  const nodes = new Map(), edges = new Set(), links = new Set()
  let references = 0
  for (const input of value.nodes) {
    const position = point(input)
    const key = id(input.id)
    check(!nodes.has(key), '路径图节点编号重复')
    const node = { id: template ? `n${nodes.size + 1}` : key, ...position }
    nodes.set(key, node.id)
    labels(input, node)
    if (input.recordIds !== undefined) {
      check(Array.isArray(input.recordIds), '节点资料列表无效')
      references += input.recordIds.length
      check(references <= pathLimits.references, '路径图引用的资料过多')
      const ids = Array.from(input.recordIds, id)
      check(new Set(ids).size === ids.length, '同一节点请勿重复关联资料')
      if (!template && ids.length) node.recordIds = ids
    }
    if (input.label !== undefined) {
      check(typeof input.label === 'string' && input.label.length <= pathLimits.label && input.label.isWellFormed() &&
        !/[\p{Cc}\p{Bidi_Control}\u2028\u2029]/u.test(input.label), '路径图标签无效')
      if (!template && input.label.trim()) node.label = input.label.trim()
    }
    if (input.date !== undefined && input.date !== '') {
      const date = input.date
      check(typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date)) &&
        new Date(date).toISOString().slice(0, 10) === date, '节点日期无效')
      if (!template) node.date = date
    }
    graph.nodes.push(node)
  }

  for (const input of value.edges) {
    object(input)
    const key = id(input.id)
    check(!edges.has(key), '路径图连线编号重复')
    const from = nodes.get(input.from), to = nodes.get(input.to)
    check(from && to && from !== to, '请选择两个不同的路径节点')
    const link = [from, to].sort().join(':')
    check(!links.has(link), '两个节点已连接')
    links.add(link)
    const { type, points = [] } = input
    check(lines.includes(type) && Array.isArray(points) &&
      (type === 'line' ? !points.length : type === 'curve' ? points.length === 2 :
        points.length > 0 && points.length <= pathLimits.points), '请检查连线类型和控制点数量')
    const edge = { id: template ? `e${edges.size + 1}` : key, from, to, type }
    edges.add(key)
    if (points.length) edge.points = Array.from(points, point)
    graph.edges.push(edge)
  }
  return graph
}
