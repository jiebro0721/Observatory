export const kindOf = widget => widget.component?.kind || widget.type
export const builtInLimits = {cards:4, timeline:8, table:8}

export function matchingRecords(records, query='', facet='all') {
  const filter = query.trim().toLowerCase()
  const flag = ['unread','star'].includes(facet) ? facet : ''
  if (!filter && !flag) return records
  return records.filter(item => (!flag || item[flag]) && (!filter ||
    ['title', 'text', 'channel', 'author', 'date', 'url'].some(field => item[field]?.toLowerCase().includes(filter))))
}

// Older or incomplete records must not pass an invalid month to Intl.
export function dateOf(item) {
  const value = item.date
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value) && Number.isFinite(Date.parse(value))
    ? value.slice(0, 10) : ''
}

export const yearOf = item => dateOf(item).slice(0, 4) || '-'

// Offer one destination per other view, preferring the card/timeline pair.
export function linkedWidgets(widget, widgets) {
  const kind = kindOf(widget)
  return ['cards', 'timeline', 'table'].filter(type => type !== kind)
    .map(type => widgets.find(other => kindOf(other) === type)).filter(Boolean)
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

export function timelineGroups(records) {
  const groups = []
  for (const item of records) {
    const month = dateOf(item).slice(0, 7)
    if (groups.at(-1)?.month !== month) groups.push({ month, items: [] })
    groups.at(-1).items.push(item)
  }
  return groups
}

// Keep the selected row in sight across a re-sort or an incoming batch. Once
// the reader turns away from it, only a new selection or a jump should follow it.
export function recordPage(view, previous, { manual = false, jump = false } = {}) {
  const { page, pages, selected, selectedPage } = view
  const reset = !previous || ['filter', 'filterKey', 'facet', 'sort', 'limit'].some(key => view[key] !== previous[key])
  const follow = reset || previous.selected !== selected || previous.page === previous.selectedPage
  const next = selectedPage >= 0 && (jump || (!manual && follow)) ? selectedPage : reset ? 0 : page
  return Math.max(0, Math.min(next, pages - 1))
}
