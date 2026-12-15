import test from 'node:test'
import assert from 'node:assert/strict'
import { plan } from '../server/planner.js'
import { identify } from '../server/links.js'

const selected = topic => topic.sources.filter(s => s.selected).map(s => s.url)
const uv = 'https://github.com/astral-sh/uv'

test('跟踪发布保留原问题，预选规范化的 GitHub 仓库', () => {
  const goal = '跟踪 astral-sh/uv 的发布，每天一次'
  const { sources, ...fields } = plan(goal)
  assert.deepEqual(fields, {
    goal, title: 'astral-sh/uv 的发布', mode: 'watch', interval: 1440, days: 30,
    exclude: '', notify: '', instructions: '',
  })
  assert.equal(sources.length, 1)
  assert.equal(sources[0].url, uv)
  assert.equal(sources[0].kind, 'github')
  assert.equal(sources[0].selected, true)
  assert.match(sources[0].reason, /发布/)
  const same=plan(`跟踪 https://api.github.com/repos/astral-sh/uv/releases#225 和 ${uv}/releases#1 的发布，每天一次`)
  assert.deepEqual(selected(same),[uv])
  assert.equal(same.title,'astral-sh/uv · 版本发布')
})

test('学习勾股定理时预选中文例题、原著命题和多种证明', () => {
  const topic = plan('想学懂勾股定理的证明和例题')
  assert.equal(topic.mode, 'study')
  assert.equal(topic.title, '勾股定理的证明和例题')
  assert.equal(topic.interval, 43200)
  assert.equal(topic.days, 365)
  assert.deepEqual(selected(topic), [
    'https://www.shuxuele.com/pythagoras.html',
    'https://mathcs.clarku.edu/~djoyce/java/elements/bookI/propI47.html',
    'https://mathworld.wolfram.com/PythagoreanTheorem.html',
  ])
  assert.ok(topic.sources.every(s => s.kind === 'web' && s.reason && s.title))
  assert.ok(topic.sources.some(s => !s.selected && decodeURI(s.url) === 'https://zh.wikipedia.org/wiki/勾股定理'))
  topic.sources[0].selected = false
  assert.equal(selected(plan('毕达哥拉斯定理')).length, 3)
})

test('数论专题使用对应章节，不混淆费马大定理', () => {
  const base = 'https://oi-wiki.org/math/number-theory/'
  assert.deepEqual(selected(plan('费马小定理和欧拉定理')), [`${base}fermat/`])
  assert.deepEqual(selected(plan('想学习辗转相除法求最大公约数')), [`${base}gcd/`])
  assert.deepEqual(plan('学习费马大定理').sources, [])
})

test('项目别名可区分发布和学习，也可显式指定任意仓库', () => {
  assert.deepEqual(selected(plan('关注 uv 和 Node.js 的版本发布')), [uv, 'https://github.com/nodejs/node'])
  assert.deepEqual(selected(plan('想学习 uv 的安装')), ['https://docs.astral.sh/uv/'])
  assert.deepEqual(selected(plan('学习 NodeJS 入门')), ['https://nodejs.org/learn/getting-started/introduction-to-nodejs'])
  assert.deepEqual(selected(plan('跟进 acme-labs/uv 和 org/lib_v1.0')), ['https://github.com/acme-labs/uv', 'https://github.com/org/lib_v1.0'])
  assert.deepEqual(selected(plan('关注 GitHub 仓库 XYZ/ABC')), ['https://github.com/XYZ/ABC'])
  assert.deepEqual(selected(plan('关注 React/Vue 的动态')), ['https://github.com/vuejs/core', 'https://github.com/react/react'])
  assert.deepEqual(selected(plan(`跟踪${uv}的发布，另看 github.com/ASTRAL-SH/uv/releases`)), [uv])
  assert.deepEqual(selected(plan('学习勾股定理，只看 https://example.org/math')), ['https://example.org/math'])
})

test('只从网址外提取要求，不把网页路径拆成仓库名', () => {
  const question = '  关注（https://example.org/topic/uv?utm_source=x）、https://example.org/rss.xml,https://x.com/author/status/3。每周一次  '
  const topic = plan(question)
  assert.equal(topic.goal, question)
  assert.equal(topic.interval, 10080)
  assert.equal(topic.title, 'example.org')
  assert.deepEqual(selected(topic), ['https://example.org/topic/uv', 'https://example.org/rss.xml', 'https://x.com/author/status/3'])
  assert.deepEqual(topic.sources.map(s => s.kind), ['web', 'feed', 'link'])
})

