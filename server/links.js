import { BlockList, isIP } from 'node:net'

const MAX_URL = 8192
const special = new BlockList()
for (const cidr of [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16',
  '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24', '192.88.99.0/24', '192.168.0.0/16',
  '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/4', '240.0.0.0/4',
  '168.63.129.16/32', // Azure platform virtual IP
  '2001::/23', '2001:db8::/32', '2002::/16', '3fff::/20',
]) {
  const [ip, bits] = cidr.split('/')
  special.addSubnet(ip, Number(bits), isIP(ip) === 6 ? 'ipv6' : 'ipv4')
}
const unicast = new BlockList()
unicast.addSubnet('2000::', 3, 'ipv6')

// The transport must also check the actual DNS answers at connection time.
export function isPublicAddress(address) {
  if (isIP(address) === 4) return !special.check(address)
  return isIP(address) === 6 && unicast.check(address, 'ipv6') && !special.check(address, 'ipv6')
}

const biliHost = host => /(^|\.)bilibili\.com$/.test(host)
const shortBili = host => /(^|\.)(b23\.tv|bili2233\.cn)$/.test(host)
const youtubeHost = host => /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(host)
const xHost = host => /(^|\.)(x\.com|twitter\.com)$/.test(host)

function tracking(host, name) {
  if (/^(utm_.*|fbclid|gclid|dclid|msclkid|gbraid|wbraid|igshid|mc_cid|mc_eid|_ga|_gl|spm|spm_id_from|ref_src|ref_url)$/.test(name)) return true
  if (biliHost(host) || shortBili(host)) return /^(vd_source|bsource|from|from_source|share_.*|shareid|timestamp|unique_k|bbid|buvid|broadcast_type|is_story_h5|mid|plat_id)$/.test(name)
  if (youtubeHost(host)) return /^(si|feature|ab_channel|pp)$/.test(name)
  if (host === 'mp.weixin.qq.com') return /^(from|scene|ascene|subscene|clicktime|enterid|isappinstalled|sharer_share.*|share.*|sessionid_from|mpshare|srcid|version|platform|devicetype)$/.test(name)
  return xHost(host) && /^(s|t)$/.test(name)
}

