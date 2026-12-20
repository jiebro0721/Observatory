import { createHash, randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { cleanUrl } from './links.js'
import { imageRef } from './attachment-ref.js'
import { channelName, identity, publicationDate, readItem, snapshot } from './records.js'

const types = ['text', 'link', 'image', 'document', 'table', 'data']
const fieldTypes = ['text', 'number', 'date', 'boolean', 'url']
const documentTypes = { txt:'text/plain', md:'text/markdown', csv:'text/csv', json:'application/json', pdf:'application/pdf',
  doc:'application/msword', docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  odt:'application/vnd.oasis.opendocument.text', rtf:'application/rtf' }
const plain = value => value && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value))
const validId = id => typeof id === 'string' && id.length > 0 && id.length <= 128

function check(condition, message) {
  if (!condition) throw new Error(message)
}

function label(value, name, max) {
  check(typeof value === 'string' && value.trim() && value.trim().length <= max && !/[\x00-\x1f\x7f]/.test(value),
    `${name}请填写 1 至 ${max} 个字符`)
  return value.trim()
}

function readTags(input) {
  check(Array.isArray(input), '请提供标签列表')
  const tags = new Set(input.map(tag => label(tag, '标签', 64)))
  check(tags.size <= 64 && ![...tags].some(tag => /[,，、]/.test(tag)), '每条资料最多 64 个标签，请用逗号分隔')
  return [...tags]
}

function defineField(p, field) {
  check(plain(field), '请填写字段定义')
  const fields = p.fields ?? []
  const old = fields.find(f => f.id === field.id)
  check(field.id === undefined || old, '找不到要编辑的字段')
  const name = label(field.name, '字段名称', 48)
  const type = field.type ?? old?.type ?? 'text'
  check(fieldTypes.includes(type), '请选择有效的字段类型')
  const key = text => text.normalize('NFKC').toLowerCase()
  check(!fields.some(f => f !== old && key(f.name) === key(name)), '字段名称重复')
  if (old && type !== old.type) {
    const used = r => Object.hasOwn(r.values ?? {}, old.id)
    check(![...p.records, ...(p.trash ?? [])].some(r => used(r) || r.history?.some(used)), '该字段已有数据，请保留类型或新建字段')
  }
  if (old) Object.assign(old, { name, type })
  else (p.fields ??= []).push({ id: randomUUID(), name, type })
}

function readValues(fields, patch, previous) {
  check(plain(patch), '自定义字段值无效')
  const values = { ...previous }
  for (const [id, raw] of Object.entries(patch)) {
    const field = fields?.find(f => f.id === id)
    check(field, '找不到自定义字段')
    const value = typeof raw === 'string' ? raw.trim() : raw
    if (value === null || value === '') {
      delete values[id]
      continue
    }
    const invalid = `请检查「${field.name}」的值`
    switch (field.type) {
      case 'number':
        check(Number.isFinite(value) || (typeof value === 'string' && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value) && Number.isFinite(Number(value))), invalid)
        values[id] = Number(value)
        break
      case 'boolean':
        check([true, false, 'true', 'false'].includes(value), invalid)
        values[id] = value === true || value === 'true'
        break
      case 'date':
        check(typeof value === 'string' && value.length === 10, invalid)
        values[id] = publicationDate(value)
        break
      case 'url': values[id] = cleanUrl(value); break
      case 'text':
        check(typeof value === 'string' && value.length <= 12000, invalid)
        values[id] = value
        break
      default: throw new Error(invalid)
    }
  }
  return values
}

function decode(value) {
  check(typeof value === 'string' && value.length && value.length <= 2000000, '文件不能为空或超过 1.5 MB')
  const bytes = Buffer.from(value, 'base64')
  check(bytes.toString('base64') === value, '文件编码无效')
  return bytes
}

export const attachmentDigest = bytes => createHash('sha256').update(bytes).digest('hex')

export function readImage(value) {
  const match = /^data:image\/(png|jpeg|webp|gif|avif);base64,/.exec(value)
  check(match, '请使用 PNG、JPEG、WebP、GIF 或 AVIF 图片')
  const bytes = decode(value.slice(match[0].length))
  const signature = bytes.toString('latin1', 0, 12)
  const valid = { png: signature.startsWith('\x89PNG\r\n\x1a\n'), jpeg: signature.startsWith('\xff\xd8\xff'),
    webp: /^RIFF[\s\S]{4}WEBP/.test(signature), gif: /^GIF8[79]a/.test(signature), avif: /ftypavi[fs]$/.test(signature) }
  check(valid[match[1]], '图片格式与文件内容不匹配')
  return value
}

