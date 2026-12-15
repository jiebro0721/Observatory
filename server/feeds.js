import { createHash } from 'node:crypto'
import { Parser } from 'htmlparser2'
import { SaxesParser } from 'saxes'
import { cleanUrl } from './links.js'
import { checkSignal, githubRepo, readPage, readReleases, SourceError } from './http.js'

export function plain(text) {
  return typeof text === 'string' ? text.replace(/\s+/gu, ' ').trim() : ''
}

export function clip(text, size = 500) {
  return text.slice(0, size).replace(/[\uD800-\uDBFF]$/, '').trimEnd()
}

export function resolveLink(value, base) {
  if (!value?.trim()) return
  try { return cleanUrl(new URL(value.trim(), base).href) } catch { return undefined }
}

export function dateOf(value) {
  if (typeof value !== 'string' || value.length > 100) return
  // Date.parse accepts stray year-like numbers and rolls impossible calendar
  // dates into the next month. Neither is evidence of a coverage boundary.
  const iso = /^(\d{4})-(\d\d)-(\d\d)(?:T|\s|$)/i.exec(value)
  if (iso) {
    const [, year, month, day] = iso.map(Number)
    if (!day || month < 1 || month > 12 || day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return
  } else if (!/^(?:[a-z]{3},?\s+)?\d{1,2}\s+[a-z]{3}\s+\d{4}\b/i.test(value)) return
  const date = Date.parse(value)
  if (Number.isFinite(date)) return date
}

function key(type, value) {
  return `${type}:${createHash('sha256').update(value).digest('hex')}`
}

// Feed content may be HTML even when escaped or wrapped in CDATA. Keep only
// short text passages. No markup, subresources or executable content leave here.
function fragments(html) {
  const parts = []
  let hidden = 0, nodes = 0
  const block = /^(?:h[1-6]|p|li|tr|div|br|pre|blockquote)$/
  const parser = new Parser({
    onopentag(tag, attrs) {
      if (++nodes > 60_000) throw new SourceError('limit')
      if (hidden || /^(script|style|noscript|template|svg|iframe)$/.test(tag) || 'hidden' in attrs) hidden++
      else if (block.test(tag)) parts.push('\n')
    },
    ontext(text) { if (!hidden) parts.push(text) },
    onclosetag(tag) {
      if (hidden) hidden--
      else if (block.test(tag)) parts.push('\n')
    },
  })
  parser.end(html)
  return parts.join('').split(/\n+/).map(plain).filter(Boolean)
}

// Keep field boundaries and xml:base on individual elements. In particular an
// entry's nested <source> or <media:title> must not replace its own identity.
function xmlTree(text, url) {
  const parser = new SaxesParser({ xmlns: true })
  const stack = []
  let root, count = 0
  const invalid = () => { throw new SourceError('parse') }
  parser.on('error', invalid)
  parser.on('doctype', invalid)
  parser.on('opentag', tag => {
    if (++count > 60_000 || stack.length > 64) throw new SourceError('limit')
    const parent = stack.at(-1)
    const attr = Object.fromEntries(Object.values(tag.attributes).map(a => [a.name, a.value]))
    const base = attr['xml:base'] ? new URL(attr['xml:base'], parent?.base ?? url).href : parent?.base ?? url
    const node = { name: tag.local.toLowerCase(), uri: tag.uri, attr, base, children: [], parts: [] }
    if (!parent) root = node
    else parent.children.push(node)
    stack.push(node)
  })
  const append = value => stack.at(-1)?.parts.push(value)
  parser.on('text', append)
  parser.on('cdata', append)
  parser.on('closetag', () => {
    const node = stack.pop()
    node.text = node.parts.join('').trim()
    delete node.parts
    // Only inline markup inside entry fields needs to be flattened.
    if (stack.length >= 3 && node.text && !/^(?:script|style|noscript|template|iframe)$/.test(node.name)) append(` ${node.text} `)
  })
  parser.write(text).close()
  if (!root) invalid()
  return root
}

const atomURI = 'http://www.w3.org/2005/Atom'
const historyURI = 'http://purl.org/syndication/history/1.0'
const dcURI = 'http://purl.org/dc/elements/1.1/'
const contentURI = 'http://purl.org/rss/1.0/modules/content/'
const field = (node, name, uri = node.uri) => node.children.find(c => c.name === name && c.uri === uri)
const value = (node, ...names) => names.map(name => field(node, name)?.text).find(Boolean)
const linksOf = node => node.children.filter(c => c.name === 'link' && (!c.uri || c.uri === node.uri || c.uri === atomURI))
const href = node => node && resolveLink(node.attr.href || node.text, node.base)

function authorOf(node) {
  const author = field(node, 'author') || field(node, 'creator', dcURI)
  const name = author && (value(author, 'name') || author.text)
  return clip(plain(name).replace(/^[^\s@]+@\S+\s*\((.+)\)$/, '$1'), 140)
}

function articleLink(node, guid) {
  const candidates = linksOf(node).filter(c => !c.attr.rel || c.attr.rel === 'alternate')
  const article = candidates.find(c => !c.attr.type || /^text\/html|^application\/xhtml\+xml/.test(c.attr.type))
  if (article) return href(article)
  if (candidates.length) return href(candidates[0])
  if (guid && guid.attr.isPermaLink?.toLowerCase() !== 'false' && /^https?:\/\//i.test(guid.text)) return href(guid)
  return resolveLink(node.attr['rdf:about'], node.base)
}

function releaseKey(url, repo) {
  const parsed = new URL(url)
  const path = `/${repo}/releases/tag/`
  if (parsed.origin !== 'https://github.com' || !parsed.pathname.toLowerCase().startsWith(path.toLowerCase())) return
  try {
    const tag = decodeURIComponent(parsed.pathname.slice(path.length))
    if (tag) return key('release', tag)
  } catch { /* Malformed tag URL. */ }
}

function passages(lines) {
  const boilerplate = /^(?:release notes|released on \d{4}-\d\d-\d\d\.?|what['’]s (?:new|changed)|new contributors|full changelog|bug fixes|enhancements|improvements|breaking changes|documentation|features|changelog)[:：]?$/i
  const useful = lines.filter(line => line.length >= 10 && !/^https?:\/\/\S+$/.test(line) && !boilerplate.test(line))
  return [...new Set(useful.length ? useful : lines)].slice(0, 4).map(line => ({ text: clip(line), unique: false }))
}

function feedEntry(node, atom, repo, fallbackAuthor) {
  const guid = field(node, atom ? 'id' : 'guid')
  const url = articleLink(node, guid)
  if (!url) return
  const identity = guid?.text || node.attr['rdf:about'] || url
  const id = repo ? releaseKey(url, repo) : key('post', identity)
  if (!id) return
  const headline = field(node, 'title')
  const richTitle = headline && (headline.attr.type === 'html' || !atom && /<\/?[a-z][\w:-]*(?:\s|\/?>)/i.test(headline.text))
  const title = headline && (richTitle ? fragments(headline.text).join(' ') : plain(headline.text))
  const content = field(node, 'content') || field(node, 'encoded', contentURI)
  const summary = field(node, atom ? 'summary' : 'description')
  const body = summary?.text && !(repo && content?.text) ? summary : content
  const lines = !body?.text ? [] : atom && (!body.attr.type || body.attr.type === 'text')
    ? [plain(body.text)] : fragments(body.text)
  if (!title && !lines.length) return
  const published = dateOf(value(node, 'published', 'issued', 'pubdate') || field(node, 'date', dcURI)?.text)
  const updated = dateOf(value(node, 'updated', 'modified'))
  const author = authorOf(node) || fallbackAuthor
  const origin = href(linksOf(node).find(c => c.attr.rel === 'original'))
  const quoted = repo && body === content && lines.length
  const item = {
    key: id, url, title: clip(title || lines[0], 260), medium: repo ? 'release' : 'post',
    scope: quoted ? 'excerpt' : lines.length ? 'summary' : 'title',
    quotes: quoted ? passages(lines) : [{ text: clip(lines.join(' ') || title), unique: false }],
    ...(author && { author }), ...(published != null && { published }), ...(updated != null && { updated }),
    ...(origin && origin !== url && { origin }),
  }
  // Atom updated is useful for discovery. It need not be a publication date.
  return { item, time: updated ?? published }
}

function parseFeed(page, repo) {
  const root = xmlTree(page.text, page.url)
  const atom = root.name === 'feed' && (!root.uri || [atomURI, 'http://purl.org/atom/ns#'].includes(root.uri))
  const rdf = root.name === 'rdf' && root.uri === 'http://www.w3.org/1999/02/22-rdf-syntax-ns#'
  const channel = atom ? root : rdf ? field(root, 'channel', 'http://purl.org/rss/1.0/')
    : root.name === 'rss' && field(root, 'channel')
  if (!channel || (repo && !atom)) throw new SourceError('parse')
  const nodes = (rdf ? root : channel).children.filter(n => n.name === (atom ? 'entry' : 'item') && n.uri === channel.uri)
  if (!nodes.length && !value(channel, 'title')) throw new SourceError('parse')
  const author = authorOf(channel)
  const entries = nodes.map(node => feedEntry(node, atom, repo, author))
  const next = linksOf(channel).find(n => ['next', 'prev-archive'].includes(n.attr.rel))
  const nextUrl = href(next)
  return { entries, next: nextUrl, brokenLink: !!next && !nextUrl, full: !!field(channel, 'complete', historyURI) }
}

function releaseEntry(raw, repo) {
  if (!raw || typeof raw.html_url !== 'string' || typeof raw.tag_name !== 'string' || !raw.tag_name) return
  const url = resolveLink(raw.html_url)
  const id = url && releaseKey(url, repo)
  const published = dateOf(raw.published_at)
  const updated = dateOf(raw.updated_at)
  if (!id || published == null) return
  const title = clip(plain(raw.name) || plain(raw.tag_name), 260)
  const author = clip(plain(raw.author?.login), 140)
  // Prefer the visible link label so a public API/Atom switch keeps the
  // same release and does not routinely record presentation-only revisions.
  const lines = typeof raw.body === 'string' ? raw.body.split(/\r?\n/)
    .map(line => plain(line).replace(/^(?:#{1,6}|[*+-])\s+/, '')
      .replace(/\[([^\]]{1,200})\]\(https?:\/\/[^)\s]{1,2048}\)/gi, '$1')
      .replace(/`([^`]{1,250})`/g, '$1')).filter(Boolean) : []
  const item = {
    key: id, url, title, published, ...(updated != null && { updated }), ...(author && { author }), medium: 'release',
    scope: lines.length ? 'excerpt' : 'title', quotes: passages(lines.length ? lines : [title]),
  }
  return { item, time: published }
}

function parseReleases(page, repo) {
  const rows = JSON.parse(page.text)
  if (!Array.isArray(rows)) throw new SourceError('parse')
  const entries = rows.filter(row => row?.draft !== true).map(row => releaseEntry(row, repo))
  // Never follow a URL from the API's Link field. Request the next integer
  // page on the same repository. A full page without Link may be truncated.
  const next = /\brel\s*=\s*"?next\b/i.test(page.link) || (!page.link && rows.length === 30)
  return { entries, next, full: !next }
}

const MAX_PAGES = 8
const MAX_ITEMS = 250

export async function collectSeries(source, { signal, token, now }) {
  const repo = source.kind === 'github' && githubRepo(source.url)
  const start = source.since ?? now - (source.days ?? 30) * 86_400_000
  const knownKeys = new Set(source.knownKeys)
  const records = new Map()
  const gaps = new Set()
  const seen = new Set()
  let api = !!repo, url = source.url, covered = false, etag, modified
  for (let index = 1; index <= MAX_PAGES; index++) {
    checkSignal(signal)
    const options = { signal, ...(index === 1 && { etag: source.etag, modified: source.modified }) }
    let response, page
    try {
      if (api) {
        try {
          response = await readReleases(source.url, index, { ...options, token })
        } catch (error) {
          if (error.code !== 'rate' || token || index !== 1) throw error
          api = false
          url = `https://github.com/${repo}/releases.atom`
        }
      }
      if (!api) response = await readPage(url, repo ? { signal } : options)
      if (response.unchanged) return { items: [], complete: true, ...response }
      if (!api && repo && response.url !== url) throw new SourceError('redirect')
      if (seen.has(response.url)) throw new SourceError('redirect')
      seen.add(response.url)
      if (index === 1 && (!repo || api)) ({ etag, modified } = response)
      page = api ? parseReleases(response, repo) : parseFeed(response, repo)
      if (page.entries.length && !page.entries.some(Boolean)) throw new SourceError('parse')
    } catch (error) {
      checkSignal(signal)
      if (index === 1) throw error
      const reason = error instanceof SourceError ? error.message : '读取失败'
      gaps.add(`第 ${index} 页${reason}，时间窗尚未补齐`)
      break
    }
    let last = Infinity, chronological = true
    for (const entry of page.entries) {
      if (!entry) {
        gaps.add('部分条目缺少有效原件或内容')
        continue
      }
      const { item, time } = entry
      if (time == null) gaps.add('部分条目缺少有效日期，无法确认时间范围')
      else {
        if (time > last) chronological = false
        last = time
      }
      // Capture revisions still present on pages already needed for this
      // window. Never request extra pages solely to chase old records.
      if (time < start && !knownKeys.has(item.key)) continue
      const known = records.get(item.key)
      if (known && (known.time ?? 0) >= (time ?? 0)) continue
      if (!known && records.size >= MAX_ITEMS) {
        gaps.add('条目过多，请缩小回看范围')
        break
      }
      records.set(item.key, entry)
    }
    // A pinned old post at the top does not establish coverage of the gap.
    if (page.full || last <= start && (chronological || !page.next)) {
      covered = true
      break
    }
    if (page.brokenLink) gaps.add('下一页地址不可用')
    if (!page.next || repo && !api || records.size >= MAX_ITEMS) break
    url = page.next
  }
  if (!covered && !gaps.size) gaps.add('仅取得部分记录，未能覆盖回看起点')
  const complete = covered && !gaps.size
  const warnings = [...gaps]
  if (repo && !api) warnings.unshift('GitHub 公共接口达到限额，改读官方 Atom，按更新时间检查近期版本')
  const items = [...records.values()].sort((a, b) => (b.time ?? 0) - (a.time ?? 0)).map(r => r.item)
  return {
    items, complete, ...(warnings.length && { warning: warnings.join('。') }),
    ...(complete && etag && { etag }), ...(complete && modified && { modified }),
  }
}
