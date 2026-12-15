import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanUrl, identify, isPublicAddress, locate } from '../server/links.js'
import { importItems } from '../server/imports.js'

const article = { url: 'https://example.org/article', medium: 'web', scope: 'excerpt' }
const bili = { url: 'https://www.bilibili.com/video/BV1ys411472E/', medium: 'video', scope: 'subtitle' }
const source = { kind: 'subtitle', url: bili.url, title: '课程' }
const vtt = 'WEBVTT\n\n00:01.000 --> 00:02.000\n第一段'
const srt = '1\n00:00:01,000 --> 00:00:02,000\n第一段'

test('清理常见跟踪参数，保持原参数的编码、顺序、同名字段和网址片段', () => {
  const url = 'https://example.org/path?q=a%20b&q=a+b&file=~ref#chapter'
  assert.equal(cleanUrl('  HTTPS://EXAMPLE.ORG.:443/path?UTM_SOURCE=foo&q=a%20b&gclid=a&q=a+b&file=~ref&fbclid=b#chapter  '), url)
  assert.equal(cleanUrl(url), url)
  assert.equal(cleanUrl('https://x.com/user/status/12?s=20&t=foo'), 'https://x.com/user/status/12')
  assert.equal(cleanUrl('https://youtu.be/video?t=7s&si=user&list=abcd'), 'https://youtu.be/video?t=7s&list=abcd')
  assert.equal(cleanUrl(`${bili.url}?p=2&spm_id_from=333.0&share_medium=copy&t=72&vd_source=user`), `${bili.url}?p=2&t=72`)
  const wechat = 'https://mp.weixin.qq.com/s?__biz=MzA==&mid=3&idx=1&sn=abc&chksm=123'
  assert.equal(cleanUrl(`${wechat}&scene=27&from=timeline&isappinstalled=1#rd`), wechat + '#rd')
})

test('合并检索服务附在 GitHub 发布列表的序号，保留文章和单个版本的原始片段', () => {
  for(const link of ['https://api.github.com/repos/astral-sh/uv/releases#225','https://github.com/astral-sh/uv/releases#1']) {
    assert.equal(identify(link).url,'https://github.com/astral-sh/uv')
    assert.equal(identify(link).kind,'github')
  }
  for(const link of ['https://example.org/releases#225','https://github.com/org/repo/releases/tag/v1#1','https://github.com/org/repo/blob/main/README.md#L2']) {
    assert.equal(identify(link).url,link)
  }
})

test('拒绝非公网和非 HTTP(S) 地址，规范化 IP 后再判断', () => {
  for (const url of [
    undefined, 123, '/a', 'file:///page', 'javascript:alert(1)', 'data:,a', '//example.com', 'http:example.com',
    'https://a\n.example.com', 'https://example.org\\page', 'https://localhost./', 'https://foo.localhost/',
    'http://router.local', 'http://localhost..', 'https://foo.internal', 'http://127.0.0.1', 'https://0x7f000001', 'http://0177.1',
    'http://[::1]', 'http://[::ffff:192.168.0.1]', 'http://[fe80::1]', 'http://[fc00::a]', 'https://10.0.0.1',
    'https://169.254.169.254/', 'https://172.16.0.2/', 'https://172.31.255.255', 'http://192.168.1.1',
    'http://168.63.129.16', 'https://example.org/' + 'x'.repeat(8193),
  ]) assert.throws(() => cleanUrl(url), /网址|公网/)
  for (const ip of ['172.32.0.1', '8.8.8.8', '2606:4700:4700::1111']) assert.equal(isPublicAddress(ip), true)
  for (const ip of ['100.72.0.1', '224.0.0.1', '2001:db8::1', '::ffff:127.0.0.1', 'not-an-ip']) assert.equal(isPublicAddress(ip), false)
  assert.equal(cleanUrl('https://[2606:4700:4700::1111]/'), 'https://[2606:4700:4700::1111]/')
})

