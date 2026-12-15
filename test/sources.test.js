import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import { gzipSync } from 'node:zlib'
import dns from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import { collect } from '../server/sources.js'
import { createHash } from 'node:crypto'
import { identify, locate } from '../server/links.js'

const now = Date.UTC(2026, 8, 12)
const options = { now }
const web = { kind: 'web', url: 'https://example.org/lesson' }
const feed = { kind: 'feed', url: 'https://example.org/feed', days: 7 }
const github = { kind: 'github', url: 'https://github.com/demo/repo/releases', days: 7 }
const text = '<article><h1>新标题</h1><p>官方网站于本周更新了软件发布说明。</p></article>'
const modified = 'Thu, 10 Sep 2026 00:00:00 GMT'
const atom = (content, others = '') => `<feed xmlns="http://www.w3.org/2005/Atom"><title>动态</title>${others}${content}</feed>`
const entry = (id, day, title = id) => `<entry><id>${id}</id><title>${title}</title>
  <updated>2026-09-${day}T00:00:00Z</updated><link href="/${id}"/></entry>`
const next = '<link rel="next" href="?page=2"/>'
const release = (tag, day) => ({
  tag_name: tag, html_url: `https://github.com/demo/repo/releases/tag/${tag}`,
  published_at: `2026-09-${day}T12:00:00Z`, body: '## Features\n- Native Windows support', author: { login: 'maintainer' },
})

// Exercise the real socket lookup callback and transport policy without
// opening a listener, resolving names or making requests on the test machine.
function transport(t, ...responses) {
  const calls = []
  t.mock.method(dns, 'lookup', (_, options, done) => {
    const addresses = calls.at(-1).answers || ['93.184.216.34']
    done(null, addresses.map(address => ({ address, family: address.includes(':') ? 6 : 4 })))
  })
  function get(url, options, reply) {
    const fixture = responses.shift() || { error: new Error('unexpected request') }
    const req = new EventEmitter()
    calls.push({ url: url.href, headers: { ...options.headers }, agent: options.agent, answers: fixture.answers })
    queueMicrotask(() => options.lookup(url.hostname, { all: true }, error => {
      if (error || fixture.error) return req.emit('error', error || fixture.error)
      const body = fixture.body || ''
      reply(Object.assign(Readable.from([Buffer.from(body)]), {
        statusCode: fixture.status ?? 200, headers: fixture.headers ?? {}, complete: fixture.complete ?? true,
      }))
    }))
    return req
  }
  t.mock.method(http, 'get', get)
  t.mock.method(https, 'get', get)
  return calls
}

test('按提交读取 GitHub 文档并核对文件内容，点击引文回到对应版本行号', async t=>{
  const commit='a'.repeat(40), path='docs/CHANGELOG.md'
  const url=`https://github.com/demo/repo/blob/${commit}/${path}`
  const file=Buffer.from('# Changelog\r\n\r\n## 1.0.0\r\n- 新增本地字幕导入与检索。\r\n')
  const sha=createHash('sha1').update(`blob ${file.length}\0`).update(file).digest('hex')
  const data={type:'file',path,size:file.length,sha,encoding:'base64',content:file.toString('base64')}
  const calls=transport(t,{body:JSON.stringify(data)},{body:JSON.stringify({...data,sha:'0'.repeat(40)})})
  const source=identify(url+'#1')
  const {items:[item]}=await collect(source,options)
  assert.equal(calls[0].url,`https://api.github.com/repos/demo/repo/contents/${path}?ref=${commit}`)
  assert.equal(calls[0].headers.Authorization,undefined)
  assert.equal(item.quotes[0].section,'Changelog · 1.0.0 · L4')
  assert.equal(locate(item,item.quotes[0]).href,url+'?plain=1#L4')
  await assert.rejects(collect(source,options),/解析/)
})

