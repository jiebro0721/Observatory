import { randomUUID } from 'node:crypto'
import { cleanUrl, identify, videoPart } from './links.js'
import { matchingSource } from './sources.js'

const MAX_HISTORY = 10
const MAX_BATCH = 60
const excerptFields = ['title', 'text', 'image', 'author', 'date']
const aliases = new Map([
  ['b站', 'B站'], ['bilibili', 'B站'], ['哔哩哔哩', 'B站'], ['zhihu', '知乎'],
  ['x', 'X'], ['twitter', 'X'], ['推特', 'X'], ['github', 'GitHub'],
  ['youtube', 'YouTube'], ['公众号', '微信公众号'], ['rss', 'RSS / Atom'], ['rss/atom', 'RSS / Atom'],
])

function object(value) {
  return value && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value))
}

function field(value, name, limit) {
  if (value == null) return ''
  if (typeof value !== 'string') throw new Error(`${name}必须是文字`)
  const text = value.trim()
  if (text.length > limit) throw new Error(`${name}不能超过 ${limit} 个字符`)
  return text
}

export function channelName(value) {
  const name = field(value, '渠道名称', 256).normalize('NFKC').trim()
  if (!name || name.length > 256 || /[\x00-\x1f\x7f]/.test(name) || name === 'prototype' || Object.hasOwn(Object.prototype, name)) {
    throw new Error('请提供有效的渠道名称')
  }
  return aliases.get(name.toLowerCase().replace(/\s+/g, '')) || name
}

export function normalizeLimits(limits = {}) {
  if (!object(limits)) throw new Error('渠道上限必须是按渠道名称填写的对象')
  const result = {}
  for (const [key, value] of Object.entries(limits)) {
    const channel = channelName(key)
    if (!Number.isInteger(value) || value < 1 || value > 1000) throw new Error('渠道上限必须是 1 至 1000 的整数')
    if (Object.hasOwn(result, channel)) throw new Error(`渠道 ${channel} 重复设置了上限`)
    result[channel] = value
  }
  return result
}

// Keep the cleaned direct link for opening. Only the lookup key collapses
// alternate entry points, playback cursors and ordering of query parameters.
export function identity(href) {
  const url = new URL(href)
  const { hostname: host, pathname: path, searchParams: query } = url
  if (!url.port && /^(?:(?:www|m)\.)?zhihu\.com$/.test(host)) {
    const answer = /^\/(?:question\/\d+\/)?answer\/(\d+)\/?$/.exec(path)
    if (answer) return `zhihu:answer:${answer[1]}`
    const post = /^\/(question|pin|p)\/(\d+)\/?$/.exec(path)
    if (post) return `zhihu:${post[1]}:${post[2]}`
  }
  if (!url.port && host === 'zhuanlan.zhihu.com' && /^\/p\/\d+\/?$/.test(path)) return `zhihu:p:${path.split('/')[2]}`
  if (!url.port && /^(?:(?:www|mobile|m)\.)?(?:x|twitter)\.com$/.test(host)) {
    const post = /^\/(?:\w+|i\/web)\/status(?:es)?\/(\d+)(?:\/|$)/.exec(path)
    if (post) return `x:${post[1]}`
  }
  if (!url.port && /^(?:(?:www|m|player)\.)?bilibili\.com$/.test(host)) {
    const player = host === 'player.bilibili.com' && path === '/player.html' && !query.has('episodeId')
    const id = player ? query.get('bvid') || `av${query.get('aid')}` : /^\/video\/(\w+)\/?$/.exec(path)?.[1]
    if (id && /^(?:BV[\da-z]+|av\d+)$/i.test(id)) {
      const part = query.has('cid') ? `cid:${query.get('cid')}` : `p:${videoPart(url) || 1}`
      return `bili:${id.slice(0, 2).toLowerCase()}${id.slice(2)}:${part}`
    }
  }
  // A short code identifies only itself. Resolving it to a BV id needs a request.
  if (/(^|\.)(b23\.tv|bili2233\.cn)$/.test(host) || (/(^|\.)bilibili\.com$/.test(host) && path.startsWith('/bangumi/play/'))) {
    for (const key of ['t', 'start', 'end', 'time_continue', 'start_progress']) query.delete(key)
    if (url.hash.startsWith('#t=')) url.hash = ''
  }
  if (!url.port && /^(?:(?:www|m|music)\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)$/.test(host)) {
    const id = host === 'youtu.be' ? path.slice(1).replace(/\/$/, '')
      : path === '/watch' ? query.get('v') : /^\/(?:embed|shorts|live)\/([\w-]+)\/?$/.exec(path)?.[1]
    if (id && /^[\w-]+$/.test(id)) return `youtube:${id}`
  }
  if (!url.port && /^(?:www\.|api\.)?github\.com$/.test(host)) {
    const github = new URL(identify(href).url)
    github.protocol = 'https:'
    if (github.hostname === 'www.github.com') github.hostname = 'github.com'
    // Only owner and repository are case-insensitive, file names and tags aren't.
    if (github.hostname === 'github.com') github.pathname = github.pathname.replace(/^\/[^/]+\/[^/]+/, prefix => prefix.toLowerCase())
    github.searchParams.sort()
    return github.href
  }
  query.sort()
  return url.href
}

