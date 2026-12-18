import { dateOf } from '../server/projection.js'
export { dateOf, sortedRecords } from '../server/projection.js'

export const kindOf = widget => widget.component?.kind || widget.type
export const builtInLimits = {cards:4, timeline:8, table:8}
export const channelOf = item => item.channel?.trim() || ''
export const channelFilter = facet => typeof facet==='string' && facet.startsWith('channel:') ? facet.slice(8) : null

export function matchingRecords(records, query='', facet='all') {
  const filter = query.trim().toLowerCase()
  const flag = ['unread','star'].includes(facet) ? facet : ''
  const channel = channelFilter(facet)
  if (!filter && !flag && channel===null) return records
  return records.filter(item => (!flag || item[flag]) && (channel===null || channelOf(item)===channel) && (!filter ||
    (['title', 'text', 'channel', 'author', 'date', 'url'].some(field => item[field]?.toLowerCase().includes(filter)) ||
      [...(item.tags||[]),...Object.values(item.values||{})].some(v=>String(v).toLowerCase().includes(filter)))))
}

export const yearOf = item => dateOf(item).slice(0, 4) || '-'

// Offer one destination per other view, preferring the card/timeline pair.
export function linkedWidgets(widget, widgets) {
  const kind = kindOf(widget)
  return ['cards', 'timeline', 'table'].filter(type => type !== kind)
    .map(type => widgets.find(other => kindOf(other) === type)).filter(Boolean)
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