test('拒绝凭据参数、嵌套参数、片段中的私密值，错误不会回显地址', () => {
  for (const suffix of [
    '?token=', '?access_token=', '?id_token=', '?a=1&Api-Key=', '?api%5Fkey=', '?%2574oken=',
    '?SessionId=', '?PHPSESSID=', '?SESSDATA=', '?bili_jct=', '?key=', '?password=', '?pass_ticket=',
    '?cookie=', '?Authorization=', '?client_secret=', '?X-Amz-Signature=', '?sig=', '?x=1;pwd=',
    '?next=https%3A%2F%2Fexample.org%3Faccess_token%3D', '#access_token=', '#/route?auth=', '#%74oken=',
  ]) {
    const unsafe = `${article.url}${suffix}SECRET`
    assert.throws(() => cleanUrl(unsafe), error => /凭据/.test(error.message) && !error.message.includes('SECRET'))
  }
  const unsafe = 'https://user:SECRET@example.org/'
  assert.throws(() => cleanUrl(`${article.url}?next=${encodeURIComponent(unsafe)}`), /凭据/)
  assert.throws(() => identify(unsafe), /凭据/)
  assert.throws(() => locate({ ...article, url: unsafe }), /凭据/)
  assert.throws(() => importItems({ kind: 'link', url: unsafe }), /凭据/)
})

test('识别公开采集入口以及各平台原件，受限平台路径后缀不启用采集', () => {
  for (const [url, kind, medium] of [
    ['https://github.com/hypothesis/client', 'github', 'release'],
    ['https://github.com/org/repo/releases', 'github', 'release'],
    ['https://github.com/org/repo/releases/tag/v1', 'web', 'release'],
    ['https://github.com/org/repo/releases.atom', 'feed', 'web'],
    ['https://github.com/org/repo/issues/1', 'web', 'web'],
    ['https://example.org/feed', 'feed', 'web'], ['https://example.org/rss', 'feed', 'web'],
    ['https://example.org/feed.XML?q=1', 'feed', 'web'], ['https://example.org/?feed=rss2', 'feed', 'web'],
    ['https://example.org/page', 'web', 'web'], [bili.url, 'link', 'video'], ['https://b23.tv/example', 'link', 'video'],
    ['https://m.bilibili.com/video/av1234', 'link', 'video'], ['https://space.bilibili.com/123', 'link', 'web'],
    ['https://www.youtube.com/watch?v=M7lc1UVf-VE', 'link', 'video'], ['https://youtu.be/M7lc1UVf-VE', 'link', 'video'],
    ['https://www.youtube.com/shorts/abc', 'link', 'video'], ['https://www.youtube.com/@channel', 'link', 'web'],
    ['https://x.com/user/status/10', 'link', 'post'], ['https://twitter.com/user/status/1', 'link', 'post'],
    ['https://www.zhihu.com/question/1/answer/2', 'link', 'post'], ['https://zhuanlan.zhihu.com/p/123', 'link', 'web'],
    ['https://mp.weixin.qq.com/s/example.xml', 'link', 'web'], ['https://example.org/doc.PDF?x=1#page=2', 'link', 'pdf'],
    ['https://arxiv.org/pdf/1234.56789', 'link', 'pdf'], ['https://example.org/video.mp4', 'link', 'video'],
    ['https://bilibili.com.example.org/video/BV123', 'web', 'web'],
  ]) {
    const item = identify(url)
    assert.deepEqual([item.kind, item.medium], [kind, medium], url)
    assert.ok(item.platform && item.capabilities.every(v => typeof v === 'string'))
  }
  assert.equal(identify('http://github.com/org/repo.git?utm_source=test').url, 'https://github.com/org/repo')
})