export function publicationDate(value) {
  const date = field(value, '发布日期', 64)
  if (!date) return ''
  const day = date.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}(?:T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)?)?$/.test(date)
    || !Number.isFinite(Date.parse(date)) || new Date(day).toISOString().slice(0, 10) !== day) {
    throw new Error('发布日期请填写有效的 YYYY-MM-DD 或 ISO 日期时间，也可以留空')
  }
  return date
}

export function readItem(item, manual, maxText = 12000, policy) {
  if (!object(item)) throw new Error('资料必须是对象')
  const id = field(item.id, '资料编号', 128)
  const title = field(item.title, '标题', 240)
  const text = field(item.text, '摘要', maxText)
  const author = field(item.author, '作者', 240)
  const date = publicationDate(item.date)
  const source = field(item.url, '原件网址', 8192)
  const imageUrl = field(item.image, '图片网址', 8192)
  if (!manual && !source) throw new Error('自动收集的资料必须有公开原件网址')
  if (!title && !text && !source && !imageUrl) throw new Error('请填写资料内容或原件网址')
  const url = source && cleanUrl(source)
  const match = matchingSource(url, policy)
  if (!manual && policy?.mode === 'only' && !match) return null
  const image = imageUrl && cleanUrl(imageUrl)
  const host = url && new URL(url).hostname
  const platform = url && (/(^|\.)github\.com$/.test(host) ? 'GitHub' : identify(url).platform)
  const label = field(item.channel, '渠道名称', 256)
  const channel = channelName(platform && platform !== host ? platform : label || match?.name || host || '我的笔记')
  return { id, key: url && identity(url), data: { title, text, url, image, channel, author, date } }
}

// Keep first-hit order and fill in missing evidence from later hits in the same
// batch. Replaying that batch must not create alternating revisions.
function readBatch(items, manual, policy, report) {
  const batch = items.map(item => readItem(item, manual, undefined, policy))
  if (manual) return batch
  const unique = new Map()
  for (const entry of batch) {
    // Exclude hits before merging alternate URLs: an unapproved alias must
    // never contribute an excerpt to an otherwise eligible original.
    if (!entry) { report.outOfScope = (report.outOfScope ?? 0) + 1; continue }
    const first = unique.get(entry.key)
    if (!first) {
      unique.set(entry.key, entry)
      continue
    }
    if (first.id && entry.id && first.id !== entry.id) throw new Error('同一原件对应多个资料编号')
    report.skipped++
    first.id ||= entry.id
    for (const key of excerptFields) first.data[key] ||= entry.data[key]
  }
  return [...unique.values()]
}

// Record versions are independent of project revisions. Older projects have no
// version counter: the first edit pins their current contents to version 1.
export function snapshot(record, now) {
  const { history = [], ...previous } = record
  previous.version ??= 1
  history.push(previous)
  if (history.length > MAX_HISTORY) history.splice(1, history.length - MAX_HISTORY)
  Object.assign(record, { history, updated: now, version: previous.version + 1 })
}

function checkTarget(item, versions, keys) {
  if (!object(item) || Reflect.ownKeys(item).some(key => typeof key !== 'string' || !keys.includes(key))) {
    throw new Error('资料说明或所选范围包含无效字段')
  }
  const { id, version } = item
  if (typeof id !== 'string' || !id || id.length > 128) {
    throw new Error('资料编号无效')
  }
  if (!Number.isSafeInteger(version) || version < 1) throw new Error('请提供有效的资料版本号')
  if (versions.has(id)) throw new Error('资料编号重复')
  versions.set(id, version)
}