test('网页保留正文、署名、章节、上下文，重复引文和重复锚点不定位', async t => {
  const body = `<!doctype html><html><head><title>专题 - 站点</title>
    <meta name="author" content="谢老师"><meta property="article:published_time" content="2026-09-08T08:00:00+08:00">
    <link rel="canonical" href="https://original.example.com/math?utm_source=news"></head><body>
    <nav>重复出现的 原文片段</nav><article><h1>勾股定理</h1>
    <h2 id="proof">证明</h2><p>重复出现的 <strong>原文</strong>片段</p>
    <p>利用相似三角形的比例关系可得结论。</p><p id="repeat">这个例子说明逆命题也成立。</p>
    <p id="repeat">直角边的平方和等于斜边的平方。</p>
    <h2 id="example">例题</h2><p>3<sup>2</sup> + 4<sup>2</sup> = 5<sup>2</sup></p>
    <p hidden>隐藏广告不要保留。</p><script>doSomething()</script>
    <aside>相关推荐不属于文章内容。</aside></article><footer>页脚链接不属于本文内容。</footer></body></html>`
  transport(t, { body })
  const res = await collect(web, options)
  assert.equal(res.complete, true)
  const [item] = res.items
  assert.deepEqual([item.key, item.title, item.author, item.published], ['page', '勾股定理', '谢老师', Date.UTC(2026, 8, 8)])
  assert.equal(item.origin, 'https://original.example.com/math')
  const [a, b, c, , math] = item.quotes
  assert.equal(a.unique, false)
  assert.deepEqual([b.anchor, b.section, b.unique, b.prefix, b.suffix], ['proof', '证明', true, a.text, c.text])
  assert.notEqual(c.anchor, 'repeat')
  assert.equal(math.unique, false)
  assert.equal(math.anchor, 'example')
  assert.doesNotMatch(JSON.stringify(item), /广告|相关推荐|页脚|doSomething/)
})

test('改版后重新检查相同页和大小写重叠的文字，长章节只摘录有限片段', async t => {
  const first = '<main><p>ABCddfgh ABCddfgh</p></main>'
  const second = '<main><p>ABCddfgh ABCddfgh</p><p>abcddfgh abcddfgh abcddfgh</p></main>'
  const book = Array.from({ length: 80 }, (_, i) => `<h2>第${i}章</h2><p>第${i}段${'正文'.repeat(280)}</p>`).join('')
  transport(t, { body: first }, { body: second }, { body: `<article>${book}<p>最后的关键反例能说明前提的重要性。</p></article>` })
  const [a] = (await collect(web)).items
  const [b] = (await collect(web)).items
  assert.equal(a.key, b.key)
  assert.equal(a.quotes[0].unique, true)
  assert.equal(b.quotes[0].unique, false)
  const [{ quotes }] = (await collect({ ...web, keywords: '关键反例' })).items
  assert.ok(quotes.some(q => q.text.includes('关键反例')))
  assert.ok(quotes.length <= 12 && quotes.every(q => q.text.length <= 500))
  assert.ok(quotes.reduce((n, q) => n + q.text.length, 0) <= 3600)
})

test('正文指纹覆盖未选中的段落，忽略导航变化，并复核旧摘录是否还在', async t => {
  const passage = '这段文字仍在正文里，但不一定被选中。'
  const other = '第二段文字即将被更正。'
  const long = '测量记录'.repeat(200) + '目标关键词隐藏在长段落的后半段。'
  const body = `<nav>今天的导航</nav><article><p>${passage}</p><p>${other}</p><p>${long}</p></article>`
  transport(t, { body }, { body: body.replace('今天', '明天') },
    { body: body.replace(other, '第二段已经更正，现在以新数据为准。') },
    { body: body.replace('测量记录'.repeat(32), '测量记录'.repeat(31) + '最新记录') })
  const source = { ...web, keywords: '目标关键词', previousQuotes: [passage, other, '今天的导航'] }
  const [first, nav, changed, hidden] = await Promise.all(Array.from({ length: 4 }, async () => (await collect(source)).items[0]))
  assert.match(first.digest, /^[\da-f]{64}$/)
  assert.equal(first.digest, nav.digest)
  assert.deepEqual(first.retained, [passage, other])
  assert.deepEqual(changed.retained, [passage])
  assert.notEqual(first.digest, changed.digest)
  assert.notEqual(first.digest, hidden.digest)
  assert.deepEqual(first.quotes, hidden.quotes)
  assert.ok(first.quotes.some(q => q.text.includes('目标关键词')))
})

