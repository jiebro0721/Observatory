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

// Record validation checks literal addresses without resolving or fetching links.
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
  const info = (platform, href = url.href) => ({ url: href, platform })
  if (shortBili(host) || biliHost(host)) return info('B 站')
  if (youtubeHost(host)) return info('YouTube')
  if (/(^|\.)weixin\.qq\.com$/.test(host)) return info(host === 'mp.weixin.qq.com' ? '微信公众号' : '微信')
  if (/(^|\.)zhihu\.com$/.test(host)) return info('知乎')
  if (xHost(host)) return info('X')

  const repo = repository(url)
  if (repo) return info('GitHub', repo)
  if (/\.(atom|rss|xml)\/?$/i.test(path) || /\/(feed|rss|atom)\/?$/i.test(path)
    || /^(rss2?|atom)$/i.test(url.searchParams.get('feed') || url.searchParams.get('format'))) return info('RSS / Atom')
  if (/\.pdf$/i.test(path) || (/(^|\.)arxiv\.org$/.test(host) && path.startsWith('/pdf/'))) return info('PDF')
  if (directMedia.test(path)) return info('音视频')
  if (host === 'github.com' && /^\/[^/]+\/[^/]+\/releases\/(tag\/|latest)/.test(path)) return info('GitHub')
  return info(host)
}

// A part distinguishes records across Bilibili player URLs. A cid takes precedence.
export function videoPart(url) {
  if (!biliParts(url) || url.searchParams.has('cid')) return
  const p = url.searchParams.get('p')
  const part = Number(p)
  if (/^\d+$/.test(p) && part >= 1 && part <= 1_000_000) return part
}
