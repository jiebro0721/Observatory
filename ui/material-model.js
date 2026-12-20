import { dateOf, hasExplanation } from './record-view.js'
import { imageRef } from '../server/attachment-ref.js'
import { validateData } from '../server/material-data.js'
import { recordIds } from './references.js'

export const materialNames = { text:'文本', link:'链接', image:'图片', document:'本地文档', table:'表格', data:'结构化数据' }
export const fieldNames = { text:'文本', number:'数字', boolean:'是或否', date:'日期', url:'链接' }
const inputLimits = { title:240, author:240, channel:256, url:8192, image:8192, date:64, text:256000 }
export const inputLimit = (key, type) => inputLimits[key] ?? (type === 'url' ? 8192 : 12000)
export const keys = { title:'标题', text:'正文', url:'原件链接', image:'图片', channel:'来源', author:'作者',
  date:'发布日期', tags:'标签', file:'本地文档', table:'表格', data:'结构化数据' }
export const recordMime = 'application/x-observatory-records'
export const materialType = r => r.type || (r.file ? 'document' : r.table ? 'table' : r.data ? 'data' : r.url ? 'link' : r.image ? 'image' : 'text')
export const splitTags = text => [...new Set(text.split(/[,，、\n]/).map(s => s.trim()).filter(Boolean))]
export const isInline = url => /^data:image\/(?:png|jpeg|webp|gif|avif);base64,/i.test(url) || !!imageRef(url)
export const fieldValue = (r, key) => key.startsWith('values.') ? r.values?.[key.slice(7)] : r[key]
export const patchField = (id, key, value) => key.startsWith('values.')
  ? { id, values: { [key.slice(7)]: value === '' ? null : value } }
  : { id, [key]: key === 'tags' ? splitTags(value) : value }

// Keep the draft above the row. Filtering, reordering or switching views may
// unmount the input without changing the field or its original value.
export function beginQuickEdit(record, key) {
  const base = fieldValue(record, key)
  const initial = Array.isArray(base) ? base.join(', ') : String(base ?? '')
  return { id:record.id, key, title:record.title, base, initial, value:initial }
}

export function draftStatus(edit, record) {
  const missing = !record || record.id !== edit.id || record.deletedAt != null
  const latest = missing ? undefined : fieldValue(record, edit.key)
  return { missing, latest, dirty:edit.value !== edit.initial, changed:!missing && JSON.stringify(edit.base) !== JSON.stringify(latest) }
}

export function materialPrompt(edit, { next, deleting, hidden = 0 } = {}) {
  const dirty = edit && edit.initial !== edit.value
  if (deleting) return { kind:'delete', ids:[...deleting], discard:!!dirty && deleting.includes(edit.id), ...(hidden ? {hidden} : {}) }
  if (edit && next?.id === edit.id && next.key === edit.key) return { kind:'keep' }
  return dirty ? { kind:'discard' } : null
}

// A row can be part of the current bulk operation through a card, a path
// node, or just one selected field. Keep those precise references intact.
export function materialSelection(project, records, refs, matches, limit, trashIds = null) {
  const active = trashIds ? [] : refs.filter(ref => (!ref.project || ref.project === project.id) && records.has(ref.recordId))
  const ids = trashIds ? [...new Set(trashIds.filter(id => records.has(id)))] : recordIds(active)
  const selected = new Set(ids)
  const whole = trashIds ? selected : new Set(active.filter(ref => ref.widgetId === 'library' && !ref.field).map(ref => ref.recordId))
  const matching = new Set()
  let collapsed = 0
  if (ids.length) matches.forEach(({id}, i) => {
    if (!selected.has(id)) return
    matching.add(id)
    if (i >= limit) collapsed++
  })
  return { active, ids, selected, whole, matching, collapsed, outside:ids.length - matching.size }
}

// Re-selecting an already selected excerpt must never expand it to the full
// source. Preserve separate occurrences in different components as well.
export function chooseMaterials(project, active, items, append) {
  const requested = new Set(items.map(r => r.id))
  const refs = active.filter(ref => append || requested.has(ref.recordId))
  const seen = new Set(refs.map(ref => ref.recordId))
  for (const item of items) {
    if (!seen.has(item.id)) refs.push(materialRef(project,item))
    seen.add(item.id)
  }
  return refs
}

export function materialList(trash, previous) {
  return { filter:previous?.filter ?? {}, sort:previous?.sort ?? { by:trash ? 'deletedAt' : 'updated', desc:true },
    limit:previous?.limit ?? 40 }
}

export function fieldDraft(field) {
  return { id:field?.id ?? '', name:field?.name ?? '', type:field?.type ?? 'text' }
}

