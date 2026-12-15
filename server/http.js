import dns from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib'
import { cleanUrl, isPublicAddress } from './links.js'

const errors = {
  missing: '原件不存在或已被移除',
  restricted: '访问受限，请检查读取权限',
  rate: '信源请求达到限额，请稍后重试',
  network: '连接信源失败或响应中断',
  timeout: '检查信源超时，请稍后重试',
  aborted: '本次检查已取消',
  unsafe: '仅允许读取安全的公网 HTTP 或 HTTPS 地址',
  redirect: '原件跳转异常，请核对信源地址',
  limit: '信源内容过大，请改用范围较小的入口',
  parse: '无法可靠解析信源，可能已改版或格式不符',
  repository: '请使用 GitHub 仓库或其 Releases 列表地址',
}

// Only messages written here can escape the transport/parser boundary. Native
// errors can include request URLs, headers or fragments of the response.
export class SourceError extends Error {
  constructor(code) {
    super(errors[code])
    this.code = code
  }
}

export function checkSignal(signal) {
  if (signal?.aborted) throw new SourceError(signal.reason?.name === 'TimeoutError' ? 'timeout' : 'aborted')
}

// This is the socket's lookup itself. No second resolution or pooled socket
// can substitute another address after validation. Reject mixed answers too.
function lookup(host, options, done) {
  dns.lookup(host, { all: true }, (error, records) => {
    if (error || !records?.length) return done(new SourceError('network'))
    if (records.some(r => !isPublicAddress(r.address))) return done(new SourceError('unsafe'))
    if (options.all) return done(null, records)
    done(null, records[0].address, records[0].family)
  })
}

function target(value, base) {
  try {
    // Node bypasses lookup for IP literals. cleanUrl validates them here.
    const url = new URL(cleanUrl(base ? new URL(value, base).href : value))
    url.hash = ''
    return url
  } catch {
    throw new SourceError('unsafe')
  }
}

const MAX_BYTES = 4 * 1024 * 1024
const codecs = new Map([['gzip', createGunzip], ['deflate', createInflate], ['br', createBrotliDecompress]])

