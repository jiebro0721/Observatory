// Pure projections shared by the workbench and client. Opening an older
// timeline must not materialize a graph until the user edits a layout.
import { pathLimits, timelineNodeId } from './path.js'

// A personal widget keeps its saved nodes when switching to a table or card
// revision. Only a currently displayed graph is scoped to those nodes.
export const isGraph=w=>!w.component?.design && ['timeline','path'].includes(w.component?.kind??w.type)

export function widgetRecords(w,records){
  const byId=new Map(records.map(r=>[r.id,r]))
  const hidden=new Set(w.excluded)
  return (w.recordIds?w.recordIds.map(id=>byId.get(id)):records).filter(r=>r&&!hidden.has(r.id))
}

export function dateOf(item) {
  const value = item.date
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value) && Number.isFinite(Date.parse(value))
    ? value.slice(0, 10) : ''
}

export function sortedRecords(records, { by, desc }, timeline = false) {
  // A publication date belongs to its source calendar. Sorting timestamps
  // alone could split the same month into two groups across time zones.
  const values = records.map(item => {
    const value = by === 'date' ? dateOf(item) : item[by]
    return { item, value, time: by === 'date' && value ? Date.parse(item.date) : 0 }
  })
  return values.sort((a, b) => {
    const left = a.value, right = b.value
    const emptyLeft = left == null || left === '', emptyRight = right == null || right === ''
    if (emptyLeft !== emptyRight) return emptyLeft ? 1 : -1
    let diff = 0
    if (!emptyLeft) {
      if (by === 'date') diff = (timeline && left.localeCompare(right)) || a.time - b.time
      else diff = typeof left === 'number' ? left - right : left.localeCompare(right)
    }
    return (desc ? -diff : diff) || b.item.created - a.item.created
  }).map(entry => entry.item)
}

export const timelineDefaults = Object.freeze({ direction: 's', step: 92, labelPosition: 'right', datePosition: 'right', order: 'desc', spacing: 'equal' })

export function projectPath(widget, records) {
  if (widget.path) return widget.path
  const legacy = widget.type === 'timeline' || widget.component?.kind === 'timeline'
  const byId = new Map(records.map(r => [r.id, r]))
  const list = legacy ? sortedRecords(records, { by: 'date', desc: true }, true) :
    (widget.recordIds || []).map(id => byId.get(id)).filter(Boolean)
  const nodes = list.slice(0, pathLimits.nodes).map((r, i) => ({
    id: timelineNodeId(r.id), recordIds: [r.id], x: legacy ? 0 : i * 196, y: legacy ? i * timelineDefaults.step : 0,
  }))
  const edges = nodes.slice(1).map((n, i) => ({ id: `l${i}`, type: 'line', from: nodes[i].id, to: n.id }))
  const settings = legacy ? { ...timelineDefaults } : {}
  if (legacy && widget.component?.fields && !widget.component.fields.includes('date')) settings.datePosition = 'hidden'
  return { nodes, edges, ...settings }
}