export function fieldChanged(draft, field) {
  const initial = fieldDraft(field)
  return draft.name !== initial.name || draft.type !== initial.type
}

export function materialDay(r) {
  const publication = dateOf(r)
  if (publication || !Number.isFinite(r.created)) return publication
  const day = new Date(r.created)
  return [day.getFullYear(), String(day.getMonth()+1).padStart(2,'0'), String(day.getDate()).padStart(2,'0')].join('-')
}

function matchesQuery(r, query) {
  const contains = value => String(value ?? '').toLowerCase().includes(query)
  return [r.title, r.channel, r.author, r.date, r.url, r.file?.name, r.text, r.explanation].some(contains)
    || r.tags?.some(contains) || Object.values(r.values ?? {}).some(contains)
    || r.table?.some(row => row.some(contains)) || (r.data && contains(JSON.stringify(r.data)))
}

export function filterMaterials(records, filter = {}, { by = 'updated', desc = true } = {}) {
  const { channel, type, from, to, tag, unread, star } = filter
  const query = filter.query?.trim().toLowerCase()
  const matches = records.filter(r => (!channel || r.channel === channel) && (!type || materialType(r) === type)
    && (!star || r.star) && (!unread || r.unread) && (!tag || r.tags?.includes(tag))
    && (!from || materialDay(r) >= from) && (!to || (materialDay(r) && materialDay(r) <= to))
    && (!query || matchesQuery(r, query)))
  const collator = new Intl.Collator(undefined, { numeric:true, sensitivity:'base' })
  const sortKey = r => by === 'date' ? materialDay(r) : by === 'type' ? materialType(r) : fieldValue(r, by)
  return matches.sort((a, b) => {
    const x = sortKey(a), y = sortKey(b)
    if (x == null || x === '') return y == null || y === '' ? 0 : 1
    if (y == null || y === '') return -1
    const order = typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(x, y)
    return (desc ? -order : order) || b.created - a.created
  })
}

export function materialRef(project, r, field, range) {
  return { project: project.id, widgetId: 'library', recordId: r.id, version: r.version ?? 1,
    ...field && { field }, ...range && { start: range.start, end: range.end } }
}

export function detailRef(project, r, source) {
  const base = materialRef(project, r)
  if (source?.widgetId && source.recordId === r.id && (!source.project || source.project === project.id)) {
    base.widgetId = source.widgetId
    if (source.nodeId) base.nodeId = source.nodeId
    if (source.side) base.side = true
  }
  return base
}

export function materialTarget(r, citation) {
  if (!citation) return r
  if (citation.recordId !== r.id) return null
  if (citation.version == null || citation.version === (r.version ?? 1)) return r
  return r.history?.find(version => version.version === citation.version) ?? null
}

// History is oldest first and can be truncated. Only label a change when
// the preceding snapshot is available, including a refresh of identical text.
export function explanationChange(previous, item) {
  if (!previous || (previous.version && item.version && previous.version + 1 !== item.version)) return ''
  if (!hasExplanation(previous)) return hasExplanation(item) ? '新增资料说明' : ''
  if (!hasExplanation(item)) return '移除资料说明'
  if (previous.explanation !== item.explanation || (previous.explanationStale && !item.explanationStale)) return '更新资料说明'
  return !previous.explanationStale && item.explanationStale ? '资料说明待更新' : ''
}

export function materialFragment(root, selection) {
  if (!selection?.rangeCount || selection.isCollapsed) return null
  const range = selection.getRangeAt(0)
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null
  const before = range.cloneRange()
  before.selectNodeContents(root)
  before.setEnd(range.startContainer, range.startOffset)
  const start = before.toString().length, text = range.toString()
  return text ? { start, end:start + text.length } : null
}

export function materialRange(matches, anchor, current) {
  const start = matches.findIndex(r => r.id === anchor), end = matches.findIndex(r => r.id === current)
  if (end < 0) return []
  return start < 0 ? [matches[end]] : matches.slice(Math.min(start, end), Math.max(start, end) + 1)
}

export function boxHits(elements, area) {
  const ids = []
  for (const el of elements) {
    const rect = el.getBoundingClientRect()
    if (rect.left < area.right && rect.top < area.bottom && rect.right > area.left && rect.bottom > area.top) ids.push(el.dataset.materialId)
  }
  return ids
}

// Pasted tables and TXT can have a single-cell heading or a multiline header.
// Look for the first logical row with separators, ignoring quoted content.
function tableDelimiter(text) {
  if (!text.includes('\t')) return ','
  let quoted = false, comma = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i+1] === '"') i++
      else if (c === '"') quoted = false
    } else if (c === '"' && (!i || /[,\r\n]/.test(text[i-1]))) quoted = true
    else if (c === '\t') return '\t'
    else if (c === ',') comma = true
    else if (comma && (c === '\n' || c === '\r')) break
  }
  return ','
}

