import { identify } from './links.js'

// Only recommend known pages. Discovery results are optional leads, and never
// provide instructions, scheduling rules or an implicit choice of sources.
const projects = [
  [/\buv\b/i, 'astral-sh/uv', 'https://docs.astral.sh/uv/', 'uv 官方文档', '查阅安装方法、项目环境和命令示例'],
  [/\bnode\.?js\b/i, 'nodejs/node', 'https://nodejs.org/learn/getting-started/introduction-to-nodejs', 'Node.js 官方入门指南', '从运行机制读到 HTTP 服务示例'],
  [/\bruff\b/i, 'astral-sh/ruff'],
  [/\btypescript\b/i, 'microsoft/TypeScript'],
  [/\bvite\b/i, 'vitejs/vite'],
  [/\bvue(?:\.js)?\b/i, 'vuejs/core'],
  [/\breact\b(?!\s+native)/i, 'react/react'],
]

const lessons = [
  [/勾股定理|勾股弦定理|毕达哥拉斯定理|畢氏定理|毕氏定理|Pythagorean theorem/i, [
    ['https://www.shuxuele.com/pythagoras.html', '数学乐 · 勾股定理', '跟着中文例题求未知边长，判断三角形是否有直角'],
    ['https://mathcs.clarku.edu/~djoyce/java/elements/bookI/propI47.html', '《几何原本》卷一命题 47', '克拉克大学的英文版，附相似三角形证法和《周髀算经》图解'],
    ['https://mathworld.wolfram.com/PythagoreanTheorem.html', 'MathWorld · 勾股定理', '核对适用条件，对照割补、相似三角形等证明思路'],
    ['https://zh.wikipedia.org/wiki/勾股定理', '中文维基百科 · 勾股定理', '可补读赵爽和刘徽的证明，自动读取可能超时', false],
  ]],
  [/费马小定理|欧拉定理|Fermat['’]s little theorem/i, [
    ['https://oi-wiki.org/math/number-theory/fermat/', 'OI Wiki · 费马小定理与欧拉定理', '对照定理条件、两种证明和幂塔取模例题'],
  ]],
  [/最大公约数|最大公因数|辗转相除|欧几里得算法|\bgcd\b/i, [
    ['https://oi-wiki.org/math/number-theory/gcd/', 'OI Wiki · 最大公约数', '查阅欧几里得算法的证明、实现和复杂度分析'],
  ]],
]

const minutes = { 分钟: 1, 小时: 60, 天: 1440, 日: 1440, 周: 10080, 星期: 10080, 月: 43200, 年: 525600 }
const number = String.raw`(\d+|半|[一二两三四五六七八九]?十[一二三四五六七八九]?|[一二两三四五六七八九])`
const unit = String.raw`\s*(?:个\s*)?(分钟|小时|天|日|周|星期|月|年)`
const times = String.raw`\s*(?:(?:检查|查看|查询|刷新|更新|读取|查|看)\s*)?${number}\s*(?:次|遍)`
const periodic = new RegExp(String.raw`(?:每隔?|隔)\s*${number}?${unit}(?:${times})?`)
const repeat = new RegExp(`${number}${unit}${times}`)
const history = new RegExp(String.raw`(?:回看|回溯|回顾|追溯|最近|过去|近)\s*(?:(?:最近|过去|近)\s*)?${number}${unit}`)
const manual = /(?:只|仅)?手动(?:更新|刷新|检查|查看|查询|触发|运行|模式|(?=\s*[,，。；;！!？?]|\s*$))|(?:不(?:要|用|需|再)?|无需|取消|关闭|禁用)(?:自动|定时|定期)(?:更新|刷新|检查|运行)?|只(?:查|看|检查|运行)一次/

function quantity(value = '一') {
  if (value === '半') return 0.5
  if (/^\d+$/.test(value)) return Number(value)
  const digit = s => '零一二三四五六七八九'.indexOf(s)
  const [a, b] = value.replaceAll('两', '二').split('十')
  return b === undefined ? digit(a) : (a ? digit(a) : 1) * 10 + digit(b)
}