test('站内锚点优先，唯一引文高亮时编码保留字及上下文', () => {
  const quote = { unique: true, text: '中文 foo-bar, a&b', prefix: 'pre-fix', suffix: 'suf,fix' }
  const anchor = locate(article, { ...quote, anchor: '第 1 节' })
  assert.equal(anchor.href, `${article.url}#${encodeURIComponent('第 1 节')}`)
  assert.equal(anchor.label, '读原文')
  const result = locate(article, quote)
  assert.equal(result.href, `${article.url}#:~:text=pre%2Dfix-,%E4%B8%AD%E6%96%87%20foo%2Dbar%2C%20a%26b,-suf%2Cfix`)
  assert.equal(result.exact, true)
  assert.match(result.hint, /复制引文检索/)
})

test('含重叠命中、唯一性未证实、旧高亮、近似和手工引文均保留复制检索退路', () => {
  const corpus = 'abababa'
  const text = 'ababa'
  const quote = { text, section: '方法', unique: corpus.indexOf(text) === corpus.lastIndexOf(text) }
  const stale = { ...article, url: `${article.url}#old:~:text=ababa` }
  const result = locate(stale, quote)
  assert.equal(result.href, `${article.url}#old`)
  assert.equal(result.exact, false)
  assert.match(result.hint, /方法.*复制/)
  assert.equal(locate(article, { ...quote, anchor: 'known' }).href, `${article.url}#known`)
  assert.equal(locate(article, { text: 'access_token=sensitive', unique: true }).href, article.url)
  for (const [scope, q] of [['manual', { unique: true }], ['excerpt', {}], ['excerpt', { unique: true, approx: true }], ['excerpt', { unique: true, text: '文'.repeat(1000) }]]) {
    const match = locate({ ...article, scope }, { text, ...q })
    assert.equal(match.href, article.url)
    assert.equal(match.exact, false)
    assert.match(match.hint, /检索/)
  }
})

test('原帖、发布说明、PDF 文件页序直达，缺少可靠页序时不伪造', () => {
  assert.equal(locate({ ...article, medium: 'post' }).label, '看原帖')
  assert.equal(locate({ ...article, medium: 'release' }).label, '看发布说明')
  const pdf = { ...article, url: 'https://example.org/a.pdf?v=2#page=3', medium: 'pdf', scope: 'manual' }
  const result = locate(pdf, { page: 17 })
  assert.equal(result.href, 'https://example.org/a.pdf?v=2#page=17')
  assert.equal(result.label, 'PDF 第 17 页')
  assert.match(result.hint, /文件页序/)
  for (const page of [undefined, 0, -1, 1.2, '17']) assert.equal(locate(pdf, { page }).exact, false)
})

test('B 站定位到指定分 P 的片段，修正冲突的 cid，时间 0 有效', () => {
  const location = locate(bili, { part: 2, start: 512, end: 520 })
  assert.equal(location.href, `${bili.url}?p=2&t=512`)
  assert.equal(location.label, '▶ P2 08:32')
  assert.equal(location.exact, true)
  const embed = { ...bili, url: 'https://player.bilibili.com/player.html?bvid=BV1ys411472E&cid=5&p=1&t=20' }
  assert.equal(locate(embed, { part: 2, start: 0 }).href, 'https://player.bilibili.com/player.html?bvid=BV1ys411472E&p=2&t=0')
  const long = locate({ ...bili, url: `${bili.url}?p=3&t=1` }, { start: 3792.8, approx: true })
  assert.match(long.label, /P3.*约.*01:03:12/)
  assert.equal(long.exact, false)
  assert.match(long.href, /p=3&t=3792$/)
})

test('YouTube 分享入口、内嵌播放器和直连媒体各使用对应参数', () => {
  const video = url => locate({ ...bili, url }, { start: 18.7, end: 21.5 })
  assert.equal(video('https://www.youtube.com/watch?v=abc&t=4&feature=shared').href, 'https://www.youtube.com/watch?v=abc&t=18s')
  assert.equal(video('https://youtu.be/video?si=tracked').href, 'https://youtu.be/video?t=18s')
  assert.equal(video('https://www.youtube.com/embed/video?start=2&end=6').href, 'https://www.youtube.com/embed/video?start=18')
  assert.equal(video('https://www.youtube.com/shorts/abc').href, 'https://www.youtube.com/watch?v=abc&t=18s')
  assert.equal(video('https://example.org/file.mp4#t=6').href, 'https://example.org/file.mp4#t=18.7,21.5')
  assert.equal(video('https://example.org/file.mp3').href, 'https://example.org/file.mp3#t=18.7,21.5')
})

