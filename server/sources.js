import { createHash } from 'node:crypto'
import { Parser } from 'htmlparser2'
import { checkSignal, readPage, SourceError } from './http.js'
import { clip, collectSeries, dateOf, plain, resolveLink } from './feeds.js'

const block = /^(?:address|article|aside|blockquote|body|dd|details|div|dl|dt|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|summary|table|td|th|tr|ul)$/
const hiddenTag = /^(?:script|style|template|noscript|svg|iframe|canvas|head|title)$/
const noiseTag = /^(?:aside|button|footer|form|input|nav|select|textarea)$/
const noise = /(?:^|[\s_-])(?:advert\w*|ads?|banner|breadcrumb\w*|comments?|cookie\w*|copyright|editsection|footer|menu|mw-editsection|nav(?:bar|box|igation)?|newsletter|pagination|promo|recommend\w*|related|search|share|sharing|sidebar|social|subscribe|toc)(?:$|[\s_-])/i
const extra = /^(?:see also|external links?|references|further reading|bibliography|related (articles|links)|explore with .+|cite this as|参考(?:文献|资料)|參考(?:文獻|資料)|外部(?:链接|連結)|参见|另见|相关链接|延伸阅读)[:：]?$/i
const focus = /(?:^|[\s_-])(?:article-body|entry-content|main-content|post-content|article-content|mw-parser-output|markdown-body)(?:$|[\s_])/i
const bodyTag = /^(?:p|li|blockquote|dd|dt|pre|td|figcaption)$/
const formula = /[=≠≤≥∑√∫²³⇒≡]|\^\d|\\(?:equiv|frac|sum|sqrt)/
const concepts = [/定义|定義|定理|definition|theorem/i, /证明|證明|推导|proof|derivation/i, /例题|例子|举例|示例|示範|example|exercise/i, /反例|条件|條件|限制|counterexample|assumption/i, /应用|應用|application/i]