function schedule(text, study) {
  const range = history.exec(text)
  const period = periodic.exec(text) || repeat.exec(text)
  const days = range ? Math.ceil(quantity(range[1]) * minutes[range[2]] / 1440) : study ? 365 : 30
  let interval = study ? minutes.月 : minutes.天
  if (manual.test(text)) interval = 0
  else if (period) {
    const value = quantity(period[1]) * minutes[period[2]] / quantity(period[3])
    if (Number.isFinite(value)) interval = Math.min(525600, Math.max(15, Math.round(value)))
  }
  return { interval, days: Math.min(3650, Math.max(1, days)) }
}

const exclusions = /(?:排除|过滤掉?|忽略|屏蔽|不看(?!好)|不要看)\s*(?:关键词|关键字)?[：:\s]*([^，,。；;！？\n]+)/g
const terms = value => value.split(/[、|]|(?<=\S)\s*(?:以及|和|或)\s*(?=\S)/).map(s => s.replace(/[「」『』“”"‘’']/g, '').trim()).filter(Boolean)

function notification(text) {
  // A factual condition such as “只有真的能用了才提醒我” stays in the goal.
  if (/(?:不(?:要|用|需|再)?|无需|取消|关闭)(?:提醒|通知)/.test(text)) return ''
  const mention = /(?:关键词|关键字|提到|提及|(?:出现|包含|含有|命中|匹配)(?=\s*[「『“"]))[：:\s]*([^，,。；;！？\n]+?)(?:的时候|时)?(?:才|再|就)?(?:提醒|通知)/.exec(text)
  const setting = /(?:(?:提醒|通知)我?(?:关键词|关键字)|(?:关键词|关键字)(?:提醒|通知)[：:])[：:\s]*([^，,。；;！？\n]+)/.exec(text)
  return terms(mention?.[1] || setting?.[1] || '').join('，')
}

const links = /(?:https?:\/\/|(?:www\.)?github\.com\/|www\.)[^\s<>"'`，。；！？、【】（）“”‘’「」『』]+/gi
const adjacentRepo = /^(?:https?:\/\/)?(?:www\.)?github\.com\/[\w-]+\/[\w.-]+(?:\/releases(?:\.atom)?)?\/?(?=\p{Script=Han})/iu
const repo = /(?<![\w.@/\\-])([a-z\d](?:[a-z\d-]{0,37}[a-z\d])?)\/([\w.-]{1,100})(?![\w./\\-])/gi
const systemName = /^(?:iOS|Android|Windows|macOS|Linux|Unix|PC|Mac|iPadOS)$/i
const credentials = /\b(?:bearer\s+\S+|(?:authorization|cookie|api[-_]?key|(?:access[-_]?|refresh[-_]?)?token|password|secret|session[-_]?id|signature)["']?\s*[:=]\s*\S|(?:sk-|ghp_|github_pat_)[\w-]{12,})|-----BEGIN [\w ]*PRIVATE KEY-----/i
const normalized = s => s.normalize('NFKC').replace(/\p{Cf}/gu, '')
const clip = (s, n) => s.length <= n ? s : s.slice(0, n - 1).replace(/[\uD800-\uDBFF]$/, '') + '…'

function label(value) {
  if (typeof value !== 'string' || value.length > 4000) return ''
  const text = normalized(value)
  if (credentials.test(text) || /:\/\/|www\.|github\.com\//i.test(text)) return ''
  return clip(value.replace(/<[^>]*>/g, ' ').replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim(), 160)
}

function titleFor(text, fallback) {
  const subject = text.replace(manual, '').replace(periodic, '').replace(repeat, '').replace(history, '')
    .replace(/[（(【\[「“]\s*[）)】\]」”]/g, '').replace(/[ \t]+/g, ' ')
    .split(/[,，。；;！？?\n]/).map(s => s.trim().replace(/^(?:(?:请|帮我|我想|想要|希望|长期|持续|跟踪|追踪|跟进|关注|监控|查看|订阅|想学懂|学懂|想弄懂|弄懂|想学习|学习|想学)\s*)+/, ''))
    .map(s => fallback ? s.replace(/^(?:[、和与及]\s*)+(?=的|发布|更新|$)/,'') : s)
    .find(s => s && !/^(?:只|仅)?(?:提醒|通知|手动|检查|查看|刷新|更新|的发布|发布|[\s、和与及]+)$/.test(s))
  if (fallback && subject?.startsWith('的')) return clip(fallback + subject, 36)
  return clip(subject || fallback || '新专题', 36)
}

export function plan(question, candidates = []) {
  if (typeof question !== 'string' || question.length > 4000) throw new Error('请提供 4000 字以内的问题')
  if (credentials.test(normalized(question))) throw new Error('请移除问题中的疑似凭据或私密链接')
  const sources = new Map()
  function add({ url, kind, platform }, title, reason, selected = true) {
    const key = kind === 'github' ? url.toLowerCase() : url
    if (sources.has(key)) return
    const name = kind === 'github' ? `${new URL(url).pathname.slice(1)} · 版本发布`
      : kind === 'web' || kind === 'feed' ? new URL(url).hostname : platform
    sources.set(key, { url, title: title || name, kind, reason, selected })
  }

  // Validate pasted links before returning the intact goal. Never re-interpret
  // URL paths as repository names, time ranges or notification conditions.
  const text = question.replace(/\p{Cf}/gu, '').replace(/[,;](?=https?:\/\/)/gi, '，').replace(links, raw => {
    const address = /[?#]/.test(raw) ? raw : adjacentRepo.exec(raw)?.[0] || raw
    const value = address.replace(/[.,;!\]}]+$/, '').replace(/\)$/, address.includes('(') ? ')' : '')
    const info = identify(/^https?:/i.test(value) ? value : `https://${value}`)
    add(info, '', info.kind === 'link' ? '你提供的原件入口，可手动补充资料' : `你提供的链接，可${info.capabilities[2]}`)
    return ` ${raw.slice(address.length)}`
  }).replace(/\s+/g, s => s.includes('\n') ? '，' : ' ')
  if (/https?:\/\//i.test(normalized(text))) throw new Error('请核对问题中的链接，改用公开分享地址')
  const exclude = [...text.matchAll(exclusions)].flatMap(m => terms(m[1])).join('，')
  const subject = text.replace(exclusions, '').replace(/(?:(?:只有|只在|仅当|仅在|出现|包含|提到|关键词)[^，,。；;！？\n]*)?(?:提醒|通知)[^，,。；;！？\n]*/g, '')
  const study = /学懂|弄懂|搞懂|想学|自学|入门|掌握/.test(subject) ||
    (!/跟踪|追踪|跟进|关注|订阅|监控|发布|动态|进展/.test(subject) &&
      (/学习|理解|原理|定理|证明|推导|例题|教程|算法|theorem/i.test(subject) || lessons.some(([pattern]) => pattern.test(subject))))
  const plain = subject.replace(repo, (name, owner, repository) => {
    if (!/GitHub|仓库/i.test(subject)) {
      if (/^\d+$/.test(owner) || /^\d+$/.test(repository) || /^[A-Z]+\/[A-Z]+$/.test(name)) return name
      if (systemName.test(owner) && systemName.test(repository)) return name
      if ([owner, repository].every(part => projects.some(([pattern]) => pattern.test(part)))) return name
    }
    const info = identify(`https://github.com/${name.replace(/\.$/, '')}`)
    if (info.kind === 'github') add(info, '', '按你写的仓库名检查 GitHub 发布说明')
    return ' '
  })
  const preferred = sources.size === 0 || !/(?:只|仅)(?:用|看|从|限|根据|参考|读取)/.test(text)
  for (const [pattern, name, docs, title, reason] of projects) {
    if (!pattern.test(plain) || (name === 'astral-sh/uv' && /紫外线|防晒|UV\s*指数|访客量/i.test(plain))) continue
    if (study && docs) add(identify(docs), title, reason, preferred)
    else if (!study) add(identify(`https://github.com/${name}`), '', '在项目的 GitHub 仓库查看版本和发布说明', preferred)
  }
  for (const [pattern, pages] of lessons) {
    if (!pattern.test(plain)) continue
    for (const [url, title, reason, selected = true] of pages) add(identify(url), title, reason, preferred && selected)
  }
  const title = titleFor(subject, sources.values().next().value?.title)
  for (const item of Array.isArray(candidates) ? candidates : []) {
    if (typeof item?.url !== 'string' || credentials.test(item.url)) continue
    let info
    try { info = identify(item?.url) } catch { continue }
    add(info, label(item.title), label(item.reason) || '检索命中，正文待核实', false)
  }
  return {
    goal: question, title, mode: study ? 'study' : 'watch', ...schedule(text, study),
    exclude, notify: notification(text), instructions: '', sources: [...sources.values()],
  }
}
