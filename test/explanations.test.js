import assert from 'node:assert/strict'
import test from 'node:test'
import { applyExplanations, applyRecords } from '../server/records.js'
import { applyMaterials } from '../server/materials.js'
import { issueCitations, consumeCitations } from '../server/citations.js'
import { recordHistory } from '../server/record-history.js'

const project = () => ({ records: [], runs: [{ id: 'run' }], limits: {} })
const source = (title = '原件', text = '原文') => ({ url: 'https://example.org/item', title, text })
const collect = (p, item, now = 1) => applyRecords(p, { items: [item], runId: 'run', now })

function citationDesk(project, now = 100) {
  return { current: () => project, now: () => now, catalog: { attachment: () => { throw new Error('附件不应读取') } } }
}

test('说明写入只改说明字段，保留手工、已读、来源和自动跟进状态', () => {
  const p = project()
  const { ids } = collect(p, source(), 10)
  const r = p.records[0]
  r.unread = false
  const before = { manual: r.manual, unread: r.unread, runId: r.runId, url: r.url, text: r.text }
  assert.deepEqual(applyExplanations(p, { explanations: [{ id: ids[0], version: 1, explanation: '关键事实。' }], now: 20 }),
    { updated: 1, skipped: 0, ids })
  assert.deepEqual({ manual: r.manual, unread: r.unread, runId: r.runId, url: r.url, text: r.text }, before)
  assert.equal(r.version, 2)
  assert.equal(r.explanation, '关键事实。')
  assert.equal(r.explanationStale, false)
  assert.equal(r.history[0].explanation, undefined)

  applyMaterials(p, { action: 'materials.batch', operation: 'tag', ids, tag: '稍后' }, 30)
  assert.equal(r.explanationStale, false)
  collect(p, { ...source('更新标题', '更新原文') }, 40)
  assert.equal(r.explanationStale, true)
  assert.equal(r.history.at(-1).explanation, '关键事实。')
  assert.equal(r.history.at(-1).explanationStale, false)
})

test('说明批次、版本、工程范围和选择范围在写入前整体校验', () => {
  const p = project()
  const first = collect(p, source('一'))
  const second = collect(p, { ...source('二'), url: 'https://example.org/two' })
  const before = structuredClone(p)
  const invalid = [
    [{ id: first.ids[0], version: 1, explanation: 'ok' }, { id: first.ids[0], version: 1, explanation: '重复' }],
    [{ id: first.ids[0], version: 99, explanation: '冲突' }, { id: second.ids[0], version: 1, explanation: '未写入' }],
    [{ id: 'other', version: 1, explanation: '跨工程' }],
    [{ id: first.ids[0], version: 1, explanation: '附加字段', extra: true }],
    [{ id: first.ids[0], version: 1, explanation: '' }],
  ]
  for (const explanations of invalid) {
    assert.throws(() => applyExplanations(p, { explanations, now: 2 }), /资料|说明|版本|重复|字段/)
    assert.deepEqual(p, before)
  }
  assert.throws(() => applyExplanations(p, {
    explanations: [{ id: first.ids[0], version: 1, explanation: '越界' }],
    selection: [{ id: second.ids[0], version: 1 }], now: 2,
  }), /范围/)
  assert.deepEqual(p, before)
  assert.deepEqual(applyExplanations(p, {
    explanations: [{ id: first.ids[0], version: 1, explanation: '选中子集' }],
    selection: [{ id: first.ids[0], version: 1 }, { id: second.ids[0], version: 1 }], now: 2,
  }), { updated: 1, skipped: 0, ids: [first.ids[0]] })
})

test('自定义事实字段变化会标记旧说明待更新，仍可按原件自动跟进', () => {
  const p=project()
  collect(p,source())
  applyMaterials(p,{action:'materials.field',field:{name:'价格',type:'number'}})
  const [r]=p.records, [price]=p.fields
  const change=value=>applyMaterials(p,{action:'materials.save',item:{id:r.id,values:{[price.id]:value}}})
  change(1999)
  applyExplanations(p,{explanations:[{id:r.id,version:r.version,explanation:'价格为 1999 元。'}]})
  change(1999)
  assert.equal(r.explanationStale,false)
  change(999)
  assert.equal(r.explanationStale,true)
  assert.equal(r.manual,false)
  assert.equal(collect(p,source('原件新版')).updated,1)
  assert.equal(r.values[price.id],999)
})

test('恢复历史版本时说明和待更新状态随版本恢复', () => {
  const p = project()
  const { ids } = collect(p, source(), 1)
  const id = ids[0]
  applyExplanations(p, { explanations: [{ id, version: 1, explanation: '初版说明' }], now: 2 })
  collect(p, source('改动', '新原文'), 3)
  const r = p.records[0]
  assert.equal(r.explanationStale, true)
  applyMaterials(p, { action: 'materials.revert', id, version: 2 }, 4)
  assert.equal(r.explanation, '初版说明')
  assert.equal(r.explanationStale, false)
  assert.equal(r.title, '原件')
})

test('说明字段在历史压缩和解压后保持可恢复', () => {
  const p = project()
  const { ids } = collect(p, source(), 1)
  applyExplanations(p, { explanations: [{ id: ids[0], version: 1, explanation: '保留说明' }], now: 2 })
  const packed = recordHistory(p, true)
  assert.equal(packed.records[0].explanation, '保留说明')
  assert.equal(packed.records[0].history[0].explanation, undefined)
  const unpacked = recordHistory(JSON.parse(JSON.stringify(packed)), false)
  assert.deepEqual(unpacked, p)
})

test('整条引用带出模型说明，精确原字段引用不带其它字段', () => {
  const p = project()
  const { ids } = collect(p, source('标题', '正文'), 1)
  applyExplanations(p, { explanations: [{ id: ids[0], version: 1, explanation: '模型整理的主旨' }], now: 2 })
  const r = p.records[0]
  p.id = 'project'
  p.code = 'ABC123'
  p.layout = { widgets: [] }
  const desk = citationDesk(p)
  const [whole, title] = issueCitations(desk, { sessionId: 'session', project: p.id, refs: [
    { widgetId: 'library', recordId: r.id, version: r.version },
    { widgetId: 'library', recordId: r.id, version: r.version, field: 'title' },
  ] })
  const values = consumeCitations(desk, 'session', {
    role: 'user', source: { kind: 'user' }, content: `> ${whole.text}\n> ${title.text}`,
  }).map(item => item.value)
  assert.equal(values[0].explanation, '模型整理的主旨')
  assert.equal(values[0].explanationStale, false)
  assert.ok(!Object.hasOwn(values[1], 'explanation'))
  assert.equal(values[0].title, '标题')
  assert.deepEqual(values[1], '标题')
})
