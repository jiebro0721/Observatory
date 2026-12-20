import assert from 'node:assert/strict'
import test from 'node:test'
import { applyMaterials } from '../server/materials.js'
import { applyRecords } from '../server/records.js'

const project = () => ({ records: [], runs: [{ id: 'r1' }, { id: 'r2' }] })
const collect = (p, items, runId = 'r1') => applyRecords(p, { items, runId, now: 1 })
const save = (p, item) => applyMaterials(p, { action: 'materials.save', item }, 2)
const field = (p, name, type, id) => applyMaterials(p, { action: 'materials.field', field: { name, type, id } }, 3)
const batch = (p, ids, operation, args = {}) => applyMaterials(p, { action: 'materials.batch', ids, operation, ...args }, 4)
const source = n => ({ url: `https://www.zhihu.com/question/1/answer/${n}`, title: `原件 ${n}` })
const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='

test('40 条匹配一次批处理，跨实例的重复编号只处理一次，阅读和星标不污染内容历史', () => {
  const p = project()
  const { ids } = collect(p, Array.from({ length: 41 }, (_, i) => source(i)))
  const matched = ids.slice(0, 40)
  batch(p, [...matched, ids[0]], 'read')
  batch(p, matched, 'star')
  assert.equal(p.records.filter(r => r.unread).length, 1)
  assert.equal(p.records.filter(r => r.star).length, 40)
  assert.ok(p.records.every(r => r.version === 1 && !r.history.length))
  batch(p, [ids[0], ids[0], ids[1]], 'tag', { tags: [' 待看 ', '同源', '同源'] })
  batch(p, [ids[1], ids[0]], 'tag', { tag: '待看' })
  assert.equal(p.records.filter(r => r.tags).length, 2)
  assert.deepEqual(p.records[0].tags, ['待看', '同源'])
  assert.equal(p.records[0].history.length, 1)
  batch(p, [ids[0]], 'untag', { tag: '同源' })
  assert.deepEqual(p.records[0].history.at(-1).tags, ['待看', '同源'])
  assert.deepEqual(p.records[0].tags, ['待看'])
  batch(p, matched, 'star', { value: false })
  batch(p, matched, 'unread')
  assert.ok(p.records.every(r => !r.star && r.unread))
  assert.deepEqual(p.runs[0].counts, { 知乎: 41 })
})

test('回收站保留编号、历史与布局关联，同网址别名可重新搜集且不能冲突恢复', () => {
  const p = project()
  const [id] = collect(p, [source(1)]).ids
  p.layout = { widgets: [{ recordIds: [id] }] }
  save(p, { id, title: '修订' })
  const original = structuredClone(p.records[0])
  batch(p, [id, id], 'delete')
  assert.equal(p.records.length, 0)
  assert.deepEqual(p.trash, [{ ...original, deletedAt: 4 }])
  assert.deepEqual(p.layout.widgets[0].recordIds, [id])
  const [next] = collect(p, [{ url: 'https://m.zhihu.com/answer/1' }], 'r2').ids
  assert.ok(next && next !== id)
  assert.throws(() => batch(p, [id], 'restore'), /重复/)
  assert.equal(p.trash.length, 1)
  batch(p, [next], 'delete')
  assert.throws(() => batch(p, [id, next], 'restore'), /重复/)
  assert.equal(p.trash.length, 2)
  batch(p, [id], 'restore')
  assert.deepEqual(p.records, [original])
  assert.equal(collect(p, [source(1)], 'r2').skipped, 1)
  assert.deepEqual(p.runs.map(r => r.counts), [{ 知乎: 1 }, { 知乎: 1 }])
})

test('旧项目、搜集和手工编辑共享版本号，批注保留轮次与自动补齐，回滚生成新版本', () => {
  const p = project()
  const [id] = collect(p, [source(1)]).ids
  const r = p.records[0]
  delete r.version
  r.history.push({ ...source(1), id, title: '旧版初稿', updated: 0 })
  field(p, '续航（小时）', 'number')
  const key = p.fields[0].id
  save(p, { id, tags: ['A'], values: { [key]: '0' } })
  assert.equal(r.version, 2)
  assert.equal(r.history.at(-1).version, 1)
  assert.equal(r.manual, false)
  assert.equal(r.values[key], 0)
  collect(p, [{ ...source(1), text: '新摘录' }], 'r2')
  assert.equal(r.version, 3)
  assert.deepEqual(r.values, { [key]: 0 })
  assert.deepEqual(r.tags, ['A'])
  save(p, { id, values: { [key]: 1.8 }, title: '我的修订', runId: 'forged', manual: false, history: [], version: 12 })
  save(p, { id, title: '我的修订' })
  assert.equal(r.version, 4)
  assert.equal(r.runId, 'r2')
  assert.equal(r.history.at(-1).values[key], 0)
  assert.equal(r.manual, true)
  assert.equal(collect(p, [source(1)]).skipped, 1)
  applyMaterials(p, { action: 'materials.revert', id, version: 2 })
  assert.equal(r.version, 5)
  assert.equal(r.title, '原件 1')
  assert.equal(r.text, '')
  assert.equal(r.values[key], 0)
  assert.equal(r.history.at(-1).title, '我的修订')
  applyMaterials(p, { action: 'materials.revert', id, historyIndex: 0 })
  assert.equal(r.title, '旧版初稿')
  assert.deepEqual(r.values, {})
  for (let i = 0; i < 15; i++) save(p, { id, text: `v${i}` })
  assert.equal(r.version, 21)
  assert.equal(r.history.length, 10)
  assert.equal(r.history[0].title, '旧版初稿')
  assert.ok(r.history.every(h => !('history' in h)))
  assert.throws(() => applyMaterials(p, { action: 'materials.revert', id, version: 2 }), /找不到/)
})