function metadata(props, attrs) {
  const name = (attrs.property || attrs.name || attrs.itemprop || '').toLowerCase()
  const content = plain(attrs.content)
  if (!content) return
  if (/^(?:author|article:author|dc.creator|byl)$/.test(name) && !/^https?:\/\//i.test(content)) props.author ||= content
  if (/^(?:article:published_time|datepublished|pubdate|publishdate|dc.date.issued)$/.test(name)) props.published ??= dateOf(content)
  if (/^(?:og:title|twitter:title|dc.title|headline)$/.test(name)) props.headline ||= content
}

function structuredData(props, text) {
  if (text.length > 256_000) return
  let data
  try { data = JSON.parse(text) } catch { return }
  for (const item of [data?.['@graph'] || data].flat()) {
    if (!/(?:Article|BlogPosting|Report|WebPage)$/i.test(item?.['@type'])) continue
    const author = Array.isArray(item.author) ? item.author[0] : item.author
    props.author ||= plain(author?.name || author)
    props.published ??= dateOf(item.datePublished)
    props.headline ||= plain(item.headline)
  }
}

// Plain textContent would turn a squared term into multiplication or a
// fraction into adjacent digits. Prefer an author-supplied alternative, then
// transcribe simple MathML. Don't offer a browser text match for these blocks.
function mathText({ tag, parts, alt }) {
  if (alt) return alt
  if (parts.includes(null)) return null
  const [a, b] = parts
  if (tag === 'msup' && a && b) return `(${a})^(${b})`
  if (tag === 'msub' && a && b) return `${a}_(${b})`
  if (tag === 'mfrac' && a && b) return `(${a})/(${b})`
  if (tag === 'msqrt') return `√(${parts.join('')})`
  if (tag === 'semantics') return a
  if (/^(?:math|mrow|mstyle|mo|mi|mn|mtext|mspace|mpadded)$/.test(tag)) return parts.join('')
  return null
}

function documentBlocks(html, url) {
  const props = {}, blocks = [], stack = [], ids = new Map()
  let node = {}, heading, nodes = 0
  let parts = [], linked = 0, edited = false, invalid = false

  function append(text) {
    if (!text) return
    parts.push(text)
    if (node.linked) linked += text.trim().length
  }

  function flush() {
    const text = plain(parts.join(''))
    if (text) {
      const title = /^h[1-6]$/.test(node.tag) || node.tag === 'summary'
      if (title && !node.noise) {
        if (node.tag === 'h1') {
          props.heading ||= text
          heading = undefined
        } else if (node.tag === 'summary') {
          if (node.detail) node.detail.title = clip(text, 100)
        } else heading = { section: clip(text, 150), anchor: node.id || node.childId }
      }
      const section = node.detail?.title || heading?.section
      const content = !node.noise && !node.byline && !invalid && !extra.test(section || '') && linked < text.length * 0.69
      blocks.push({
        text, edited, content, title, section, tag: node.tag, depth: node.focus || 0,
        anchor: node.id || heading?.anchor || node.sectionId,
        density: linked / text.length,
      })
    }
    parts = []
    linked = 0
    edited = invalid = false
  }

  const parser = new Parser({
    onopentag(tag, a) {
      if (++nodes > 110_000 || stack.length > 200) throw new SourceError('limit')
      const id = a.id && a.id.length <= 240 ? a.id : undefined
      if (id) ids.set(id, (ids.get(id) || 0) + 1)
      if (tag === 'meta') metadata(props, a)
      if (tag === 'link' && /^(?:canonical|original)$/i.test(a.rel)) {
        const origin = resolveLink(a.href, url)
        if (origin && new URL(origin).hostname !== new URL(url).hostname) props.origin ||= origin
      }
      if (tag === 'time' && a.datetime && !node.noise && !/modif|updat/i.test(`${a.itemprop} ${a.class}`)) {
        const date = dateOf(a.datetime)
        if (a.itemprop === 'datePublished' || a.pubdate != null) props.published ??= date
        else if (date != null) (props.times ??= []).push(date)
      }
      if (id && /^h[1-6]$/.test(node.tag)) node.childId ||= id
      const label = `${a.class || ''} ${id || ''}`
      const byline = !node.noise && (a.rel === 'author' || a.itemprop === 'author' || /(?:^|[\s_-])(?:byline|author|writtenby)(?:$|[\s_-])/i.test(label))
      const hidden = node.hidden || hiddenTag.test(tag) || 'hidden' in a || a['aria-hidden'] === 'true' || /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(a.style)
      const skip = node.noise || noiseTag.test(tag) || noise.test(label) || /^(?:navigation|contentinfo|complementary|search)$/.test(a.role)
      const isBlock = !hidden && (block.test(tag) || byline || (skip && !node.noise))
      if (isBlock) flush()
      const parent = node
      node = {
        tag, id, hidden, noise: skip, isBlock, byline, linked: parent.linked || tag === 'a',
        focus: Math.max(parent.focus || 0, focus.test(label) || a.itemprop === 'articleBody' ? 3 : tag === 'article' ? 2 : tag === 'main' || a.role === 'main' ? 1 : 0),
        sectionId: tag === 'section' && id && !/^(?:content|main|article)$/i.test(id) ? id : parent.sectionId,
        detail: tag === 'details' ? {} : parent.detail,
        ld: tag === 'script' && a.type === 'application/ld+json',
        math: !hidden && (tag === 'math' || parent.math), alt: a.alttext || a['data-latex'],
        citation: parent.citation || tag === 'sup' && /reference|footnote/i.test(label),
      }
      stack.push(node)
      if (node.ld || node.math || tag === 'title') node.parts = []
      if (hidden) return
      if (tag === 'br' || tag === 'span' && /^(?:lt|rt)$/.test(a.class)) append(' ')
      if (node.citation) edited = true
      else if (!node.math && (tag === 'sup' || tag === 'sub')) {
        append(tag === 'sup' ? '^(' : '_(')
        edited = true
      }
      if (tag === 'img' && /formula|equation|math/i.test(`${label} ${a.src || ''}`)) {
        if (a.alt) append(a.alt)
        else invalid = true
        edited = true
      }
    },
    ontext(text) {
      if (node.parts) {
        if (!node.math || text.trim()) node.parts.push(node.math ? text.trim() : text)
      }
      else if (!node.hidden && !node.citation) append(text)
    },
    onclosetag() {
      const parent = stack.at(-2)
      if (node.ld) structuredData(props, node.parts.join(''))
      if (node.tag === 'title') props.title ||= plain(node.parts.join(''))
      if (node.math) {
        const text = mathText(node)
        if (parent?.math) parent.parts.push(text)
        else {
          if (!text) invalid = true
          append(text)
          edited = true
        }
      } else if (!node.hidden && !node.citation && /^(sup|sub)$/.test(node.tag)) append(')')
      if (node.byline) {
        const name = plain(parts.join(''))
        if (name && name.length <= 140) props.author ||= name.replace(/^By\s+/i, '')
      }
      if (node.isBlock) flush()
      stack.pop()
      node = parent || {}
    },
  })
  parser.end(html)
  flush()
  return { props, blocks, ids }
}

function selectQuotes(blocks, ids, keywords) {
  const corpus = blocks.map(b => b.text).join(' ').toLowerCase()
  const terms = plain(keywords).toLowerCase().split(/[\s,，、;；|]+/).filter(Boolean).slice(0, 16)
  const seen = new Set()
  const candidates = []
  for (const [index, block] of blocks.entries()) {
    const { text, content, title, depth, tag, density, section = '' } = block
    if (!content || title || text.length < (formula.test(text) ? 3 : 8)) continue
    const normalized = text.toLowerCase()
    if (seen.has(normalized)) continue
    seen.add(normalized)
    let concept = concepts.findIndex(pattern => pattern.test(section))
    if (concept < 0) concept = concepts.findIndex(pattern => pattern.test(text.slice(0, 80)))
    const hit = Math.min(...terms.map(t => normalized.indexOf(t)).filter(i => i >= 0))
    const term = hit < Infinity || terms.some(t => section.toLowerCase().includes(t))
    const condition = /^(?:设|設|假设|如果|对于|若|suppose |let |if )/i.test(text)
    const score = depth * 8 + (bodyTag.test(tag) ? 6 : 0) + Math.min(text.length / 15, 8) - density * 12
      + (formula.test(text) ? 6 : 0) + (concept >= 0 ? 6 : 0) + (term ? 14 : 0) + (candidates.length < 2 ? 6 : 0)
      + (condition ? (concept === 0 ? 20 : 5) : 0) - (tag === 'pre' ? 15 : 0)
    candidates.push({ index, score, concept, section, hit })
  }
  // Reserve room for distinct sections and for both reasoning and examples.
  const selected = [], sections = new Map(), used = new Set()
  let remaining = 3600
  while (candidates.length && selected.length < 12 && remaining >= 60) {
    let best = -Infinity, pick = 0
    for (const [i, { section, concept, score }] of candidates.entries()) {
      const rank = score - (sections.get(section) || 0) * 5 + (concept >= 0 && !used.has(concept) ? 14 : 0)
      if (rank > best) { best = rank; pick = i }
    }
    const [{ index, section, concept, hit }] = candidates.splice(pick, 1)
    const { text, edited, anchor } = blocks[index]
    const size = Math.min(remaining, 500)
    let start = hit < Infinity && hit >= size ? Math.max(0, Math.min(text.length - size, hit - Math.floor(size / 3))) : 0
    if (start > 0 && /[\uDC00-\uDFFF]/.test(text[start])) start--
    const quote = clip(text.slice(start), size)
    const needle = quote.toLowerCase()
    const position = corpus.indexOf(needle)
    const unique = !edited && position >= 0 && position === corpus.lastIndexOf(needle)
    const prev = blocks[index - 1], next = blocks[index + 1]
    const before = start ? text.slice(0, start) : prev?.content ? prev.text : ''
    const prefix = before.slice(-80).replace(/^[\uDC00-\uDFFF]/, '')
    const suffix = clip(text.slice(start + quote.length).trimStart() || (next?.content ? next.text : ''), 80)
    selected.push({ index, quote: {
      text: quote, unique, ...(section && { section }), ...(anchor && ids.get(anchor) === 1 && { anchor }),
      ...(prefix && { prefix }), ...(suffix && { suffix }),
    } })
    remaining -= quote.length
    sections.set(section, (sections.get(section) || 0) + 1)
    used.add(concept)
  }
  return selected.sort((a, b) => a.index - b.index).map(row => row.quote)
}

// For a public Markdown file pinned to a full Git commit, read the exact
// repository blob. This avoids quoting the GitHub navigation shell or a later
// edit on the default branch. Only public requests use this path.
function githubDocument(input) {
  const url = new URL(input)
  if (url.origin !== 'https://github.com' || url.search || url.hash) return
  const match = /^\/([\da-z-]{1,39}\/[\w.-]{1,100})\/blob\/([\da-f]{40})\/([\w.\/-]{1,512}\.md)$/i.exec(url.pathname)
  if (!match) return
  const [, repo, commit, path] = match
  return { url, path, repo, api: `https://api.github.com/repos/${repo}/contents/${path}?ref=${commit}` }
}

function markdownFile(page, file, previousQuotes) {
  if (page.url !== file.api) throw new SourceError('redirect')
  const body = JSON.parse(page.text)
  if (body.size > 1024 * 1024) throw new SourceError('limit')
  if (body.type !== 'file' || body.path !== file.path || body.encoding !== 'base64' || typeof body.content !== 'string') throw new SourceError('parse')
  const bytes = Buffer.from(body.content, 'base64')
  const digest = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')
  if (bytes.length !== body.size || digest !== body.sha) throw new SourceError('parse')
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  const quotes = [], headings = []
  let remaining = 3600
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    const heading = /^(#{1,6})\s+(.+)$/.exec(line)
    if (heading) {
      headings.length = heading[1].length - 1
      headings.push(clip(heading[2].trim(),100))
      continue
    }
    const value = line.trim()
    if (value.length < 8 || /^<!--|^```|^!\[/.test(value)) continue
    const excerpt = clip(value,Math.min(remaining,500))
    const anchor = `L${i+1}`
    quotes.push({text:excerpt, section:[...headings.filter(Boolean),anchor].join(' · '), anchor, unique:true})
    remaining -= excerpt.length
    if (quotes.length === 12 || remaining < 60) break
  }
  if (!quotes.length) throw new SourceError('parse')
  file.url.searchParams.set('plain','1')
  return { key:'page', medium:'web', scope:'excerpt', url:file.url.href, title:`${file.repo} · ${file.path}`,
    digest, quotes, retained:previousQuotes?.filter(q=>text.includes(q)) }
}

function webpage({ url, text, type }, { keywords, previousQuotes }) {
  if (type && !/^(?:text\/(?:html|plain)|application\/xhtml\+xml)\b/i.test(type)) throw new SourceError('parse')
  const { props, blocks, ids } = documentBlocks(text, url)
  // Use semantic article/main containers when they actually contain text.
  // Keep the rest in the uniqueness check, but omit it from the body digest.
  if (blocks.some(b => b.content && !b.title && b.depth && b.text.length >= 8)) {
    for (const b of blocks) if (!b.depth) b.content = false
  }
  const title = clip(props.heading || props.headline || props.title || new URL(url).hostname, 260)
  for (const heading of [title, props.title]) {
    if (/^(?:404\b|410\b|page not found|页面不存在|页面已删除)/i.test(heading)) throw new SourceError('missing')
    if (/^(?:access denied|unauthorized|forbidden|sign in\b|log in\b|just a moment\b|attention required|请先登录|登录$|访问受限|安全验证|人机验证|验证码)/i.test(heading)) throw new SourceError('restricted')
  }
  const body = blocks.filter(b => b.content).map(b => b.text).join(' ')
  if (body.length < 500) {
    if (/请(?:先)?登录后|订阅后(?:方可|继续)阅读|verify (?:that )?you are human|sign in to (?:continue|read)/i.test(body)) throw new SourceError('restricted')
    if (/^(?:loading|加载中)[. …。]*$|enable javascript to (?:run|continue|view)/i.test(body)) throw new SourceError('parse')
  }
  const quotes = selectQuotes(blocks, ids, keywords)
  if (!quotes.length) throw new SourceError('parse')
  const digest = createHash('sha256').update(body).digest('hex')
  const retained = Array.isArray(previousQuotes) && [...new Set(previousQuotes)].filter(q => plain(q) && body.includes(plain(q)))
  const published = props.published ?? (props.times?.length === 1 ? props.times[0] : undefined)
  return {
    key: 'page', url, title, medium: 'web', scope: 'excerpt', quotes, digest, ...(retained && { retained }),
    ...(props.author && { author: clip(props.author, 140) }), ...(published != null && { published }),
    ...(props.origin && { origin: props.origin }),
  }
}

export async function collect(source, { signal, token, now = Date.now() } = {}) {
  const timeout = AbortSignal.timeout(45_000)
  const stop = signal ? AbortSignal.any([signal, timeout]) : timeout
  try {
    checkSignal(stop)
    if (source.kind === 'web') {
      const file = githubDocument(source.url)
      const page = await readPage(file?.api ?? source.url, { signal: stop, etag: source.etag, modified: source.modified })
      if (page.unchanged) return { items: [], complete: true, ...page }
      const item = file ? markdownFile(page, file, source.previousQuotes) : webpage(page, source)
      return { items: [item], complete: true, ...(page.etag && { etag: page.etag }), ...(page.modified && { modified: page.modified }) }
    }
    if (source.kind === 'feed' || source.kind === 'github') return await collectSeries(source, { signal: stop, token, now })
    throw new SourceError('parse')
  } catch (error) {
    checkSignal(stop)
    throw error instanceof SourceError ? error : new SourceError('parse')
  }
}