test('短链和未知播放器保留原件，明确引导手动定位', () => {
  assert.equal(locate({ ...bili, url: 'https://b23.tv/abc?t=22' }, { start: 34 }).href, 'https://b23.tv/abc')
  const episode = 'https://player.bilibili.com/player.html?bvid=BV1ys411472E&episodeId=2'
  assert.equal(locate({ ...bili, url: episode }, { part: 3, start: 9 }).href, episode)
  assert.ok(!identify(episode).capabilities.includes('分 P 定位'))
  for (const url of ['https://b23.tv/abc', 'https://example.org/video?id=4']) {
    const result = locate({ ...bili, url }, { part: 2, start: 512 })
    assert.equal(result.href, url)
    assert.equal(result.exact, false)
    assert.match(result.label, /手动定位/)
    assert.match(result.hint, /P2 08:32/)
  }
})

test('链接、摘要和标题即使带有候选时间或引文也只显示原件入口', () => {
  for (const scope of ['link', 'summary', 'title']) {
    const quote = { start: 44, page: 17, unique: true, text: '未核实' }
    for (const item of [article, bili, { ...article, medium: 'pdf' }]) {
      const result = locate({ ...item, scope }, quote)
      assert.equal(result.href, item.url)
      assert.equal(result.exact, false)
      assert.doesNotMatch(result.label, /44|17/)
    }
  }
  for (const start of [undefined, null, '', false, NaN, -2, Infinity, '512']) {
    const result = locate({ ...bili, url: `${bili.url}?p=2&t=100` }, { start })
    assert.equal(result.href, `${bili.url}?p=2`)
    assert.doesNotMatch(result.label, /\d+:\d+/)
    assert.equal(result.exact, false)
  }
})

test('链接无摘录是线索，明确的手动摘录和 PDF 文件页序保留出处', () => {
  const link = { kind: 'link', url: 'https://example.org/paper.pdf?utm_source=user', title: '论文' }
  const [clue] = importItems(link)
  assert.equal(clue.scope, 'link')
  assert.deepEqual(clue.quotes, [{}])
  assert.equal(clue.url, 'https://example.org/paper.pdf')
  const [manual] = importItems(link, { content: ' 摘录\r\n下一行 ', page: 17, author: '署名', title: '版本二' })
  assert.deepEqual(manual.quotes, [{ text: '摘录\n下一行', page: 17 }])
  assert.equal(manual.title, '版本二')
  assert.equal(manual.author, '署名')
  assert.equal(manual.scope, 'manual')
  assert.equal(manual.medium, 'pdf')
  assert.equal(locate(manual, manual.quotes[0]).href, manual.url + '#page=17')
})

test('视频纯文本不从分享链接或正文猜起点，画面核对和字幕可分别补录', () => {
  const shared = { ...source, url: `${bili.url}?p=2&t=72` }
  const [transcript] = importItems(shared, { content: '01:12 只是文字中的数字' })
  assert.equal(transcript.scope, 'transcript')
  assert.deepEqual(transcript.quotes[0], { text: '01:12 只是文字中的数字', part: 2 })
  const link = locate(transcript, transcript.quotes[0])
  assert.equal(link.href, `${bili.url}?p=2`)
  assert.match(link.hint, /文字稿/)
  const input = { format: 'frame', content: '画面记录', start: 1 }
  const [frame] = importItems(shared, input)
  const [edited] = importItems(shared, { ...input, content: '修改画面记录', end: 3 })
  const [caption] = importItems(shared, { content: srt })
  assert.equal(frame.scope, 'frame')
  assert.equal(frame.key, edited.key)
  assert.notEqual(frame.key, caption.key)
  assert.equal(locate(frame, frame.quotes[0]).href, `${bili.url}?p=2&t=1`)
  assert.equal(importItems({ ...source, kind: 'manual' }, { content: '用户手记' })[0].scope, 'manual')
})