export function applyExplanations(project, input) {
  if (!object(input) || Reflect.ownKeys(input).some(key => typeof key !== 'string' || !['explanations', 'selection', 'now'].includes(key))) {
    throw new Error('资料说明写入参数无效')
  }
  const { explanations, selection, now = Date.now() } = input
  if (!Array.isArray(explanations) || !explanations.length || explanations.length > MAX_BATCH) {
    throw new Error(`每次请提交 1 至 ${MAX_BATCH} 条资料说明`)
  }
  if (!Number.isSafeInteger(now) || now < 0) throw new Error('资料说明写入时间无效')
  const records = new Map(project.records.map(r => [r.id, r]))
  const scope = new Map(), seen = new Map(), changes = []
  if (selection !== undefined) {
    if (!Array.isArray(selection) || !selection.length) throw new Error('请选择本工程的资料范围')
    for (const item of selection) {
      checkTarget(item, scope, ['id', 'version'])
      if (!records.has(item.id)) throw new Error('找不到本工程中选定的资料')
    }
  }
  // A menu selection can span several batches. Check live versions only for
  // this batch, before taking even the first snapshot.
  for (const item of explanations) {
    checkTarget(item, seen, ['id', 'version', 'explanation'])
    const { id, version } = item
    const explanation = field(item.explanation, '资料说明', 1000)
    if (!explanation) throw new Error('资料说明不能为空')
    if (selection && scope.get(id) !== version) throw new Error('资料编号或版本超出本次选定范围，请重新选择')
    const record = records.get(id)
    if (!record) throw new Error('找不到本工程中的资料')
    if ((record.version ?? 1) !== version) throw new Error('资料版本冲突，请重新读取后再整理')
    if (record.explanation !== explanation || record.explanationStale) changes.push({ record, explanation })
  }
  const ids = []
  for (const { record, explanation } of changes) {
    snapshot(record, now)
    record.explanation = explanation
    record.explanationStale = false
    ids.push(record.id)
  }
  return { updated: ids.length, skipped: explanations.length - ids.length, ids }
}

function revise(record, data, manual, runId, now) {
  // A subsequent hit can be a partial excerpt. Do not clear previous evidence
  // or change a direct link just because the search used another URL alias.
  if (!manual) {
    data.url = record.url
    data.channel = record.channel
    for (const key of excerptFields) data[key] ||= record[key]
  }
  if (Object.keys(data).every(key => record[key] === data[key])) return false
  snapshot(record, now)
  Object.assign(record, data, { unread: !manual, manual, runId: manual ? record.runId : runId })
  if (record.explanation) record.explanationStale = true
  return true
}

// The caller saves/discards the whole project transactionally. run.counts is
// the persisted number of new records per channel, shared by pages and retries.
// Only changed records appear in ids, in the order received.
export function applyRecords(project, { items, runId, manual = false, now = Date.now() }) {
  if (!Array.isArray(items) || (!manual && items.length > MAX_BATCH)) throw new Error('请提交资料数组，自动收集每次最多 60 条')
  if (typeof manual !== 'boolean' || !Number.isSafeInteger(now) || now < 0) throw new Error('资料写入参数无效')
  const run = !manual && typeof runId === 'string' && runId && project.runs?.find(entry => entry.id === runId)
  if (!manual && !run) throw new Error('找不到本工程的搜集轮次，请核对轮次编号')
  const limits = manual ? {} : normalizeLimits(run.limits??project.limits)
  const policy = manual ? undefined : run.sourcePolicy
  const report = { added: 0, updated: 0, skipped: 0, limited: 0, ids: [] }
  const batch = readBatch(items, manual, policy, report)
  const byId = new Map(), byUrl = new Map()
  for (const record of project.records) {
    byId.set(record.id, record)
    if (record.url) byUrl.set(identity(record.url), record)
  }
  for (const { id, key, data } of batch) {
    const record = id ? byId.get(id) : byUrl.get(key)
    if (id && !record) throw new Error('找不到要编辑的资料')
    if (id && !manual && byUrl.get(key) !== record) throw new Error('原件网址与资料编号不匹配')
    if (id && key && byUrl.has(key) && byUrl.get(key) !== record) throw new Error('该原件网址已有另一条资料')
    if (record && (manual ? !id : record.manual)) {
      report.skipped++
      continue
    }
    if (!data.title && (manual || !record)) data.title = data.url ? new URL(data.url).hostname.slice(0, 240) : '我的笔记'
    if (record) {
      if (policy?.mode === 'only' && !matchingSource(record.url, policy)) {
        report.outOfScope = (report.outOfScope ?? 0) + 1
        continue
      }
      const oldKey = record.url && identity(record.url)
      if (!revise(record, data, manual, runId, now)) {
        report.skipped++
        continue
      }
      if (oldKey && oldKey !== key) byUrl.delete(oldKey)
      if (key) byUrl.set(key, record)
      report.updated++
      report.ids.push(record.id)
      continue
    }
    if (!manual) {
      const counts = run.counts ??= {}
      const used = counts[data.channel] ?? 0
      if (!Number.isSafeInteger(used) || used < 0) throw new Error('本轮渠道计数无效')
      if (used >= (limits[data.channel] ?? Infinity)) {
        report.limited++
        continue
      }
      counts[data.channel] = used + 1
    }
    const added = { id: randomUUID(), ...data, created: now, updated: now, version: 1, unread: !manual, manual, history: [], runId: manual ? '' : runId }
    project.records.push(added)
    byId.set(added.id, added)
    if (key) byUrl.set(key, added)
    report.added++
    report.ids.push(added.id)
  }
  return report
}