test('区分检查频率和历史范围，接受中文数字，限制有效范围', () => {
  for (const [text, interval, days] of [
    ['每小时一次，过去三天', 60, 3], ['每隔 6 小时检查一次，回看最近两周', 360, 14],
    ['每十二小时，最近一个月', 720, 30], ['每天检查两次，近90天', 720, 90],
    ['每日，回看 0 天', 1440, 1], ['每周，追溯两年', 10080, 730], ['每月，过去三十天', 43200, 30],
    ['仅手动刷新，回看5000天', 0, 3650], ['关闭自动检查，过去半个月', 0, 15],
    ['每5分钟，近3个月', 15, 90], ['每两年一次，最近一星期', 525600, 7],
  ]) {
    const topic = plan(`跟踪版本，${text}`)
    assert.deepEqual([topic.interval, topic.days], [interval, days], text)
  }
  assert.equal(plan('关注最近天气的变化').days, 30)
})

test('排除词和字面关键词提醒独立，不把事实条件当作触发词', () => {
  const topic = plan('关注 uv 仅当出现关键词「Windows」时才提醒我，排除 beta、RC，忽略预览版')
  assert.equal(topic.exclude, 'beta，RC，预览版')
  assert.equal(topic.notify, 'Windows')
  assert.equal(plan('忽略 RC 和 beta 版').exclude, 'RC，beta 版')
  assert.deepEqual(selected(topic), [uv])
  assert.equal(plan('仅在提到“离线安装”或“离线运行”时通知我').notify, '离线安装，离线运行')
  assert.equal(plan('关注新消息，提醒关键词：线下活动').notify, '线下活动')
  assert.equal(plan('关键词提醒：稳定版').notify, '稳定版')
  assert.equal(plan('帮我关注什么时候能在 Windows 离线运行。只有真的能用了才提醒我。').notify, '')
  assert.equal(plan('只有出现新版本才提醒我').notify, '')
  assert.equal(plan('仅当包含关键词稳定版时才提醒，但现在关闭提醒').notify, '')
})

test('任意主题不猜地址，搜索仅提供未选的可编辑候选', () => {
  for (const question of ['木星卫星观测记录', 'UV 指数与防晒', '学习 TCP/IP 和 HTTP/2', '比较 A/B，2026/12 的结果', '了解 uvicorn', '比较 iOS/Android']) {
    assert.deepEqual(plan(question).sources, [], question)
  }
  const question = '想弄懂量子纠缠的原理'
  const topic = plan(question, [
    { url: 'https://example.org/a?utm_medium=1', title: '讲义', reason: '检索摘要（待核实）', selected: true, kind: 'github' },
    { url: 'https://example.org/a', title: '重复项' }, { url: 'https://example.org/feed' },
    { url: 'javascript:alert(1)' }, { url: 'http://localhost/demo' }, null,
  ])
  assert.deepEqual(selected(topic), [])
  assert.equal(topic.sources.length, 2)
  assert.deepEqual(topic.sources[0], { url: 'https://example.org/a', title: '讲义', reason: '检索摘要（待核实）', kind: 'web', selected: false })
  assert.equal(topic.sources[1].kind, 'feed')
  assert.ok(topic.sources[1].title && topic.sources[1].reason)
  assert.deepEqual(selected(plan(`跟踪 ${uv}`, [{ url: `${uv}/releases`, title: '重复项' }])), [uv])
})

test('含凭据的问题不回显，候选链接、标题和理由在返回前筛查', () => {
  for (const text of ['https://user:PRIVATE@example.org/', 'https:\u200B//user:PRIVATE@example.org/', 'https://example.org/?%74oken=PRIVATE', 'https://example.org/#sig=PRIVATE', `${uv}的链接?sig=PRIVATE`, 'api_key=PRIVATE']) {
    assert.throws(() => plan(`跟踪 ${text}`), error => /凭据/.test(error.message) && !error.message.includes('PRIVATE'))
  }
  const topic = plan('搜集课程材料', [
    { url: 'https://example.org/?token=PRIVATE' },
    { url: 'https://example.org/a', title: 'https://name:PRIVATE@example.org', reason: 'cookie=PRIVATE' },
  ])
  assert.doesNotMatch(JSON.stringify(topic), /PRIVATE/)
  assert.equal(topic.sources.length, 1)
  assert.equal(topic.sources[0].title, identify(topic.sources[0].url).platform)
})
