import { cleanUrl, identify, videoPart } from './links.js'

const MAX_BYTES = 1024 * 1024
const MAX_CUES = 5000
const MAX_QUOTE = 8000

function field(value, name, limit) {
  if (value == null) return ''
  if (typeof value !== 'string' || value.length > limit || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)) {
    throw new Error(`${name}须为不超过 ${limit} 个字符的纯文本`)
  }
  return value.trim()
}

function checkPosition({ part, page, start, end }) {
  for (const [name, n] of [['分 P', part], ['文件页序', page]]) {
    if (n != null && (!Number.isSafeInteger(n) || n <= 0 || n > 1_000_000)) throw new Error(`${name}须为有效的正整数`)
  }
  for (const sec of [start, end]) {
    if (sec != null && (!Number.isFinite(sec) || sec < 0 || sec >= 3_600_000)) throw new Error('片段起止时间须为有效的非负秒数')
  }
  if (end != null && (start == null || end <= start)) throw new Error('请给出起始时间，并确保结束时间晚于起始时间')
}

function inferFormat(content) {
  if (/^WEBVTT(?:\s|$)/.test(content)) return 'vtt'
  if (/^(?:\d+[ \t]*\n)?\d+:\d+[:.,]\d+[^\n]*-->/.test(content)) return 'srt'
  return 'text'
}

function milliseconds(value, format, block) {
  const match = format === 'vtt'
    ? /^(?:(\d{2,3}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/.exec(value)
    : /^(\d{2,3}):([0-5]\d):([0-5]\d)[,.](\d{3})$/.exec(value)
  if (!match) throw new Error(`字幕第 ${block} 块时间码格式无效，请检查时、分、秒和毫秒`)
  const [, h = '0', m, s, ms] = match
  return ((Number(h) * 60 + Number(m)) * 60 + Number(s)) * 1000 + Number(ms)
}

// Treat cue payloads as plain text. Strip presentational markup before decoding
// character references so quoted literal angle brackets remain literal.
function cueText(payload) {
  const entities = { amp: '&', lt: '<', gt: '>', nbsp: ' ', quot: '"', apos: "'", lrm: '\u200e', rlm: '\u200f' }
  return payload
    .replace(/<\/?(?:[biuc]|v|ruby|rt|lang|font)(?=[.\s>])[^<>\n]*>|<(?:\d+:)?\d{2}:\d{2}\.\d{3}>/gi, '')
    .replace(/&(amp|lt|gt|nbsp|quot|apos|lrm|rlm);/g, (_, name) => entities[name])
    .trim()
}

function subtitleItems(content, format, base, part) {
  const vtt = format === 'vtt'
  const blocks = content.split(/\n(?:[ \t]*\n)+/)
  if (vtt && (!/^WEBVTT(?:[ \t]|\n|$)/.test(blocks[0]) || blocks[0].includes('-->'))) {
    throw new Error('VTT 须以 WEBVTT 开头，并在头部和字幕之间留空行')
  }
  const items = []
  let previous = -1
  let occurrence = 0
  for (let i = vtt ? 1 : 0; i < blocks.length; i++) {
    const block = blocks[i].trim()
    if (vtt && /^(NOTE|STYLE|REGION)(?:\s|$)/.test(block)) {
      if (block.includes('-->')) throw new Error(`字幕第 ${i + 1} 块说明和字幕之间须留空行`)
      continue
    }
    if (items.length >= MAX_CUES) throw new Error(`一次最多导入 ${MAX_CUES} 段字幕，请分批导入`)
    const lines = block.split('\n')
    if (!lines[0].includes('-->') && (vtt || /^\d+$/.test(lines[0].trim()))) lines.shift()
    const timing = /^(\S+)\s+-->\s+(\S+)(.*)$/.exec(lines.shift()?.trim())
    if (!timing || lines.some(line => line.includes('-->')) || (timing[3] && (!vtt || !/^(?:[ \t]+[^\s:]+:\S+)+$/.test(timing[3])))) {
      throw new Error(`字幕第 ${i + 1} 块格式无效，请检查时间行和段间空行`)
    }
    const start = milliseconds(timing[1], format, i + 1)
    const end = milliseconds(timing[2], format, i + 1)
    if (end <= start || start < previous) throw new Error(`字幕第 ${i + 1} 块时间无效，请按起点排序且结束须晚于开始`)
    const text = field(cueText(lines.join('\n')), '单段字幕', MAX_QUOTE)
    if (!text) throw new Error(`字幕第 ${i + 1} 块缺少文字`)

    // Overlapping speech is valid. A revised ending, wording or counter must not
    // create a new record. Tie-break simultaneous cues in their original order.
    occurrence = start === previous ? occurrence + 1 : 0
    previous = start
    const key = `subtitle:${part ?? 1}:${start}:${occurrence}`
    const quote = { text, start: start / 1000, end: end / 1000, ...(part && { part }) }
    items.push({ ...base, key, scope: 'subtitle', quotes: [quote] })
  }
  if (!items.length) throw new Error('未找到有效的字幕片段')
  return items
}

export function importItems(source, input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('请提供有效的导入内容')
  const url = cleanUrl(source?.url)
  const { medium } = identify(url)
  const title = field(input.title, '标题', 500) || field(source.title, '标题', 500) || new URL(url).hostname
  const author = field(input.author, '作者', 200)
  const base = { url, medium, title, ...(author && { author }) }
  const raw = input.content ?? ''
  if (typeof raw !== 'string' || Buffer.byteLength(raw) > MAX_BYTES) throw new Error('请提供不超过 1 MiB 的字幕或纯文本')
  const content = raw.replace(/\r\n?/g, '\n').trim()
  const format = input.format ?? inferFormat(content)
  if (!['srt', 'vtt', 'text', 'frame'].includes(format)) throw new Error('请使用 SRT、VTT、纯文本或画面核对记录')
  checkPosition(input)
  if (!content) {
    if (source.kind !== 'link' || format !== 'text') throw new Error('请提供需要导入的字幕、摘录或画面记录')
    return [{ ...base, key: 'link', scope: 'link', quotes: [{}] }]
  }

  const part = input.part ?? videoPart(new URL(url))
  const { page, start, end } = input
  const subtitles = format === 'srt' || format === 'vtt'
  const video = medium === 'video' || source.kind === 'subtitle' || subtitles || format === 'frame' || part != null || start != null
  if (video && (page != null || medium === 'pdf')) throw new Error('视频时间和分 P 不能与 PDF 文件页序混用')
  if (video) base.medium = 'video'
  if (page != null) base.medium = 'pdf'
  if (subtitles) {
    if (start != null) throw new Error('字幕已有时间码，请勿另填起止时间')
    return subtitleItems(content, format, base, part)
  }
  if (format === 'frame' && start == null) throw new Error('画面核对记录须提供实际起始秒数')
  const scope = format === 'frame' ? 'frame' : source.kind === 'subtitle' ? 'transcript' : 'manual'
  const quote = { text: field(content, '手动记录', MAX_QUOTE) }
  if (part != null) quote.part = part
  if (page != null) quote.page = page
  if (start != null) quote.start = start
  if (end != null) quote.end = end
  const key = `${scope}:${page ? `page${page}` : `p${part ?? 1}`}:${start ?? ''}`
  return [{ ...base, key, scope, quotes: [quote] }]
}