test('自定义字段按稳定 ID 改名，保留零和 false，空值单独移除，类型与 URL 验证失败无修改', () => {
  const p = project()
  for (const type of ['number', 'boolean', 'date', 'text', 'url']) field(p, type, type)
  const [n, b, d, s, u] = p.fields.map(f => f.id)
  assert.throws(() => field(p, ' Number ', 'text'), /重复/)
  const values = { [n]: 0, [b]: false, [d]: '2024-02-29', [s]: '原始值', [u]: 'https://example.com/path' }
  save(p, { title: '自定义', values })
  const [r] = p.records
  assert.deepEqual(r.values, values)
  field(p, '现价', 'number', n)
  assert.equal(p.fields[0].name, '现价')
  assert.throws(() => field(p, '标价', 'text', n), /已有数据/)
  save(p, { id: r.id, values: { [b]: 'true', [n]: null, [s]: '' } })
  assert.deepEqual(r.values, { [b]: true, [d]: values[d], [u]: values[u] })
  const before = structuredClone(p)
  for (const values of [{ [n]: '0xFF' }, { [n]: 'Infinity' }, { [b]: 1 }, { [d]: '2023-02-29' },
    { [s]: [] }, { [u]: 'javascript:alert(1)' }, { ['__proto__']: true }, { nope: true }]) {
    assert.throws(() => save(p, { id: r.id, values }))
  }
  assert.deepEqual(p, before)
})

test('本地文档和图片只从手动资料入口写入，表格和 JSON 原样保留，内容类型可切换和恢复', () => {
  const p = project()
  const file = { name: '笔记.md', mime: 'text/markdown', data: Buffer.from('# 笔记').toString('base64') }
  const table = [['名称', '价格'], ['相机', '001,2']]
  const data = { examples: [true, 0, null, 'abc'] }
  save(p, { type: 'document', file, text: '文章'.repeat(20000) })
  save(p, { type: 'image', image })
  save(p, { type: 'table', table })
  save(p, { type: 'data', data })
  save(p, { type: 'link', url: source(2).url })
  const [r, photo, sheet, json] = p.records
  assert.deepEqual(r.file, file)
  assert.equal(r.text.length, 40000)
  assert.equal(photo.image, image)
  assert.deepEqual(sheet.table, table)
  assert.deepEqual(json.data, data)
  save(p, { id: r.id, type: 'table', table })
  assert.ok(!r.file)
  assert.deepEqual(r.table, table)
  applyMaterials(p, { action: 'materials.revert', id: r.id, version: 1 })
  assert.deepEqual(r.file, file)
  assert.ok(!r.table)
  assert.throws(() => collect(p, [{ ...source(3), image }]))
  assert.throws(() => save(p, { id: photo.id, url: 'https://m.zhihu.com/answer/2' }), /另一条/)
  const before = structuredClone(p)
  for (const item of [{ type: 'document', file: { ...file, name: '../secret.md' } }, { type: 'document', file: { ...file, mime: 'text/html' } },
    { type: 'document', file: { ...file, name:'renamed.html' } }, { type:'text', file, title:'错误类型' },
    { type: 'image', image: 'data:image/svg+xml;base64,PHN2Zz4=' }, { type: 'image', image: 'data:image/png;base64,AAA=' },
    { type: 'text', image: 'http://localhost/' }, { type: 'link', title: '无网址' }, { type: 'data', data: { ['__proto__']: {} } },
    { type: 'table', table: [[1]] }, { type: 'data', data: { key: Infinity } }, { id: 'unknown', text: '改写' }, {}]) {
    assert.throws(() => save(p, item))
  }
  assert.deepEqual(p, before)
})

test('新写入的 JSON 拒绝超出安全范围的整数及非有限数，不阻塞旧资料批注和历史恢复', () => {
  const p = project()
  save(p, { type:'data', data:{ id:'1744985738373283841', amount:1.25 } })
  const r = p.records[0], before = structuredClone(p)
  for (const [value,reason] of [[2 ** 53,/整数/],[-(2 ** 53),/整数/],[Infinity,/数值/],[NaN,/数值/]]) {
    assert.throws(() => save(p, { id:r.id, data:[{ value }] }),reason)
    assert.throws(() => save(p, { type:'data', data:{ value } }),reason)
  }
  assert.deepEqual(p,before)
  r.data = { id:2 ** 53 }
  save(p, { id:r.id, tags:['已核对'] })
  save(p, { id:r.id, data:{ id:'原始编号' } })
  applyMaterials(p,{action:'materials.revert', id:r.id, version:1})
  assert.deepEqual(r.data,{ id:2 ** 53 })
})

test('异常批处理拒绝整个输入且不会污染项目状态', () => {
  const p = project()
  const { ids } = collect(p, [source(1), source(2)])
  save(p, { id: ids[1], tags: Array.from({ length: 64 }, (_, i) => `tag ${i}`) })
  const before = structuredClone(p)
  assert.throws(() => batch(p, ids, 'tag', { tag: '新标签' }))
  assert.throws(() => batch(p, ids, 'tag', { tags: [] }))
  assert.throws(() => batch(p, ids, 'star', { value: 'false' }))
  assert.throws(() => batch(p, [...ids, 'wrong'], 'delete'))
  assert.throws(() => batch(p, [], 'read'))
  assert.throws(() => batch(p, ids, 'remove'))
  assert.throws(() => applyMaterials(p, { action: 'materials.unknown' }))
  assert.deepEqual(p, before)
})
