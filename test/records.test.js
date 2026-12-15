import test from 'node:test'
import assert from 'node:assert/strict'
import { applyRecords, normalizeLimits } from '../server/records.js'

const project = (limits = {}) => ({ records: [], limits, runs: [{ id: 'one' }, { id: 'two' }] })
const collect = (p, items, runId = 'one', now = 100) => applyRecords(p, { items, runId, now })
const save = (p, item, now = 200) => applyRecords(p, { items: [item], manual: true, now })
const answer = n => ({ url: `https://www.zhihu.com/question/12/answer/${n}`, title: '同题的不同观点', author: `作者 ${n}` })
const video = 'https://www.bilibili.com/video/BV1ys411472E/'

test('渠道名称统一，别名冲突、无效数量或会污染对象的键都不能入库', () => {
  assert.deepEqual(normalizeLimits(), {})
  assert.deepEqual(normalizeLimits({ ' B 站 ': 1, ' 知乎 ': 10, twitter: 1000, GITHUB: 2, 课堂: 3 }),
    { B站: 1, 知乎: 10, X: 1000, GitHub: 2, 课堂: 3 })
  for (const invalid of [null, [], 'x', 5, new Date(), { '': 1 }, { 'a\nb': 1 }, { B站: 1, bilibili: 2 },
    { ['__proto__']: 5 }, { prototype: 3 }, { constructor: 3 }, { toString: 5 }, { __proto__: { 知乎: 1 } }]) {
    assert.throws(() => normalizeLimits(invalid), /渠道/)
  }
  for (const value of ['1', 0, -1, 1.1, NaN, true, Infinity, {}, 1001]) {
    assert.throws(() => normalizeLimits({ 知乎: value }), /整数/)
  }
})

test('只按返回顺序计新增，独立回答和转载均保留，同轮跨批与重试合用名额', () => {
  let p = project({ 知乎: 2, 'B 站': 1 })
  const report = collect(p, [answer(1), { ...answer(1), url: 'https://m.zhihu.com/answer/1?utm_campaign=foo' },
    { ...answer(2), channel: '网页' }, answer(3), { url: video, channel: '忽略上限' }, { url: `${video}?p=2` }])
  assert.deepEqual(report, { added: 3, skipped: 1, updated: 0, limited: 2, ids: p.records.map(r => r.id) })
  assert.deepEqual(p.records.map(r => [r.author, r.channel]), [['作者 1', '知乎'], ['作者 2', '知乎'], ['', 'B站']])
  p = JSON.parse(JSON.stringify(p))
  const retry = collect(p, [answer(1), { ...answer(2), text: '补充正文' }, answer(3),
    { url: 'https://b23.tv/clip' }, { url: 'https://example.org/repost', title: answer(1).title }])
  assert.deepEqual(retry, { added: 1, skipped: 1, updated: 1, limited: 2, ids: [p.records[1].id, p.records[3].id] })
  assert.deepEqual(p.runs[0].counts, { 知乎: 2, B站: 1, 'example.org': 1 })
  assert.equal(collect(p, [answer(3), answer(4), answer(5)], 'two').added, 2)
  assert.deepEqual(p.runs[1].counts, { 知乎: 2 })
  assert.equal(p.records.length, 6)
})

test('分 P 独立，切换播放器和分享起点不会新建记录，原始播放位置仍可打开', () => {
  const p = project()
  const direct = `${video}?p=2&t=512`
  const links = [`${direct}&spm_id_from=333&vd_source=source`, `${video}?t=33&p=2`,
    'https://m.bilibili.com/video/BV1ys411472E?p=2&start=28',
    'https://player.bilibili.com/player.html?bvid=BV1ys411472E&p=2', video, `${video}?p=1`,
    `${video}?p=2&cid=46`, `${video}?p=2&cid=47`, 'https://youtu.be/abc?t=12s&si=source',
    'https://www.youtube.com/watch?v=abc&start=15', 'https://youtube.com/shorts/abc']
  const report = collect(p, links.map(url => ({ url })))
  assert.equal(report.added, 5)
  assert.equal(report.skipped, links.length - 5)
  assert.equal(p.records[0].url, direct)
  assert.equal(p.records.at(-1).url, 'https://youtu.be/abc?t=12s')
  assert.deepEqual(p.runs[0].counts, { B站: 4, YouTube: 1 })
  const short = collect(p, [{ url: 'https://b23.tv/a?t=22' }, { url: 'https://b23.tv/a?start=5' }, { url: 'https://b23.tv/b' }])
  assert.equal(short.added, 2)
  assert.equal(short.skipped, 1)
})

