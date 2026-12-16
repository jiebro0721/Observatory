import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanUrl, identify, isPublicAddress, videoPart } from '../server/links.js'

const article = 'https://example.org/article'
const bili = 'https://www.bilibili.com/video/BV1ys411472E/'

test('清理常见跟踪参数，保持原参数的编码、顺序、同名字段和网址片段', () => {
  const url = 'https://example.org/path?q=a%20b&q=a+b&file=~ref#chapter'
  assert.equal(cleanUrl('  HTTPS://EXAMPLE.ORG.:443/path?UTM_SOURCE=foo&q=a%20b&gclid=a&q=a+b&file=~ref&fbclid=b#chapter  '), url)
  assert.equal(cleanUrl(url), url)
  assert.equal(cleanUrl('https://x.com/user/status/12?s=20&t=foo'), 'https://x.com/user/status/12')
  assert.equal(cleanUrl('https://youtu.be/video?t=7s&si=user&list=abcd'), 'https://youtu.be/video?t=7s&list=abcd')
  assert.equal(cleanUrl(`${bili}?p=2&spm_id_from=333.0&share_medium=copy&t=72&vd_source=user`), `${bili}?p=2&t=72`)
  const wechat = 'https://mp.weixin.qq.com/s?__biz=MzA==&mid=3&idx=1&sn=abc&chksm=123'
  assert.equal(cleanUrl(`${wechat}&scene=27&from=timeline&isappinstalled=1#rd`), wechat + '#rd')
})

test('合并检索服务附在 GitHub 发布列表的序号，保留文章和单个版本的原始片段', () => {
  for(const link of ['https://api.github.com/repos/astral-sh/uv/releases#225','https://github.com/astral-sh/uv/releases#1']) {
    assert.equal(identify(link).url,'https://github.com/astral-sh/uv')
    assert.equal(identify(link).platform,'GitHub')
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
    const unsafe = `${article}${suffix}SECRET`
    assert.throws(() => cleanUrl(unsafe), error => /凭据/.test(error.message) && !error.message.includes('SECRET'))
  }
  const unsafe = 'https://user:SECRET@example.org/'
  assert.throws(() => cleanUrl(`${article}?next=${encodeURIComponent(unsafe)}`), /凭据/)
  assert.throws(() => identify(unsafe), /凭据/)
})

test('识别工程资料的渠道，平台域名优先于文件后缀，保留原件地址', () => {
  for (const [url, platform] of [
    ['https://github.com/hypothesis/client', 'GitHub'],
    ['https://github.com/org/repo/releases/tag/v1', 'GitHub'],
    ['https://github.com/org/repo/releases.atom', 'RSS / Atom'],
    ['https://example.org/feed', 'RSS / Atom'], ['https://example.org/rss', 'RSS / Atom'],
    ['https://example.org/feed.XML?q=1', 'RSS / Atom'], ['https://example.org/?feed=rss2', 'RSS / Atom'],
    [article, 'example.org'], [bili, 'B 站'], ['https://b23.tv/example', 'B 站'],
    ['https://bili2233.cn/example', 'B 站'], ['https://space.bilibili.com/123', 'B 站'],
    ['https://www.youtube.com/watch?v=M7lc1UVf-VE', 'YouTube'], ['https://youtu.be/M7lc1UVf-VE', 'YouTube'],
    ['https://www.youtube.com/shorts/abc', 'YouTube'], ['https://www.youtube-nocookie.com/embed/abc', 'YouTube'],
    ['https://x.com/user/status/10', 'X'], ['https://twitter.com/user/status/1', 'X'],
    ['https://www.zhihu.com/question/1/answer/2', '知乎'], ['https://zhuanlan.zhihu.com/p/123', '知乎'],
    ['https://mp.weixin.qq.com/s/example.xml', '微信公众号'], ['https://weixin.qq.com/page', '微信'],
    ['https://example.org/doc.PDF?x=1#page=2', 'PDF'], ['https://arxiv.org/pdf/1234.56789', 'PDF'],
    ['https://example.org/video.mp4', '音视频'], ['https://example.org/song.mp3', '音视频'],
    ['https://bilibili.com.example.org/video/BV123', 'bilibili.com.example.org'],
  ]) assert.deepEqual(identify(url), { url, platform }, url)
  assert.equal(identify('http://github.com/org/repo.git?utm_source=test').url, 'https://github.com/org/repo')
})

test('B 站分 P 仅从视频页和分集明确的播放器识别，cid 优先', () => {
  const player = 'https://player.bilibili.com/player.html'
  for (const [url, expected] of [
    [`${bili}?p=2&t=512`, 2], ['https://m.bilibili.com/video/av1234?p=003', 3],
    [`${player}?bvid=BV1ys411472E&p=1`, 1], [`${player}?aid=1234&p=1000000`, 1_000_000],
  ]) assert.equal(videoPart(new URL(url)), expected, url)
  for (const url of [
    bili, `${bili}?p=2&cid=46`, `${player}?aid=1234&cid=46&p=2`, `${player}?p=2`,
    `${player}?bvid=BV1ys411472E&episodeId=2&p=2`, 'https://b23.tv/abc?p=2',
    'https://www.bilibili.com/bangumi/play/ep123?p=2', 'https://example.org/video/BV123?p=2',
    ...['', '0', '-1', '1.5', '1e2', '1000001'].map(part => `${bili}?p=${part}`),
  ]) assert.equal(videoPart(new URL(url)), undefined, url)
})
