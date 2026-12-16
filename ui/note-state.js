import { cleanNoteReference, cleanNoteStyle, referenceLimit } from '../server/note.js'
import { nodeInfo, projectPath } from './path-model.js'
import { widgetRecords } from './references.js'
import { recordMime } from './material-model.js'

export { recordMime }

const defaults = { color: 'gold', opacity: 90, references: [] }
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b)

function styleOf(value, fallback) {
  if (!value) return fallback
  try { return { ...fallback, ...cleanNoteStyle(value) } }
  catch { return fallback } // A corrupt sessionStorage extension must not swallow the text draft.
}

// Keep the v1 draft shape. Compare each edited property with the version it
// started from, so a new colour never reverts someone else's change to the text.
export function noteState(widget, draft, revision = 1) {
  const content = widget?.content ?? '', style = styleOf(widget?.noteStyle, defaults)
  const before = styleOf(draft?.baseStyle, style), local = styleOf(draft?.noteStyle, before)
  const next = { revision, baseStyle: {}, noteStyle: {} }
  const conflicts = []
  let dirty = false
  function merge(key, base, value, current) {
    const changed = !same(base, value) && !same(value, current)
    const stale = changed && !same(base, current)
    dirty ||= changed
    if (stale) conflicts.push(key)
    return [stale ? base : current, changed ? value : current]
  }
  const [base, value] = merge('content', draft?.base ?? content, draft?.value ?? content, content)
  for (const key of Object.keys(defaults)) {
    const [origin, result] = merge(key, before[key], local[key], style[key])
    next.baseStyle[key] = origin
    next.noteStyle[key] = result
  }
  return { draft: { ...next, base, value }, dirty, conflict: !!conflicts.length, conflicts, content, style }
}

// Resolve only the fields shown as conflicting. An edit to the colour in a
// second window must never discard a locally written paragraph or reference.
export function resolveNoteConflict({ draft, content, style, conflicts }, useLatest) {
  const next = { ...draft, base: content, baseStyle: style }
  if (!useLatest) return next
  next.noteStyle = { ...draft.noteStyle }
  for (const key of conflicts) {
    if (key === 'content') next.value = content
    else next.noteStyle[key] = style[key]
  }
  return next
}

export function noteDirty(widget, draft) {
  return !!draft && (!widget || noteState(widget, draft).dirty)
}

export const nodeKey = ref => `${ref.side ? 'side:' : ''}${ref.widgetId}:${ref.nodeId}`
export const libraryRef = record => ({ widgetId: 'library', recordId: record.id, version: record.version || 1 })

export function noteTargets(project) {
  const records = new Map(project.records.map(item => [item.id, item]))
  const nodes = new Map(), widgets = new Map()
  for (const widget of project.layout.widgets) {
    widgets.set(widget.id, widget)
    if (!widget.path && !['path', 'timeline'].includes(widget.component?.kind || widget.type)) continue
    const main = widget.path || projectPath(widget, widgetRecords(widget, project.records))
    function addNodes(graph, side) {
      graph.nodes.forEach((node, index) => {
        const ref = { widgetId: widget.id, nodeId: node.id, ...(side && { side }) }
        nodes.set(nodeKey(ref), { ref, widget, index, label: nodeInfo(node, records).label })
      })
    }
    addNodes(main)
    if (project.layout.sideIndependent) addNodes(widget.side?.path ?? main, true)
  }
  return { records, nodes, widgets, fields: project.fields ?? [], projectId: project.id }
}

// Only resolve drops against this project's active records and actual nodes.
// Existing links to removed records stay in the note and work again on restore.
export function addReferences(existing, selection, targets) {
  const refs = new Map(existing.map(ref => [JSON.stringify(ref), ref]))
  let valid = false
  for (const item of selection) {
    if (!item || (item.projectId && item.projectId !== targets.projectId) || (item.project && item.project !== targets.projectId)) continue
    const record = item.recordId && targets.records.get(item.recordId)
    if (item.recordId != null && !record) continue
    if (item.nodeId != null && !targets.nodes.has(nodeKey(item))) continue
    const ref = cleanNoteReference(record ? { ...libraryRef(record), ...item } : item)
    valid = true
    refs.set(JSON.stringify(ref), ref)
    if (refs.size > referenceLimit) throw new Error('每张便签最多添加 256 个引用')
  }
  if (!valid) throw new Error('便签引用无效，请重新选择资料或节点')
  return [...refs.values()]
}

export const nodeMime = 'application/x-observatory-node'

export function droppedReferences(transfer) {
  const raw = transfer.getData(nodeMime) || transfer.getData(recordMime)
  if (!raw || raw.length > 1_000_000) return []
  try {
    const data = JSON.parse(raw)
    if (transfer.types.includes(nodeMime)) return data?.nodeId ? [{ widgetId: data.widgetId, nodeId: data.nodeId, side: data.side }] : []
    return Array.isArray(data) ? data.filter(id => typeof id === 'string').map(recordId => ({ recordId })) : []
  } catch { return [] }
}