// Inspect fragment parameters and nested/encoded query strings too. Never put
// the incoming URL, or an exception that may echo it, in a user-facing error.
function hasPrivateParams(value) {
  for (let i = 0; i < 3; i++) {
    if (/https?:\/\/[^/?&#]*@/i.test(value)) return true
    for (const field of value.split(/[?&#;]/)) {
      const eq = field.indexOf('=')
      if (eq < 1) continue
      const key = field.slice(0, eq).normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '')
      if (/(token|secret|password|passwd|sessionid|sessionkey|sessid|cookie|signature|credential|apikey|accesskey|privatekey|authkey|authorization|ticket|csrf|jwt)$/.test(key)
        || /^(key|skey|auth|authcode|authorizationcode|code|session|sid|pwd|pass|bearer|sig|sessdata|bilijct|dedeuserid|dedeuseridckmd5|uin|exportkey|oauth|appkey|accesskeyid)$/.test(key)) return true
    }
    if (!value.includes('%')) break
    value = value.replace(/%([\da-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
  }
  return false
}

export function cleanUrl(value) {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (raw.length > MAX_URL) throw new Error('原件网址过长，请使用较短的公开分享链接')
  if (!/^https?:\/\/[^/?#]/i.test(raw) || /[\x00-\x1f\x7f\\]/.test(raw) || !URL.canParse(raw)) {
    throw new Error('请提供有效的 HTTP 或 HTTPS 原件网址')
  }
  const url = new URL(raw)
  if (url.username || url.password || /^https?:\/\/[^/?#]*@/i.test(raw)
    || hasPrivateParams(url.search + url.hash) || /;jsessionid=/i.test(url.pathname)) {
    throw new Error('链接包含私密凭据或会话信息，请改用公开分享地址')
  }
  const host = url.hostname.replace(/\.$/, '')
  const address = host.replace(/^\[|\]$/g, '')
  if (isIP(address) ? !isPublicAddress(address)
    : !host.includes('.') || host.split('.').some(label => !/^[a-z0-9_-]{1,63}$/.test(label))
      || /(^|\.)(localhost|local|lan|internal|home\.arpa)$/.test(host)) {
    throw new Error('请使用公网网址，不能分享本机或内网地址')
  }
  url.hostname = host
  // Preserve the original encoding of non-tracking values, e.g. WeChat __biz.
  url.search = url.search.slice(1).split('&').filter(field => {
    const [name] = new URLSearchParams(field).keys()
    return name && !tracking(host, name.toLowerCase())
  }).join('&')
  if (!url.hash) url.hash = ''
  if (url.href.length > MAX_URL) throw new Error('原件网址过长，请使用较短的公开分享链接')
  return url.href
}

const directMedia = /\.(mp4|webm|ogv|m4v|mp3|ogg|oga|wav|m4a|flac)$/i
const biliVideo = url => /^(www\.|m\.)?bilibili\.com$/.test(url.hostname) && /^\/video\/(BV[\da-z]+|av\d+)\/?$/i.test(url.pathname)
const biliPlayer = url => url.hostname === 'player.bilibili.com' && url.pathname === '/player.html'
const biliParts = url => biliVideo(url) || (biliPlayer(url) && !url.searchParams.has('episodeId')
  && !!(url.searchParams.get('bvid') || url.searchParams.get('aid')))
const ytEmbed = url => /^\/embed\/[\w-]+\/?$/.test(url.pathname)
function ytVideo(url) {
  if (url.hostname === 'youtu.be') return /^\/[\w-]+\/?$/.test(url.pathname)
  return (url.pathname === '/watch' && !!url.searchParams.get('v')) || ytEmbed(url) || /^\/(shorts|live)\/[\w-]+\/?$/.test(url.pathname)
}

function repository(url) {
  if (url.port || url.search || url.hash) return
  const path = /^(www\.)?github\.com$/.test(url.hostname)
    ? /^\/([\da-z-]{1,39})\/([\w.-]{1,100})(?:\/releases)?\/?$/i
    : url.hostname === 'api.github.com' && /^\/repos\/([\da-z-]{1,39})\/([\w.-]{1,100})\/releases\/?$/i
  const match = path && path.exec(url.pathname)
  if (!match || /^(orgs|users|topics|settings|marketplace|collections|sponsors|features|notifications|search|explore)$/i.test(match[1])) return
  const name = match[2].replace(/\.git$/i, '')
  if (name && name !== '.' && name !== '..') return `https://github.com/${match[1]}/${name}`
}

export function identify(value) {
  const url = new URL(cleanUrl(value))
  const { hostname: host, pathname: path } = url
  // Search results can append a numeric result marker to the same GitHub
  // list. Preserve real file line anchors, release tags and article fragments.
  if (/^(?:www\.|api\.)?github\.com$/.test(host) && /^#\d+$/.test(url.hash)
    && /\/(?:releases(?:\.atom)?\/?|blob\/[\da-f]{40}\/.+\.md)$/i.test(path)) url.hash = ''
  const info = (kind, platform, medium, ...capabilities) => ({
    kind, url: url.href, platform, medium, capabilities: ['打开原件', '复制链接', ...capabilities],
  })
  if (shortBili(host)) return info('link', 'B 站', 'video', '导入字幕', '手动定位')
  if (biliHost(host)) {
    if (biliParts(url)) return info('link', 'B 站', 'video', '导入字幕', '分 P 定位', '时间定位')
    if (biliPlayer(url) || /^\/bangumi\/play\//.test(path)) return info('link', 'B 站', 'video', '导入字幕', '手动定位')
    return info('link', 'B 站', host === 't.bilibili.com' ? 'post' : 'web', '手动摘录')
  }
  if (youtubeHost(host)) return ytVideo(url) ? info('link', 'YouTube', 'video', '导入字幕', '时间定位') : info('link', 'YouTube', 'web', '手动摘录')
  if (/(^|\.)weixin\.qq\.com$/.test(host)) return info('link', host === 'mp.weixin.qq.com' ? '微信公众号' : '微信', 'web', '手动摘录')
  if (/(^|\.)zhihu\.com$/.test(host)) return info('link', '知乎', /\/(answer|pin)\//.test(path) ? 'post' : 'web', '手动摘录')
  if (xHost(host)) return info('link', 'X', 'post', '手动摘录')

  const repo = repository(url)
  if (repo) return { ...info('github', 'GitHub', 'release', '检查版本发布', '读取发布说明'), url: repo }
  if (/\.(atom|rss|xml)\/?$/i.test(path) || /\/(feed|rss|atom)\/?$/i.test(path)
    || /^(rss2?|atom)$/i.test(url.searchParams.get('feed') || url.searchParams.get('format'))) {
    return info('feed', 'RSS / Atom', 'web', '检查更新', '读取订阅条目')
  }
  if (/\.pdf$/i.test(path) || (/(^|\.)arxiv\.org$/.test(host) && path.startsWith('/pdf/'))) return info('link', 'PDF', 'pdf', '文件页序定位', '手动摘录')
  if (directMedia.test(path)) return info('link', '音视频', 'video', '导入字幕', '媒体时间段')
  if (host === 'github.com' && /^\/[^/]+\/[^/]+\/releases\/(tag\/|latest)/.test(path)) return info('web', 'GitHub', 'release', '检查更新', '读取网页')
  return info('web', host, 'web', '检查更新', '读取网页', '引文定位')
}

const positiveInt = value => Number.isSafeInteger(value) && value > 0
const seconds = value => Number.isFinite(value) && value >= 0 && value < 3_600_000
const string = value => typeof value === 'string' ? value.trim() : ''

// A query's time can belong to a completely different passage. Only an explicit
// quote.start is evidence of a segment. A Bilibili part can identify the work.
export function videoPart(url) {
  if (!biliParts(url) || url.searchParams.has('cid')) return
  const p = url.searchParams.get('p')
  if (/^\d+$/.test(p) && positiveInt(Number(p)) && Number(p) <= 1_000_000) return Number(p)
}

function clock(start) {
  const two = n => String(Math.floor(n)).padStart(2, '0')
  const hours = start >= 3600 ? `${two(start / 3600)}:` : ''
  return `${hours}${two((start / 60) % 60)}:${two(start % 60)}`
}

function videoLocation(url, quote, scope) {
  const params = url.searchParams
  const embed = biliPlayer(url)
  const bili = biliParts(url)
  const youtube = youtubeHost(url.hostname) && ytVideo(url)
  const file = !bili && !youtube && directMedia.test(url.pathname)
  const part = positiveInt(quote.part) ? quote.part : videoPart(url)
  const { start, end, approx } = quote
  const timed = seconds(start) && (end == null || (seconds(end) && end > start))
  const partLabel = part ? `P${part} ` : ''
  const position = `${partLabel}${timed ? `${approx ? '约 ' : ''}${clock(start)}` : ''}`.trim()

  if (bili && positiveInt(quote.part)) {
    // The external player's cid takes precedence over p.
    params.delete('cid')
    params.set('p', String(part))
  }
  if (biliHost(url.hostname) || shortBili(url.hostname) || youtube) {
    for (const key of ['t', 'start', 'end', 'time_continue', 'start_progress']) params.delete(key)
  }
  if (/^#t=/.test(url.hash)) url.hash = ''
  if (!timed) {
    const hint = scope === 'transcript' ? '只有文字稿，没有片段时间。请在视频中手动查找。' : '没有可核对的片段时间，请打开视频查找。'
    return { href: url.href, label: bili && part ? `▶ P${part}` : '打开视频', exact: false, hint }
  }
  if ((!bili && !youtube && !file) || (!bili && part)) {
    return { href: url.href, label: '打开视频 · 手动定位', exact: false, hint: `无法确认播放器支持跳转，请手动定位到 ${position}。` }
  }
  const whole = Math.floor(start)
  if (bili) params.set('t', String(whole))
  else if (youtube) {
    if (/^\/(shorts|live)\//.test(url.pathname)) {
      params.set('v', url.pathname.split('/')[2])
      url.pathname = '/watch'
    }
    if (ytEmbed(url)) params.set('start', String(whole))
    else params.set('t', `${whole}s`)
  } else url.hash = `t=${start}${end == null ? '' : `,${end}`}`

  const tested = (file && /\.mp4$/i.test(url.pathname)) || (bili && (url.hostname === 'www.bilibili.com' || embed))
    || (youtube && url.hostname === 'www.youtube.com' && url.pathname === '/watch')
  const exact = tested && !approx && (file || whole === start)
  const note = !tested ? '此播放入口尚未验证。' : !file && whole !== start ? '播放器按整秒起播。' : ''
  return {
    href: url.href, label: `▶ ${position}`, exact,
    hint: `${note}若未跳转，请手动定位到 ${position}。`,
  }
}

// A literal dash inside text must not be confused with the prefix-/ -suffix
// delimiters. Never truncate a quote to fit: a substring may no longer be unique.
function textFragment(quote) {
  const encode = value => encodeURIComponent(value).replaceAll('-', '%2D')
  const prefix = string(quote.prefix)
  const suffix = string(quote.suffix)
  return `:~:text=${prefix ? `${encode(prefix)}-,` : ''}${encode(string(quote.text))}${suffix ? `,-${encode(suffix)}` : ''}`
}

function webLocation(url, quote, scope, label) {
  const section = string(quote.section)
  const text = string(quote.text)
  const anchor = string(quote.anchor)
  const search = `${section ? `在「${section}」中` : '在原文中'}${text ? '复制引文检索' : '查找对应段落'}。`
  const verified = scope === 'excerpt' && !quote.approx && quote.unique === true
  const base = url.href
  try {
    if (anchor) {
      url.hash = encodeURIComponent(anchor)
      return { href: cleanUrl(url.href), label, exact: verified, hint: `若锚点失效，请${search}` }
    }
    if (verified && text && !url.hash && text.length <= 1000 && ![text, string(quote.prefix), string(quote.suffix)].some(hasPrivateParams)) {
      url.hash = textFragment(quote)
      return { href: cleanUrl(url.href), label, exact: true, hint: `若浏览器未高亮，请${search}` }
    }
  } catch {
    // Ill-formed, overlong or sensitive selectors must never hide the original.
    return { href: base, label, exact: false, hint: `定位内容不适合放进链接，请${search}` }
  }
  const reason = quote.unique === false && scope === 'excerpt' ? '引文未能唯一匹配。' : '未验证段落位置。'
  return { href: base, label, exact: false, hint: `${reason}请${search}` }
}

// exact describes the locator we can generate from this evidence. It cannot
// attest to today's page contents or the user's individual browser/app behavior.
export function locate(item, quote = {}) {
  const url = new URL(cleanUrl(item.url))
  const { medium, scope } = item
  const label = { post: '看原帖', release: '看发布说明', video: '打开视频', pdf: '打开 PDF' }[medium] || '读原文'
  // A shared link may carry an old highlight or multiple directives. They do
  // not establish a match to this quotation, including when matches overlap.
  if (url.hash.includes(':~:')) url.hash = url.hash.split(':~:')[0]
  const clue = { link: '只有原件链接', title: '只取得标题', summary: '只取得摘要' }[scope]
  if (clue) return { href: url.href, label, exact: false, hint: `${clue}，请打开原件核对。` }
  if (medium === 'video') return videoLocation(url, quote, scope)
  if (medium === 'pdf') {
    if (!positiveInt(quote.page)) return { href: url.href, label, exact: false, hint: '没有可靠的文件页序，请在 PDF 中检索。' }
    const page = `第 ${quote.page} 页`
    url.hash = `page=${quote.page}`
    return {
      href: url.href, label: `PDF ${quote.approx ? '约' : ''}${page}`, exact: !quote.approx,
      hint: `若阅读器未跳转，请按文件页序查找${page}。`,
    }
  }
  return webLocation(url, quote, scope, label)
}