export function readFile(file) {
  check(plain(file), '请选择支持的本地文档')
  const name = label(file.name, '文件名', 255)
  const ext = name.split('.').at(-1).toLowerCase()
  check(!/[\\/:]/.test(name) && name.includes('.'), '文件名无效')
  check(Object.hasOwn(documentTypes, ext) && documentTypes[ext] === file.mime, '请选择支持的本地文档')
  decode(file.data)
  return { name, mime: file.mime, data: file.data }
}

function readTable(rows) {
  check(Array.isArray(rows) && rows.length && rows.length <= 10000, '请提供 1 至 10000 行表格数据')
  let cells = 0
  const table = rows.map(row => {
    check(Array.isArray(row) && row.length && row.length <= 256, '每行请填写 1 至 256 个单元格')
    cells += row.length
    check(cells <= 50000 && row.every(cell => typeof cell === 'string' && cell.length <= 12000),
      '表格最多 50000 个单元格，每格最多 12000 个字符')
    return row.slice()
  })
  check(table.some(row => row.some(cell => cell.trim())), '请填写表格内容')
  return table
}

function readData(input) {
  check(Array.isArray(input) || plain(input), '请填写 JSON 对象或数组')
  function validate(value, depth) {
    check(depth <= 32, 'JSON 嵌套层数过多')
    if (Array.isArray(value)) value.forEach(item => validate(item, depth + 1))
    else if (plain(value)) {
      for (const [key, item] of Object.entries(value)) {
        check(!['__proto__', 'constructor', 'prototype'].includes(key), 'JSON 键名无效')
        validate(item, depth + 1)
      }
    } else check(value === null || Number.isFinite(value) || ['string', 'boolean'].includes(typeof value), 'JSON 值无效')
  }
  validate(input, 0)
  return structuredClone(input)
}

const inferredType = r => r.file ? 'document' : r.table ? 'table' : r.data ? 'data' : r.url ? 'link' : r.image ? 'image' : 'text'
const extras = { document: 'file', table: 'table', data: 'data' }
const readers = { document: readFile, table: readTable, data: readData }
const explanationFields = ['explanation', 'explanationStale']

// Reuse the same URL key and built-in field checks as collection. The local
// file exception is confined to this UI action, never applyRecords/collect.
function save(p, item, now, replacing = false) {
  check(plain(item), '资料必须是对象')
  const old = item.id === undefined ? undefined : p.records.find(r => r.id === item.id)
  check(item.id === undefined || old, '找不到要编辑的资料')
  const base = replacing ? undefined : old
  const raw = { ...base, ...item }
  const type = raw.type ?? inferredType(raw)
  check(types.includes(type), '请选择有效的资料类型')
  const extra = extras[type]
  for (const key of Object.values(extras)) {
    check(key === extra || item[key] == null, '资料内容和所选类型不一致')
  }
  // Only an untouched field or a version fetched from this record's own
  // history may reuse a stored reference. New input must provide the bytes.
  const storedFile = type === 'document' && (replacing || !Object.hasOwn(item,'file')) && raw.file?.blob
  const content = storedFile ? raw.file : extra && readers[type](raw[extra])
  const storedImage = (replacing || !Object.hasOwn(item,'image')) && imageRef(raw.image)
  const inline = storedImage ? raw.image : typeof raw.image === 'string' && raw.image.startsWith('data:') && readImage(raw.image)
  const fallback = { document: content?.name?.slice(0,240), table: '表格', data: '结构化数据', image: '图片' }[type]
  const title = raw.title == null || raw.title === '' ? fallback : raw.title
  const { data, key } = readItem({ ...raw, title, image: inline ? '' : raw.image }, true, 256000)
  if (raw.channel?.trim()) data.channel = channelName(raw.channel)
  if (inline) data.image = inline
  if (type === 'link') check(data.url, '请填写原件链接')
  if (type === 'image') check(data.image, '请填写图片链接或选择本地图片')
  if (key) check(!p.records.some(r => r !== old && r.url && identity(r.url) === key), '该原件网址已有另一条资料')
  data.title ||= data.url ? new URL(data.url).hostname.slice(0, 240) : '我的笔记'
  data.type = type
  if (extra) data[extra] = content
  const tags = raw.tags === undefined ? [] : readTags(raw.tags)
  const values = readValues(p.fields, item.values === undefined ? {} : item.values, base?.values)
  if (!old) {
    p.records.push({ id: randomUUID(), ...data, tags, values, created: now, updated: now, version: 1,
      unread: false, manual: true, runId: '', history: [] })
    return
  }
  // Re-selecting the same validated original must not consume a version slot.
  if (old.file?.blob && data.file?.data && data.file.name === old.file.name && data.file.mime === old.file.mime
    && attachmentDigest(Buffer.from(data.file.data,'base64')) === old.file.blob) data.file = old.file
  const picture = imageRef(old.image)
  if (picture && data.image.startsWith(`data:${picture.mime};base64,`)
    && attachmentDigest(Buffer.from(data.image.split(',')[1],'base64')) === picture.blob) data.image = old.image
  const contentChanged = Object.keys(data).some(k => !isDeepStrictEqual(k === 'type' ? old.type ?? inferredType(old) : old[k], data[k]))
  const explanationChanged = replacing && explanationFields.some(k => old[k] !== item[k])
  const valuesChanged = !isDeepStrictEqual(values, old.values ?? {})
  if (!contentChanged && !explanationChanged && !valuesChanged && isDeepStrictEqual(tags, old.tags ?? [])) return
  snapshot(old, now)
  for (const key of Object.values(extras)) if (key !== extra) delete old[key]
  Object.assign(old, data, { tags, values })
  // Editing a source prevents a subsequent collection hit from overwriting
  // it. Annotation alone must not cut off updates from its original run.
  if (contentChanged) old.manual = true
  if (replacing) {
    // Only a snapshot from this record may restore or remove its explanation.
    for (const key of explanationFields) {
      if (Object.hasOwn(item, key)) old[key] = item[key]
      else delete old[key]
    }
  } else if ((contentChanged || valuesChanged) && old.explanation) old.explanationStale = true
}

