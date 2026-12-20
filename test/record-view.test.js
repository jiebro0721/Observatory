import assert from 'node:assert/strict'
import test from 'node:test'
import { dateOf, hasExplanation, linkedWidgets, matchingRecords, recordLink, recordPage, sortedRecords, timelineGroups, yearOf } from '../ui/record-view.js'

test('资料网址只接受完整的 HTTP(S) 地址，保留原拼写、查询串、片段和长路径', () => {
  for (const url of ['HTTP://example.org', 'https://例子.测试/资料?q=a%20b&n=1#片段', 'https://example.org/@user/'+'x'.repeat(5000)]) {
    assert.equal(recordLink(url), url)
  }
  for (const value of [undefined, null, 3, {}, '', '//example.org', 'https:/example.org', 'https:///a', 'http://',
    'https://user:pw@example.org/a', 'https://@example.org', 'http://e.com:99999', 'https://[bad', 'https://e.com/a b',
    'https://e.com/\nx', 'https://e.com\\@other.org', 'https://e.com/\u202espoof', 'https://e.com/'+'x'.repeat(8192),
    'data:text/html,hi', 'javascript:alert(1)', 'file:///local', 'ftp://example.org']) assert.equal(recordLink(value), '')
})

test('画板可按资料说明筛选，同步保留摘录、渠道与未读条件，兼容没有说明的记录', () => {
  const rows=[{title:'甲',explanation:'新说明 Alpha',explanationStale:true,channel:'文献',unread:true},
    {title:'乙',text:'原摘录 Alpha'}, {title:'丙',explanation:'   '}, {title:'丁',explanation:{}}]
  assert.deepEqual(rows.map(hasExplanation),[true,false,false,false])
  assert.equal(hasExplanation(),false)
  assert.deepEqual(matchingRecords(rows,' alpha '),rows.slice(0,2))
  for (const facet of ['unread','channel:文献']) assert.deepEqual(matchingRecords(rows,'alpha',facet),[rows[0]])
  assert.deepEqual(matchingRecords(rows,'摘录'),[rows[1]])
})

test('时间线按原件当地日期分月，同月跨时区不拆组，未知日期始终在末尾', () => {
  const records = [
    { id: 'undated', date: '', created: 1 },
    { id: 'feb', date: '2025-02-01T01:00:00+12:00', created: 2 },
    { id: 'jan', date: '2025-01-31T23:00:00-08:00', created: 3 },
    { id: 'feb2', date: '2025-02-02', created: 4 },
    { id: 'missing', created: 5 },
  ]
  const sorted = desc => sortedRecords(records, { by: 'date', desc }, true)
  const grouped = list => timelineGroups(list).map(({ month, items }) => [month, ...items.map(item => item.id)])
  assert.deepEqual(grouped(sorted(true)), [['2025-02', 'feb2', 'feb'], ['2025-01', 'jan'], ['', 'missing', 'undated']])
  assert.deepEqual(grouped(sorted(false)), [['2025-01', 'jan'], ['2025-02', 'feb', 'feb2'], ['', 'missing', 'undated']])
  assert.deepEqual(grouped(sorted(true).slice(1, 2)), [['2025-02', 'feb']])
  assert.deepEqual(records.map(yearOf), ['-', '2025', '2025', '2025', '-'])
  assert.deepEqual(timelineGroups([]), [])
})

test('无法识别的时间不会使月份格式化失败，也不会拆开日期待补组', () => {
  const items = [null, 'unknown', '2025-13-09', '2026-01-02T08:00:00Z', 0].map((date, created) => ({ date, created }))
  assert.deepEqual(items.map(dateOf), ['', '', '', '2026-01-02', ''])
  const groups = timelineGroups(sortedRecords(items, { by: 'date', desc: false }, true))
  assert.deepEqual(groups.map(group => [group.month, group.items.length]), [['2026-01', 1], ['', 4]])
})

test('对照表保留时间戳和字符串排序，空字段置后且不改原件顺序', () => {
  const records = [
    { id: 'a', author: 'Z', date: '2025-02-01T01:00:00+12:00', created: 1 },
    { id: 'b', author: '', date: '2025-01-31T23:00:00-08:00', created: 2 },
    { id: 'c', author: 'A', created: 3 },
  ]
  const order = (by, desc) => sortedRecords(records, { by, desc }).map(r => r.id)
  assert.deepEqual(order('date', true), ['b', 'a', 'c'])
  assert.deepEqual(order('author', true), ['a', 'c', 'b'])
  assert.deepEqual(order('author', false), ['c', 'a', 'b'])
  assert.deepEqual(records.map(r => r.id), ['a', 'b', 'c'])
})

test('跨组件定位识别自定义类型，不会让表格跳回自己', () => {
  const table = { type: 'table' }, cards = { type: 'custom', component: { kind: 'cards' } }, timeline = { type: 'timeline' }
  const widgets = [table, cards, { type: 'notes' }, timeline, { type: 'timeline' }]
  assert.deepEqual(linkedWidgets(table, [table]), [])
  assert.deepEqual(linkedWidgets(cards, widgets), [timeline, table])
  assert.deepEqual(linkedWidgets(timeline, widgets), [cards, table])
  assert.deepEqual(linkedWidgets(table, widgets), [cards, timeline])
})

const initial = { page: 0, pages: 6, limit: 6, selected: 'r', selectedPage: 3, filter: '', filterKey: '', facet: '', sort: 'date' }

test('选中或跳转会定位到目标页，翻页和取消选中不会被拉回', () => {
  assert.equal(recordPage(initial), 3)
  const active = { ...initial, page: 3 }, turned = { ...active, page: 4 }
  assert.equal(recordPage(turned, active, { manual: true }), 4)
  assert.equal(recordPage(turned, turned), 4)
  assert.equal(recordPage(turned, turned, { jump: true }), 3)
  assert.equal(recordPage({ ...turned, selected: 'other', selectedPage: 1 }, turned), 1)
  assert.equal(recordPage({ ...turned, selected: null, selectedPage: -1 }, turned), 4)
  assert.equal(recordPage({ ...active, selectedPage: 4 }, active), 4)
})

test('筛选与排序优先保留已有选择，否则回到首页，结果缩短时页码不越界', () => {
  const view = { ...initial, page: 4 }
  for (const key of ['filter', 'filterKey', 'facet', 'sort', 'limit']) {
    const changed = { ...view, [key]: key === 'limit' ? 2 : 'other' }
    assert.equal(recordPage(changed, view), 3)
    assert.equal(recordPage({ ...changed, selectedPage: -1 }, view), 0)
  }
  assert.equal(recordPage({ ...view, selectedPage: -1, pages: 2 }, view), 1)
  assert.equal(recordPage({ ...view, selectedPage: -1, pages: 0 }, view), 0)
})
