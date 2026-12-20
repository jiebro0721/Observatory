// Keep the editor's effective address and Host record normalization in sync.
// This does not validate an address: the Host checks the original input first.
export const biliHost = host => /(^|\.)bilibili\.com$/.test(host)
export const shortBili = host => /(^|\.)(b23\.tv|bili2233\.cn)$/.test(host)
export const youtubeHost = host => /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(host)
export const xHost = host => /(^|\.)(x\.com|twitter\.com)$/.test(host)

function tracking(host, name) {
  if (/^(utm_.*|fbclid|gclid|dclid|msclkid|gbraid|wbraid|igshid|mc_cid|mc_eid|_ga|_gl|spm|spm_id_from|ref_src|ref_url)$/.test(name)) return true
  if (biliHost(host) || shortBili(host)) return /^(vd_source|bsource|from|from_source|share_.*|shareid|timestamp|unique_k|bbid|buvid|broadcast_type|is_story_h5|mid|plat_id)$/.test(name)
  if (youtubeHost(host)) return /^(si|feature|ab_channel|pp)$/.test(name)
  if (host === 'mp.weixin.qq.com') return /^(from|scene|ascene|subscene|clicktime|enterid|isappinstalled|sharer_share.*|share.*|sessionid_from|mpshare|srcid|version|platform|devicetype)$/.test(name)
  return xHost(host) && /^(s|t)$/.test(name)
}

export function stripTracking(url) {
  url.hostname = url.hostname.replace(/\.$/, '')
  // Preserve the original encoding of non-tracking values, e.g. WeChat __biz.
  url.search = url.search.slice(1).split('&').filter(field => {
    const [name] = new URLSearchParams(field).keys()
    return name && !tracking(url.hostname, name.toLowerCase())
  }).join('&')
  if (!url.hash) url.hash = ''
  return url
}