function decode(buffer, type) {
  const probe = buffer.toString('latin1', 0, 2048)
  const charset = /\bcharset\s*=\s*["']?([\w.-]+)/i.exec(type)?.[1]
    || /^\s*<\?xml[^>]*\bencoding\s*=\s*["']([\w.-]+)/i.exec(probe)?.[1]
    || /<meta\b[^>]*\bcharset\s*=\s*["']?([\w.-]+)/i.exec(probe)?.[1]
  try {
    const encoding = probe.startsWith('\xff\xfe') ? 'utf-16le' : probe.startsWith('\xfe\xff') ? 'utf-16be'
      : probe.startsWith('\xef\xbb\xbf') ? 'utf-8' : charset || 'utf-8'
    return new TextDecoder(encoding, { fatal: true }).decode(buffer)
  } catch {
    throw new SourceError('parse')
  }
}

async function body(response, signal) {
  const encoding = response.headers['content-encoding']?.trim().toLowerCase()
  if (Number(response.headers['content-length']) > MAX_BYTES) throw new SourceError('limit')
  if (encoding && encoding !== 'identity' && !codecs.has(encoding)) throw new SourceError('parse')
  let received = 0
  const limit = new Transform({
    transform(chunk, _, next) {
      received += chunk.length
      next(received > MAX_BYTES ? new SourceError('limit') : null, chunk)
    },
  })
  const chunks = []
  let size = 0
  const streams = [response, limit]
  if (codecs.has(encoding)) streams.push(codecs.get(encoding)())
  await pipeline(...streams, async data => {
    for await (const chunk of data) {
      size += chunk.length
      if (size > MAX_BYTES) throw new SourceError('limit')
      chunks.push(chunk)
    }
  }, { signal })
  if (!response.complete || !size) throw new SourceError(!size ? 'parse' : 'network')
  return decode(Buffer.concat(chunks), response.headers['content-type'])
}

function validators(etag, modified) {
  const result = {}
  if (typeof etag === 'string' && /^(?:W\/)?"[!#-~]{0,255}"$/.test(etag)) result.etag = etag
  if (typeof modified === 'string' && /^[A-Za-z]{3}, \d\d [A-Za-z]{3} \d{4} \d\d:\d\d:\d\d GMT$/.test(modified) && Number.isFinite(Date.parse(modified))) result.modified = modified
  return result
}

async function request(url, { signal, etag, modified }, api) {
  const timeout = AbortSignal.timeout(18_000)
  const stop = signal ? AbortSignal.any([signal, timeout]) : timeout
  const previous = validators(etag, modified)
  const headers = {
    'User-Agent': 'Observatory/1.0 (personal feed reader)',
    Accept: api ? 'application/vnd.github+json' : 'text/html, application/atom+xml, application/rss+xml, application/xml, */*;q=0.5',
    'Accept-Encoding': 'gzip, deflate, br',
  }
  if (api?.token) headers.Authorization = `Bearer ${api.token}`
  if (api) headers['X-GitHub-Api-Version'] = '2026-03-10'
  if (previous.etag) headers['If-None-Match'] = previous.etag
  if (previous.modified) headers['If-Modified-Since'] = previous.modified

  const seen = new Set()
  try {
    for (;;) {
      checkSignal(stop)
      if (seen.has(url.href) || seen.size > 5) throw new SourceError('redirect')
      seen.add(url.href)
      const transport = url.protocol === 'https:' ? https : http
      const response = await new Promise((resolve, reject) => {
        transport.get(url, { headers, lookup, signal: stop, agent: false }, resolve).on('error', reject)
      })
      try {
        const { statusCode: status, headers: h } = response
        const current = validators(h.etag, h['last-modified'])
        if (status === 304) {
          if (seen.size !== 1 || !(previous.etag || previous.modified)) throw new SourceError('parse')
          return { unchanged: true, ...previous, ...current }
        }
        if ([301, 302, 303, 307, 308].includes(status)) {
          if (api || !h.location) throw new SourceError('redirect')
          url = target(h.location, url)
          delete headers['If-None-Match']
          delete headers['If-Modified-Since']
          continue
        }
        if (status === 404 || status === 410) throw new SourceError('missing')
        if (status === 429 || (status === 403 && (h['x-ratelimit-remaining'] === '0' || h['retry-after']))) throw new SourceError('rate')
        if ([401, 402, 403, 407, 451].includes(status)) throw new SourceError('restricted')
        if (status !== 200) throw new SourceError('network')
        const text = await body(response, stop)
        return { url: url.href, text, type: h['content-type'] || '', link: h.link, ...(seen.size === 1 && current) }
      } finally {
        response.destroy()
      }
    }
  } catch (error) {
    checkSignal(stop)
    throw error instanceof SourceError ? error : new SourceError('network')
  }
}

export async function readPage(url, options = {}) {
  return request(target(url), options)
}

export function githubRepo(value) {
  let url
  try { url = new URL(value) } catch { throw new SourceError('repository') }
  const path = url.origin === 'https://github.com' ? /^\/([^/]+)\/([^/]+)(?:\/releases(?:\.atom)?)?\/?$/
    : url.origin === 'https://api.github.com' ? /^\/repos\/([^/]+)\/([^/]+)\/releases\/?$/ : null
  const match = path?.exec(url.pathname)
  if (!match || url.username || url.password || url.search || url.hash || !/^[a-z\d-]{1,39}$/i.test(match[1]) || !/^[a-z\d_.-]{1,100}$/i.test(match[2])) throw new SourceError('repository')
  return `${match[1]}/${match[2]}`
}

// The only transport entry point that accepts a credential. Neither a feed's
// next link nor a server-provided Location can choose the authenticated URL.
export async function readReleases(sourceUrl, page, options = {}) {
  const repo = githubRepo(sourceUrl)
  if (!Number.isSafeInteger(page) || page < 1) throw new SourceError('repository')
  const url = new URL(`https://api.github.com/repos/${repo}/releases?per_page=30&page=${page}`)
  return request(url, options, { token: options.token })
}