test('数学教材优先保留作者提供的公式、定理条件、证明和例题', async t => {
  const body = `<article><h1>数论专题</h1><h2 id="fermat">费马小定理</h2>
    <details><summary>定理</summary><p>设 p 为素数，则 <math data-latex="a^p ≡ a (mod p)"><mi>a</mi></math>。</p></details>
    <details><summary>证明一</summary><p>借助模运算和余数互不相同的性质进行证明。</p></details>
    <h2 id="ex">例题</h2><p>当 p 为 5 时，取整数 2，即可验证这个例子。</p></article>`
  transport(t, { body })
  const [{ quotes }] = (await collect({ ...web, keywords: '证明 例题' })).items
  assert.deepEqual(quotes.map(q => q.section), ['定理', '证明一', '例题'])
  assert.deepEqual(quotes.map(q => q.anchor), ['fermat', 'fermat', 'ex'])
  assert.equal(quotes[0].text, '设 p 为素数，则 a^p ≡ a (mod p)。')
  assert.equal(quotes[0].unique, false)
})

test('RSS 的非永久 GUID 保持条目身份，CDATA 摘要只作线索，不用旧条目覆盖更正', async t => {
  const body = `<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>专题</title>
    <item><title>更正</title><link>/a?utm_campaign=mail</link><guid isPermaLink="false">1</guid>
    <dc:creator>张老师</dc:creator><pubDate>Thu, 10 Sep 2026 00:00:00 GMT</pubDate>
    <description><![CDATA[<p>一段<b>摘要</b> &amp; 更新</p><script>禁止执行</script>]]></description></item>
    <item><title>旧题</title><link>/old</link><guid isPermaLink="false">1</guid><pubDate>2026-09-09</pubDate></item>
    <item><title>仅有标题</title><guid>https://example.org/b</guid><pubDate>2026-09-08</pubDate></item>
    <item><title>很久以前</title><link>/y</link><pubDate>2026-08-01</pubDate></item></channel></rss>`
  transport(t, { body }, { body: body.replace('更正', '再次更正').replace('/a?', '/new?') })
  const { complete, items } = await collect(feed, options)
  assert.equal(complete, true)
  assert.equal(items.length, 2)
  assert.deepEqual([items[0].title, items[0].scope, items[0].author, items[0].url], ['更正', 'summary', '张老师', 'https://example.org/a'])
  assert.equal(items[0].quotes[0].text, '一段摘要 & 更新')
  assert.equal(items[1].scope, 'title')
  assert.equal((await collect(feed, options)).items[0].key, items[0].key)
})

test('Atom 按 XML Base 解析原件，重试游标可跨页，重复 ID 取最新修订', async t => {
  const head = `<entry xml:base="/articles/"><id>tag:one</id><author><name>作者</name></author>
    <title>版本修订</title><published>2026-08-04</published><updated>2026-09-11</updated>
    <link rel="self" href="self"/><link rel="alternate" href="post"/>
    <summary type="html">&lt;p&gt;实际摘要&lt;/p&gt;</summary></entry>`
  const calls = transport(t, { body: atom(head, next), headers: { etag: '"good"' } },
    { body: atom(entry('tag:one', '10') + entry('b', '08') + entry('old', '04')) })
  const res = await collect({ ...feed, days: 1, since: Date.UTC(2026, 8, 7) }, options)
  assert.equal(res.complete, true)
  assert.deepEqual(res.items.map(item => item.title), ['版本修订', 'b'])
  assert.equal(res.items[0].updated, Date.UTC(2026, 8, 11))
  assert.equal(res.items[0].published, Date.UTC(2026, 7, 4))
  assert.equal(res.items[0].url, 'https://example.org/articles/post')
  assert.equal(res.items[0].quotes[0].text, '实际摘要')
  assert.equal(calls[1].url, 'https://example.org/feed?page=2')
  assert.equal(calls[1].headers['If-None-Match'], undefined)
  assert.equal(res.etag, '"good"')
})

test('Atom XHTML 只保留正文，无法核对的日期不得证明回看已覆盖', async t => {
  const rich = `<entry><id>urn:article</id><title>文章一</title><updated>2026-02-31</updated><link href="/a"/>
    <summary type="xhtml"><div xmlns="http://www.w3.org/1999/xhtml"><p>公开摘要</p><script>secret()</script></div></summary></entry>`
  transport(t, { body: atom(rich) }, { body: atom('', '<fh:complete xmlns:fh="http://purl.org/syndication/history/1.0"/>') })
  const res = await collect(feed, options)
  assert.equal(res.items[0].quotes[0].text, '公开摘要')
  assert.equal(res.items[0].updated, undefined)
  assert.equal(res.complete, false)
  assert.match(res.warning, /日期/)
  assert.deepEqual(await collect(feed, options), { items: [], complete: true })
})

