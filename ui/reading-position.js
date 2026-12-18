// Capture just before hiding the tools. Reading expands paged cards and replaces
// automatic timelines with flowing text, so a scroll offset alone isn't enough.
function bookmark(view, diagram) {
  const box = view.getBoundingClientRect()
  if (!box.width || !box.height) return
  const scale = box.width / view.offsetWidth || 1
  for (const item of view.querySelectorAll(diagram ? '[data-path-node]' : '[data-record-id]')) {
    const r = item.getBoundingClientRect()
    if (r.bottom <= box.top || r.top >= box.bottom || r.left >= box.right || r.right <= box.left) continue
    const y = (r.top - box.top) / scale
    return { id: diagram ? item.dataset.pathNode : item.dataset.recordId,
      x: (r.left - box.left) / scale, y: diagram ? y : Math.min(0, y) }
  }
}

const scroll = el => el && { scrollTop:el.scrollTop, scrollLeft:el.scrollLeft }
const frames = root => root?.querySelectorAll('.fb-frame') || []

export function capturePositions(root) {
  const positions = new Map()
  for (const frame of frames(root)) {
    const body = frame.querySelector('.fb-content'), path = body.querySelector('.op-viewport')
    if (!body.offsetWidth) continue // A thumbnail has no viewport to restore.
    const nested = body.querySelector('.ow-table,.ov-overview,.on-editor')
    positions.set(frame.dataset.widgetId, { body:scroll(body), path:scroll(path), nested:scroll(nested),
      anchor:bookmark(path || body, !!path) })
  }
  return positions
}

export function restorePositions(root, positions, reading) {
  for (const frame of frames(root)) {
    const saved = positions.get(frame.dataset.widgetId)
    if (!saved) continue
    const body = frame.querySelector('.fb-content'), path = body.querySelector('.op-viewport')
    const nested = body.querySelector('.ow-table,.ov-overview,.on-editor')
    if (nested && saved.nested) Object.assign(nested, saved.nested)
    Object.assign(body, saved.body)
    if (path && saved.path) Object.assign(path, saved.path)
    const { anchor } = saved
    if (!reading || !anchor) continue
    const view = path || body
    const items = view.querySelectorAll(path ? '[data-path-node]' : '[data-record-id]')
    const item = Array.from(items).find(el => (path ? el.dataset.pathNode : el.dataset.recordId) === anchor.id)
    if (!item || (!path && item === items[0] && !saved.body.scrollTop)) continue
    const box = view.getBoundingClientRect(), r = item.getBoundingClientRect(), scale = box.width / view.offsetWidth || 1
    view.scrollTop += (r.top - box.top) / scale - anchor.y
    if (path) view.scrollLeft += (r.left - box.left) / scale - anchor.x
  }
}