function batch(p, { ids, operation, value, tag, tags }, now) {
  check(Array.isArray(ids) && ids.length && ids.every(validId), '请选择资料')
  const set = new Set(ids)
  const restoring = operation === 'restore'
  const source = restoring ? p.trash ?? [] : p.records
  const records = source.filter(r => set.has(r.id))
  check(records.length === set.size, '资料已变更，请重新选择')
  if (restoring) {
    const keys = new Set(p.records.filter(r => r.url).map(r => identity(r.url)))
    const live = new Set(p.records.map(r => r.id))
    for (const r of records) {
      check(!live.has(r.id), '资料编号已存在')
      if (!r.url) continue
      const key = identity(r.url)
      check(!keys.has(key), '原件网址重复，请先移走当前资料或分开恢复')
      keys.add(key)
    }
    p.trash = source.filter(r => !set.has(r.id))
    for (const r of records) {
      delete r.deletedAt
      p.records.push(r)
    }
  } else if (operation === 'delete') {
    p.records = source.filter(r => !set.has(r.id))
    const trash = p.trash ??= []
    for (const r of records) trash.push(Object.assign(r, { deletedAt: now }))
  } else if (operation === 'tag' || operation === 'untag') {
    const labels = readTags(tags ?? [tag])
    check(labels.length, '请填写标签')
    // Check the combined limits for every record before mutating any of them.
    const updates = records.map(({ tags = [] }) => operation === 'tag'
      ? readTags([...tags, ...labels]) : tags.filter(t => !labels.includes(t)))
    records.forEach((r, index) => {
      if (isDeepStrictEqual(r.tags ?? [], updates[index])) return
      snapshot(r, now)
      r.tags = updates[index]
    })
  } else {
    check(['read', 'unread', 'star', 'unstar'].includes(operation), '未知的批量操作')
    check(value === undefined || typeof value === 'boolean', '批量操作状态无效')
    for (const r of records) {
      if (operation === 'read' || operation === 'unread') r.unread = operation === 'unread' || value === false
      else r.star = operation === 'star' && value !== false
    }
  }
}

export function applyMaterials(p, input, now = Date.now()) {
  check(plain(input) && Number.isSafeInteger(now) && now >= 0, '资料操作参数无效')
  switch (input.action) {
    case 'materials.save': return save(p, input.item, now)
    case 'materials.field': return defineField(p, input.field)
    case 'materials.batch': return batch(p, input, now)
    case 'materials.revert': {
      const record = p.records.find(r => r.id === input.id)
      const entry = Number.isSafeInteger(input.version) && input.version > 0
        ? record?.history?.find(r => r.version === input.version)
        : Number.isSafeInteger(input.historyIndex) && record?.history?.[input.historyIndex]
      check(entry, '找不到要恢复的版本')
      return save(p, { ...entry, id: record.id }, now, true)
    }
    default: throw new Error('未知的资料操作')
  }
}