test('范围不明时标注缺口，置顶旧条目、丢页、日期缺失和空订阅均不能冒充查完', async t => {
  const headers = { etag: '"partial"' }
  transport(t, { body: atom(entry('pin', '01') + entry('new', '10')), headers },
    { body: atom(entry('new', '10'), next), headers }, { status: 503 },
    { body: atom(entry('new', '10').replace('2026-09-10', 'invalid') + entry('old', '04')) }, { body: atom('') })
  for (const count of [1, 1, 1, 0]) {
    const res = await collect(feed, options)
    assert.equal(res.complete, false)
    assert.equal(res.items.length, count)
    assert.ok(res.warning)
    assert.equal(res.etag, undefined)
  }
})

test('只在当前所需页查找已知条目的更正，不为已知条目继续翻页', async t => {
  const first = entry('a', '09') + entry('b', '08') + entry('older', '01')
  const second = entry('a', '09', '更正标题') + entry('b', '08')
  const calls = transport(t, { body: atom(first) }, { body: atom(second, next) },
    { body: JSON.stringify([release('v1', '09')]) },
    { body: JSON.stringify([{ ...release('v1', '09'), body: 'Updated Windows support' }]), headers: { link: '<https://example.org>; rel="next"' } })
  for (const source of [feed, github]) {
    const key = (await collect(source, options)).items[0].key
    const result = await collect({ ...source, knownKeys: [key], since: Date.UTC(2026, 8, 11) }, options)
    assert.deepEqual(result.items.map(i => i.key), [key])
    assert.equal(result.complete, true)
    assert.match(result.items[0].quotes[0].text, /更正标题|Updated Windows/)
  }
  assert.equal(calls.length, 4)
})

test('拒绝错误页面、无效 XML、DTD、坏 JSON、局部响应和无条件 304', async t => {
  const fixtures = [
    [web, { body: '<title>网页标题</title><script>app()</script>' }, 'parse'],
    [web, { body: '<title>Access denied</title><p>123456789</p>' }, 'restricted'],
    [web, { body: '<main><p>请登录后继续阅读全文。</p></main>' }, 'restricted'],
    [web, { body: '<main><p>Please enable JavaScript to run this app.</p></main>' }, 'parse'],
    [feed, { body: '<html><title>隐私信息</title></html>' }, 'parse'],
    [feed, { body: '<rss><channel><item>隐私信息' }, 'parse'],
    [feed, { body: '<!DOCTYPE feed [<!ENTITY x "隐私信息">]>' + atom('') }, 'parse'],
    [github, { body: '{"message":"隐私信息"}' }, 'parse'],
    [github, { body: '[{"html_url": "隐私信息"}]' }, 'parse'],
    [web, { status: 206, body: text }, 'network'], [web, { body: text, complete: false }, 'network'],
    [web, { status: 304 }, 'parse'], [web, { status: 404 }, 'missing'], [web, { status: 410 }, 'missing'],
    [web, { status: 403 }, 'restricted'], [web, { status: 429 }, 'rate'],
    [web, { error: new Error('隐私信息') }, 'network'],
  ]
  transport(t, ...fixtures.map(([, fixture]) => fixture))
  for (const [source, , code] of fixtures) {
    await assert.rejects(collect(source, options), e => e.code === code && !/隐私信息|https?:/.test(e.message))
  }
})

test('条件请求使用 ETag 和修改时间，304 沿用上次验证信息', async t => {
  const headers = { etag: 'W/"source"', 'last-modified': modified, 'content-encoding': 'gzip' }
  const calls = transport(t, { headers, body: gzipSync(text) }, { status: 304 })
  const { etag, modified: date } = await collect(web)
  const result = await collect({ ...web, etag, modified: date })
  assert.equal(calls[1].headers['If-None-Match'], headers.etag)
  assert.equal(calls[1].headers['If-Modified-Since'], modified)
  assert.deepEqual(result, { items: [], complete: true, unchanged: true, etag, modified })
})