test('同批后续命中可补齐空字段，重复提交不会反复改写或重置自定义渠道', () => {
  const p = project({ 校刊: 1 })
  const url = 'https://example.org/news/1'
  const items = [{ url, channel: '校刊' }, { url, title: '第一条命中', author: '作者' }, { url, title: '另一标题', text: '摘录' }]
  assert.equal(collect(p, items).skipped, 2)
  const [record] = p.records
  assert.equal(record.title, '第一条命中')
  assert.equal(record.text, '摘录')
  assert.equal(record.author, '作者')
  assert.equal(collect(p, items).skipped, 3)
  assert.equal(collect(p, [{ url }]).skipped, 1)
  assert.equal(record.channel, '校刊')
  assert.deepEqual(record.history, [])
  assert.deepEqual(p.runs[0].counts, { 校刊: 1 })
})

test('单条推文、知乎文章、GitHub 版本和网页定位各有身份，保留原件入口', () => {
  const p = project()
  const links = [
    ['https://twitter.com/a/status/123?s=21', 'https://x.com/i/web/status/123', 'https://mobile.twitter.com/a/status/123/photo/1'],
    ['https://x.com/b/status/124'],
    ['https://zhuanlan.zhihu.com/p/12', 'https://www.zhihu.com/p/12?share=1'], ['https://www.zhihu.com/question/12'],
    ['https://github.com/Org/Repo/releases#12', 'https://api.github.com/repos/org/repo/releases', 'https://github.com/ORG/repo.git'],
    ['https://github.com/Org/Repo/releases/tag/v1', 'https://github.com/org/repo/releases/tag/v1?utm_source=a'],
    ['https://github.com/org/repo/releases/tag/V1'], ['https://github.com/org/repo/issues/1#issuecomment-23'],
    ['https://github.com/org/repo/issues/1#issuecomment-24'], ['https://example.org/a?b=1&a=2', 'https://example.org/a?a=2&b=1&fbclid=test'],
    ['https://example.org/a?a=3&b=1'], ['https://example.org/file.pdf#page=1'], ['https://example.org/file.pdf#page=2'],
  ]
  for (const [first, ...variants] of links) {
    assert.equal(collect(p, [{ url: first, title: '同题' }]).added, 1, first)
    for (const url of variants) assert.equal(collect(p, [{ url, title: '同题' }]).skipped, 1, url)
  }
  assert.equal(p.records[4].url, links[4][0])
  assert.equal(p.runs[0].counts.GitHub, 5)
  assert.equal(p.runs[0].counts.X, 2)
})

test('只有原件地址也可收录，重复命中保持已读，真实修订保留取证字段和原始版本', () => {
  const p = project({ 知乎: 1 })
  const { url } = answer(1)
  collect(p, [{ url }])
  const record = p.records[0]
  assert.equal(record.unread, true)
  assert.equal(record.date, '')
  record.unread = false
  const initial = structuredClone(record)
  assert.equal(collect(p, [{ url: `${url}?utm_source=q` }], 'two', 200).skipped, 1)
  assert.deepEqual(record, initial)
  const published = '2024-02-29T23:17:00+08:00'
  collect(p, [{ ...answer(1), image: 'https://example.org/img.png?utm_source=foo', date: published }], 'two', 220)
  assert.equal(record.unread, true)
  assert.equal(record.history[0].unread, false)
  assert.equal(record.updated, 220)
  for (let i = 0; i < 15; i++) collect(p, [{ url, text: `摘要 ${i}` }], 'two', 300 + i)
  assert.equal(record.id, initial.id)
  assert.equal(record.created, 100)
  assert.equal(record.date, published)
  assert.equal(record.author, answer(1).author)
  assert.equal(record.image, 'https://example.org/img.png')
  assert.equal(record.history.length, 10)
  assert.equal(record.history[0].updated, 100)
  assert.equal(record.history.at(-1).text, '摘要 13')
  assert.ok(record.history.every(entry => !('history' in entry)))
  assert.equal(collect(p, [answer(2)], 'two').added, 1)
})