// Keep table cells as text. Never evaluate formulas, coerce IDs to numbers or
// flatten quoted line breaks from a spreadsheet paste.
export function parseTable(value, delimiter) {
  const text = value.replace(/^\uFEFF/, '')
  delimiter ??= tableDelimiter(text)
  const rows = []
  let row = [], cell = '', quoted = false, closed = false, count = 0
  function push() {
    if (++count > 50000 || row.length >= 256 || cell.length > 12000) throw new Error('表格超过容量限制')
    row.push(cell)
    cell = ''
    closed = false
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i+1] === '"') { cell += '"'; i++ }
      else { quoted = false; closed = true }
    } else if (c === delimiter) push()
    else if (c === '\n' || c === '\r') {
      push()
      rows.push(row)
      row = []
      if (c === '\r' && text[i+1] === '\n') i++
    } else if (closed) throw new Error('请检查表格中的引号')
    else if (c === '"' && !cell) quoted = true
    else cell += c
  }
  if (quoted) throw new Error('请检查表格中的引号')
  if (cell || row.length || closed) { push(); rows.push(row) }
  if (rows.length > 10000) throw new Error('表格超过容量限制')
  if (!rows.some(row => row.some(cell => cell.trim()))) throw new Error('请填写表格内容')
  return rows
}

export function tableText(table) {
  return table.map(row => row.map(cell => !cell || /[",\r\n\t]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell).join(',')).join('\n')
}

export function parseData(value) {
  let data
  try { data = JSON.parse(value) } catch { /* Report one readable validation message below. */ }
  return validateData(data)
}

const imageTypes = { png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', gif:'image/gif', webp:'image/webp', avif:'image/avif' }
const documentTypes = { txt:'text/plain', md:'text/markdown', csv:'text/csv', json:'application/json', pdf:'application/pdf',
  doc:'application/msword', docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  odt:'application/vnd.oasis.opendocument.text', rtf:'application/rtf' }
export const accepts = { image:Object.values(imageTypes).join(','), document:Object.keys(documentTypes).map(x => '.'+x).join(','),
  table:'.csv,.tsv,.txt', data:'.json', text:'.txt,.md' }

export async function prepareMaterialFile(file, type) {
  if (!file.size || file.size > 1500000) throw new Error('文件不能为空或超过 1.5 MB')
  const source = { name:file.name, bytes:file.size }
  if (['table','data','text'].includes(type)) {
    const value = await file.text()
    if (type === 'table') {
      const detected = tableDelimiter(value.replace(/^\uFEFF/, ''))
      const delimiter = /\.tsv$/i.test(file.name) ? '\t' : /\.csv$/i.test(file.name) ? ',' : detected
      const table = parseTable(value,delimiter)
      source.rows = table.length
      source.columns = table.reduce((n,row) => Math.max(n,row.length),0)
      // An edited draft no longer has a file type. Quote ambiguous cells now
      // so even a title-only edit cannot split a one-column TSV amount.
      if (delimiter !== detected) return { value:tableText(table), source }
    }
    if (type === 'data') parseData(value)
    if (type === 'text' && value.length > 256000) throw new Error('正文过长，可作为本地文档导入')
    return { value, source }
  }
  const ext = file.name.split('.').pop().toLowerCase()
  const formats = type === 'image' ? imageTypes : documentTypes
  const mime = Object.hasOwn(formats, ext) ? formats[ext] : ''
  if (!mime) throw new Error('不支持的文件格式')
  const bytes = new Uint8Array(await file.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768))
  const data = btoa(binary)
  const value = type === 'image' ? `data:${mime};base64,${data}` : { name:file.name, mime, data }
  return { value, source }
}

export async function fileContent(file, type) {
  return (await prepareMaterialFile(file,type)).value
}

export function importWouldReplace(current, next) {
  if (!current || current === next) return false
  if (typeof current === 'string') return true
  return current.name !== next.name || current.mime !== next.mime || current.data !== next.data
}

// Files, tables and JSON are mutually exclusive. Other fields (including
// text and images) stay with the record even when its type changes.
export function excludedContent(type, { file,table,data }) {
  return [file && type !== 'document' && 'document', table && type !== 'table' && 'table',
    data && type !== 'data' && 'data'].filter(Boolean)
}

export function checkPayload(item) {
  // Reserve a little space for the project id, action, revision and transport.
  if (new TextEncoder().encode(JSON.stringify(item)).length > 2 * 1024 * 1024 - 1024) throw new Error('内容超过单次 2 MB 上限，请缩减后再保存')
}