test('逐跳验证公网地址，混合 DNS 结果、内网和非 HTTP 跳转不会得到正文', async t => {
  const move = location => ({ status: 302, headers: { location } })
  const calls = transport(t, move('http://public.example.com/page'), { body: text },
    ...['https://127.1/private', 'http://[::ffff:127.0.0.1]/', 'file:///private', 'https://other.example.org/?token=private'].map(move),
    { answers: ['93.184.216.34', '192.168.1.1'], body: text }, { answers: ['fc00::1'], body: text }, move('/lesson'))
  const result = await collect({ ...web, etag: '"prev"' }, { token: 'demo' })
  assert.equal(result.items[0].url, 'http://public.example.com/page')
  assert.equal(calls[1].headers['If-None-Match'], undefined)
  for (let i = 0; i < 6; i++) await assert.rejects(collect(web), { code: 'unsafe' })
  await assert.rejects(collect(web), { code: 'redirect' })
  assert.equal(calls.length, 9)
  assert.ok(calls.every(c => c.agent === false && c.headers.Authorization === undefined))
})

test('只读 GitHub 请求绑定指定仓库，分页不采用外来地址，跳转或限额不转交令牌', async t => {
  const page = rows => ({ body: JSON.stringify(rows) })
  const calls = transport(t,
    { ...page([release('v2', '10'), { ...release('draft', '11'), draft: true }]), headers: { link: '<https://other.example.com>; rel="next"' } },
    page([release('v2', '10'), release('v1', '04')]),
    { status: 301, headers: { location: 'https://api.github.com/repos/other/repo/releases' } },
    { status: 403, headers: { 'x-ratelimit-remaining': '0' } }, { status: 401 }, page([]))
  const auth = { ...options, token: 'demonstration' }
  const result = await collect(github, auth)
  assert.equal(result.complete, true)
  assert.equal(result.items.length, 1)
  assert.equal(result.items[0].medium, 'release')
  assert.equal(result.items[0].author, 'maintainer')
  for (const code of ['redirect', 'rate', 'restricted']) await assert.rejects(collect(github, auth), { code })
  await assert.rejects(collect({ ...github, url: 'https://api.github.com/repos/demo/repo/issues' }, auth), { code: 'repository' })
  assert.deepEqual(await collect(github, auth), { items: [], complete: true })
  assert.equal(calls.length, 6)
  for (const [i, call] of calls.entries()) {
    assert.equal(call.url, `https://api.github.com/repos/demo/repo/releases?per_page=30&page=${i === 1 ? 2 : 1}`)
    assert.equal(call.headers.Authorization, 'Bearer demonstration')
  }
})

test('公共限额触发官方 Atom 回退，使用同一版本身份和真实更新时间', async t => {
  const announcement = `<entry><id>id:2</id><title>发布</title><updated>2026-09-10</updated>
    <link href="https://github.com/demo/repo/releases/tag/v2"/><content type="html">Native Windows support</content></entry>`
  const old = announcement.replace('v2', 'v1').replace('2026-09-10', '2026-09-03')
  const calls = transport(t, { status: 403, headers: { 'x-ratelimit-remaining': '0' } }, { body: atom(announcement + old) },
    { body: JSON.stringify([release('v2', '10')]) })
  const fallback = await collect({ ...github, etag: '"api"' }, options)
  const api = await collect(github, options)
  assert.equal(calls[1].url, 'https://github.com/demo/repo/releases.atom')
  assert.equal(calls[1].headers['If-None-Match'], undefined)
  assert.equal(fallback.complete, true)
  assert.match(fallback.warning, /限额.*Atom/)
  assert.equal(fallback.items[0].key, api.items[0].key)
  assert.equal(fallback.items[0].published, undefined)
  assert.equal(fallback.items[0].updated, Date.UTC(2026, 8, 10))
})

test('中止、响应体过大或解压后过大都按失败处理', async t => {
  const calls = transport(t, { headers: { 'content-length': String(5 * 1024 * 1024) } },
    { body: gzipSync(Buffer.alloc(5 * 1024 * 1024)), headers: { 'content-encoding': 'gzip' } })
  await assert.rejects(collect(web, { signal: AbortSignal.abort('private') }), { code: 'aborted' })
  await assert.rejects(collect(web), { code: 'limit' })
  await assert.rejects(collect(web), { code: 'limit' })
  assert.equal(calls.length, 2)
})