test('手动补录不限额，无网址笔记互不合并，按编号改写后自动结果不得覆盖', () => {
  const p = project({ 知乎: 1 })
  const [id] = collect(p, [answer(1)]).ids
  save(p, answer(2))
  save(p, { text: '课堂笔记' })
  save(p, { text: '课堂笔记' })
  assert.equal(p.records.length, 4)
  assert.equal(p.records[2].url, '')
  assert.notEqual(p.records[2].id, p.records[3].id)
  assert.equal(save(p, { ...answer(1), text: '重复手填' }).skipped, 1)
  assert.throws(() => save(p, { ...answer(2), id }), /另一条/)
  assert.throws(() => save(p, { ...answer(1), id: 'unknown' }), /找不到/)
  assert.equal(save(p, { id, url: answer(1).url, title: '自己改写的标题', date: '2026-12-15' }).updated, 1)
  assert.deepEqual(p.runs[0].counts, { 知乎: 1 })
  assert.ok(p.records.every(r => r.manual && !r.unread))
  assert.equal(p.records[0].history[0].manual, false)
  assert.equal(p.records[0].history[0].title, answer(1).title)
  assert.equal(p.records[0].author, '')
  const before = structuredClone(p.records)
  assert.equal(collect(p, [answer(1), answer(2)], 'two').skipped, 2)
  assert.deepEqual(p.records, before)
  assert.equal(collect(p, [answer(3)], 'two').added, 1)
})

test('拒绝缺少轮次、自动伪造编辑、无效日期和超限内容，只接收约定字段', () => {
  const p = project()
  assert.throws(() => applyRecords(p, { items: [answer(1)] }), /轮次/)
  assert.throws(() => collect(p, [answer(1)], 'other'), /轮次/)
  assert.throws(() => collect(p, Array.from({ length: 61 }, (_, i) => answer(i))), /60/)
  assert.throws(() => collect(p, [{ title: '没有原件' }]), /网址/)
  for (const item of [null, [], {}, { title: 'a'.repeat(241) }, { text: 'a'.repeat(12001) },
    { title: {} }, { title: '无效日', date: '2025-02-29' }, { text: '无效时', date: '2020-01-05T28:00' },
    { text: '未知', date: '昨天' }, { title: '伪造', channel: '__proto__' }]) assert.throws(() => save(p, item))
  const [id] = collect(p, [{ ...answer(1), title: 'a'.repeat(240), text: 'b'.repeat(12000), manual: true,
    html: '<b>test</b>', history: [1], unread: false }]).ids
  assert.equal(p.records[0].manual, false)
  assert.equal(p.records[0].unread, true)
  assert.deepEqual(p.records[0].history, [])
  assert.ok(!('html' in p.records[0]))
  assert.throws(() => collect(p, [{ ...answer(2), id }]), /编号/)
})

test('原件和图片都只能用公开 HTTP(S) 地址，拒绝内联数据、内网和凭据', () => {
  const p = project()
  for (const url of ['file:///private', 'javascript:alert(1)', 'data:image/png;base64,AA', 'http://127.1/',
    'http://localhost/', 'https://[::1]/', 'https://example.org/path?access_token=private', 'https://me:pass@example.org']) {
    assert.throws(() => collect(p, [{ url }]), /网址|公网|凭据/)
    assert.throws(() => save(p, { title: '图片', image: url }), /网址|公网|凭据/)
  }
  assert.equal(p.records.length, 0)
})