test('SRT 按时间分项，保留毫秒、多行文字和长视频中的小时数', () => {
  const content = '\ufeff5\r\n00:00:00,000 --> 00:00:02,300\r\n<i>一句</i>\r\n两行\r\n \r\n6\r\n01:02:03,004 --> 01:02:05,900\r\n三\r\n'
  const items = importItems(source, { content, part: 2 })
  assert.equal(items.length, 2)
  assert.deepEqual(items[0].quotes[0], { text: '一句\n两行', start: 0, end: 2.3, part: 2 })
  assert.deepEqual(items[1].quotes[0], { text: '三', start: 3723.004, end: 3725.9, part: 2 })
  assert.ok(items.every(i => i.scope === 'subtitle' && i.medium === 'video' && i.url === source.url))
})

test('VTT 头部、说明块、标识符、设置、行内时间和重叠发言按原时间保留', () => {
  const content = [
    'WEBVTT 示例', 'Language: zh', '', 'STYLE', '::cue { color: lime }', '', 'REGION', 'id:region1', '',
    'NOTE 注释', '说明', '', 'cue-1', '00:00.001 --> 00:03.000 line:20% align:center',
    '<v 说话人><b>甲</b> &amp; &lt;乙&gt;<00:00:02.000></v>', '', 'cue-2', '00:00.001 --> 00:02.000',
    '<c.highlight>同一时刻的第二人</c>', '', 'cue-3', '00:01.000 --> 00:04.000', '重叠发言', '',
  ].join('\n')
  const items = importItems(source, { content })
  assert.equal(items.length, 3)
  assert.equal(new Set(items.map(i => i.key)).size, 3)
  assert.deepEqual(items[0].quotes[0], { text: '甲 & <乙>', start: 0.001, end: 3 })
  assert.equal(items[1].quotes[0].text, '同一时刻的第二人')
  assert.equal(items[2].quotes[0].start, 1)
})

test('重传同片段时，修订文字、结束时间、序号或格式不改变键，不同分 P 分开', () => {
  const key = (content, part) => importItems(source, { content, part })[0].key
  const original = key(srt, 2)
  assert.equal(key(vtt, 2), original)
  assert.equal(key('25\n00:00:01,000 --> 00:00:04,300\n修订', 2), original)
  assert.notEqual(key(srt, 3), original)
  assert.notEqual(key(srt.replace('01,000', '01,001'), 2), original)
})

test('格式、范围或大小错误时整次拒绝，不保存半份字幕或虚构时间', () => {
  for (const input of [
    {}, { content: '  ' }, { content: 123 }, { content: '记录', format: 'frame' },
    { content: '记录', format: 'unknown' }, { content: '记录', page: 5 }, { content: '记录', part: -1 },
    { content: '记录', start: '1' }, { content: '记录', start: NaN }, { content: '记录', end: 1 },
    { content: '记录', start: 5, end: 4 }, { content: '记录', start: 0, end: 0 }, { content: srt, start: 1 },
    { content: 'WEBVTT\n\nNOTE test' }, { content: 'WEBVTT\n00:02.000 --> 00:05.000\n没有空行' },
    { content: vtt + '\n\nNOTE test\n00:02.000 --> 00:05.000\n被说明块误吞' },
    { content: vtt.replace('01.000', '60.000') }, { content: vtt.replace('02.000', '00.500') },
    { content: srt + '\n\n2\n损坏' }, { content: srt + '\n' + srt }, { content: srt.replace('第一段', '') },
    { content: srt + '\n\n' + srt.replace('01,000', '00,500') }, { content: '格式错误', format: 'srt' },
    { content: 'x'.repeat(8001) }, { content: '文'.repeat(400000) }, { content: (srt + '\n\n').repeat(5001) },
  ]) assert.throws(() => importItems(source, input), /[\u4e00-\u9fff]/)
})
