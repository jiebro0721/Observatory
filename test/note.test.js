import test from 'node:test'
import assert from 'node:assert/strict'
import { arrange, asTemplate, restoreLayout, reviseLayout } from '../server/layout.js'
import { exportLibrary } from '../server/library-transfer.js'
import { cleanNoteReference, cleanNoteStyle, noteLimit, referenceLimit } from '../server/note.js'
import { continueList, formatNote, noteBlocks, noteInline, noteUrl, toggleTask } from '../ui/note-markdown.js'
import { addReferences, droppedReferences, libraryRef, nodeMime, noteDirty, noteState, noteTargets, recordMime } from '../ui/note-state.js'
import { loadDrafts, storeDrafts } from '../ui/view-state.js'

const id = 'a'.repeat(32), widget = { id, type: 'notes', content: '手写笔记' }
const ref = { widgetId: 'path', recordId: 'r1', nodeId: 'n-1', version: 3, field: 'text', start: 0, end: 4 }
const style = { color: 'mint', opacity: 0, references: [ref] }

test('便签实际布局限长，旧笔记兼容，撤销排版保留最新引用，导出模板去除正文和定位', () => {
  const old = { ...widget, title: '笔记', locked: false }
  const p = { layout: { columns: 1, widgets: [old] }, records: [{ id: ref.recordId }], history: [] }
  const edit = patch => arrange(p, { columns: 1, widgets: [{ ...old, ...patch }] }, {})
  assert.deepEqual(edit({}).widgets, [old])
  assert.throws(() => edit({ content: '字'.repeat(20001) }), /20000/)
  assert.throws(() => edit({ noteStyle: { references: [{ ...ref, recordId: 'outside' }] } }), /资料/)
  const content = '字'.repeat(20000)
  const next = edit({ content, noteStyle: style })
  assert.equal(next.widgets[0].content.length, 20000)
  reviseLayout(p, next, '编辑便签', 'user', 1)
  restoreLayout(p, false, true, 2)
  assert.equal(p.layout.widgets[0].content, content)
  assert.deepEqual(p.layout.widgets[0].noteStyle, style)
  const template = { id: 'test', title: '便签模板', layout: asTemplate(p.layout) }
  assert.equal(template.layout.widgets[0].content, '')
  assert.deepEqual(template.layout.widgets[0].noteStyle, { color: 'mint', opacity: 0 })
  const bundle = exportLibrary({ components: [], templates: [template] })
  assert.doesNotMatch(JSON.stringify(bundle), /字|recordId|widgetId|nodeId|references|content/)
  assert.deepEqual(bundle.templates[0].layout.widgets[0].noteStyle, { color: 'mint', opacity: 0 })
})

test('便签样式按字段重建，定位精确到版本和片段，模板反复清洗只保留颜色与不透明度', () => {
  const input = { ...style, colorCss: '私有样式', references: [ref, { ...ref, token: '私有引用', url: '私有原件' }] }
  const before = structuredClone(input)
  assert.deepEqual(cleanNoteStyle(input), style)
  assert.deepEqual(input, before)
  assert.deepEqual(cleanNoteStyle(cleanNoteStyle(input, true), true), { color: 'mint', opacity: 0 })
  assert.equal(cleanNoteStyle({ references: [ref] }, true), undefined)
  assert.equal(cleanNoteStyle(undefined), undefined)
  assert.equal(cleanNoteStyle(null), undefined)
  assert.equal(cleanNoteStyle({ color: 'gold', opacity: 100 }).opacity, 100)
  assert.deepEqual(cleanNoteReference({ widgetId: 'w', nodeId: 'n', side: true, body: '私有内容' }), { widgetId: 'w', nodeId: 'n', side: true })
  assert.equal(cleanNoteReference({ widgetId: 'library', recordId: 'r', field: 'values.a-b' }).field, 'values.a-b')
})

test('便签拒绝非法颜色、透明度、引用位置、数组和超量引用', () => {
  for (const value of [true, [], { color: 'red;background:url()' }, { opacity: -1 }, { opacity: 101 }, { opacity: '0' },
    { opacity: 0.5 }, { references: 'a' }, { references: Array(referenceLimit + 1).fill(ref) }]) {
    assert.throws(() => cleanNoteStyle(value))
  }
  for (const invalid of [{}, { widgetId: 'w' }, { widgetId: 'w', nodeId: 'node', version: 1 }, { ...ref, field: 'secret' },
    { ...ref, end: 0 }, { ...ref, start: -1 }, { ...ref, end: undefined }, { ...ref, version: 0 }, { ...ref, field: 'url' },
    { ...ref, widgetId: '../file' }, { ...ref, recordId: [] }, { ...ref, nodeId: 'a'.repeat(129) }, { ...ref, side: 1 }]) {
    assert.throws(() => cleanNoteStyle({ references: [invalid] }), /引用/)
  }
})

test('v1 纯文本草稿可回读，新的配色和引用草稿不会丢失或覆盖其他窗口的正文', () => {
  const old = { value: '未完成的草稿', base: widget.content, revision: 1 }
  const current = noteState({ ...widget, noteStyle: style }, old, 2)
  assert.equal(current.draft.revision, 2)
  assert.equal(current.draft.value, old.value)
  assert.deepEqual(current.draft.noteStyle, style)
  assert.equal(current.conflict, false)
  const draft = { ...noteState(widget, null, 3).draft, noteStyle: style }
  const store = { setItem(key, json) { this[key] = json }, getItem(key) { return this[key] } }
  assert.ok(storeDrafts(store, 'test', { [id]: draft }))
  assert.deepEqual(loadDrafts(store, 'test')[id], draft)
  assert.equal(noteDirty(widget, draft), true)
  assert.equal(noteDirty(undefined, draft), true)
  assert.equal(noteDirty({ ...widget, noteStyle: style }, draft), false)
  const incoming = noteState({ ...widget, content: '新版' }, draft, 4)
  assert.equal(incoming.draft.value, '新版')
  assert.equal(incoming.conflict, false)
  assert.deepEqual(incoming.draft.noteStyle, style)
  const recovered = noteState(widget, { ...old, noteStyle: { references: [{}] } })
  assert.equal(recovered.draft.value, old.value)
  assert.deepEqual(recovered.draft.noteStyle.references, [])
})

test('正文和样式冲突均保留原基线，允许对照后重新确认，未改字段跟进新版', () => {
  const draft = { ...noteState(widget).draft, value: '本地', noteStyle: style }
  const newer = { ...widget, content: '远端', noteStyle: { ...style, color: 'accent', opacity: 76 } }
  const incoming = noteState(newer, draft, 3)
  assert.equal(incoming.conflict, true)
  assert.equal(incoming.draft.base, '手写笔记')
  assert.equal(incoming.draft.value, '本地')
  assert.equal(incoming.draft.noteStyle.color, 'mint')
  assert.equal(noteState(newer, { ...incoming.draft, base: newer.content }, 3).conflict, true)
  assert.equal(noteState(newer, { ...incoming.draft, base: newer.content, baseStyle: incoming.style }, 3).conflict, false)
  assert.equal(noteState({ ...widget, content: '本地', noteStyle: style }, draft).dirty, false)
  assert.equal(noteState(widget, null).dirty, false)
  assert.equal(noteLimit, 20000)
})

test('便签资料和节点引用保留实例、版本、独立侧栏位置，旧时间线只投影绑定的资料', () => {
  const records = [{ id: 'r1', title: '月相', version: 3 }, { id: 'r2', title: '旧版本' }]
  const project = { id: 'project', records, layout: { sideIndependent: true, widgets: [widget,
    { id: 'timeline', type: 'timeline', excluded: ['r2'] },
    { id: 'path', type: 'path', path: { nodes: [{ id: 'n-1', recordIds: ['r1'] }] },
      side: { path: { nodes: [{ id: 'n-1', label: '侧栏' }] } } }] } }
  const before = structuredClone(project), targets = noteTargets(project)
  assert.equal(targets.nodes.get('timeline:tl-r1').label, '月相')
  assert.equal(targets.nodes.has('timeline:tl-r2'), false)
  assert.equal(targets.nodes.get('path:n-1').label, '月相')
  assert.equal(targets.nodes.get('side:path:n-1').label, '侧栏')
  const drop = (type, item) => droppedReferences({ types: [type], getData: key => key === type ? JSON.stringify(item) : '' })
  const node = { widgetId: 'path', nodeId: 'n-1', side: true }
  const rows = drop(recordMime, ['r1', 'r1', 'r2', 'outside'])
  const selection = [...rows, ...drop(nodeMime, node), { ...ref, text: '私有内容' }, { ...ref, project: 'other' }]
  const refs = addReferences([], selection, targets)
  assert.deepEqual(refs, [libraryRef(records[0]), libraryRef(records[1]), node, ref])
  assert.deepEqual(addReferences(refs, [node, ref], targets), refs)
  assert.deepEqual(project, before)
  assert.throws(() => addReferences([], [{ ...ref, project: 'other' }], targets), /引用/)
  assert.throws(() => addReferences([], [{ ...node, nodeId: 'missing' }], targets), /引用/)
  assert.deepEqual(droppedReferences({ getData: () => 'bad' }), [])
})

test('Markdown 识别标题、段落、列表、待办、引用、代码和带转义分隔符的表格', () => {
  const source = ['## 进度', '第一行', '第二行', '- [ ] 任务', '- [X] 完成', '* 普通项', '1. 复核', '2. 整理',
    '> 第一条', '> 第二条', '```js', '<div>', '- [ ] 保留原文', '```', '| 产品 | 价格 |', '| :--- | ---: |', '| A\\|B | 12 |'].join('\r\n')
  const blocks = noteBlocks(source)
  assert.deepEqual(blocks.map(block => block.type), ['heading', 'paragraph', 'ul', 'ol', 'quote', 'code', 'table'])
  assert.equal(blocks[0].level, 2)
  assert.equal(blocks[1].text, '第一行\n第二行')
  assert.deepEqual(blocks[2].items.map(item => item.checked), [false, true, undefined])
  assert.equal(blocks[3].items[1].number, 2)
  assert.equal(blocks[4].text, '第一条\n第二条')
  assert.equal(blocks[5].text, '<div>\n- [ ] 保留原文')
  assert.equal(noteInline(blocks[6].body[0][0]).join(''), 'A|B')
  assert.equal(toggleTask(source, blocks[2].items[0].line), source.replace('[ ] 任务', '[x] 任务'))
  assert.equal(toggleTask(source, 4), source.replace('[X]', '[ ]'))
  assert.equal(toggleTask(source, 0), source)
  assert.equal(noteBlocks('没有结束标记\n```\n**原文**')[1].text, '**原文**')
})

test('Markdown 行内加粗、高亮、行内代码、链接、图片与原样 HTML，限制外部目标', () => {
  const tokens = noteInline('**加粗==重点==**`<b>`[原文](https://example.org/a_(1))![示意图](https://example.com/img)')
  assert.deepEqual(tokens.map(x => x.type), ['strong', 'code', 'link', 'image'])
  assert.deepEqual(tokens[0].children[1], { type: 'mark', children: ['重点'] })
  assert.equal(tokens[1].text, '<b>')
  assert.equal(tokens[2].href, 'https://example.org/a_(1)')
  assert.equal(tokens[3].host, 'example.com')
  for (const bad of ['javascript:alert(1)', 'file:///x', 'data:text/html,x', 'https://user:pass@example.com/', '//outside', 'http:\\bad', '/path']) {
    assert.equal(noteUrl(bad), null)
    const raw = `<i>a</i>![图片](${bad})`
    assert.equal(noteInline(raw).join(''), raw)
  }
  assert.equal(noteInline('['.repeat(noteLimit)).join('').length, noteLimit)
  assert.equal(noteBlocks('旧笔记\u2028未改写')[0].text, '旧笔记\u2028未改写')
})

test('格式按钮保留选区，回车按类型续写或退出列表，代码块内按原文换行', () => {
  const marked = formatNote('正文', 0, 2, 'bold')
  assert.deepEqual(marked, { value: '**正文**', start: 2, end: 4 })
  assert.equal(formatNote(marked.value, marked.start, marked.end, 'bold').value, '正文')
  assert.equal(formatNote('A\nB\nC', 0, 4, 'ordered').value, '1. A\n2. B\nC')
  assert.equal(formatNote('A\nB', 0, 3, 'code').value, '```\nA\nB\n```')
  assert.equal(noteBlocks(formatNote('', 0, 0, 'table').value)[0].type, 'table')
  const table = noteBlocks(formatNote('A|B\nC\nD', 0, 7, 'table').value)[0]
  assert.deepEqual(table.body, [['C', ''], ['D', '']])
  const bold = formatNote('A\n\nB', 0, 4, 'bold')
  assert.equal(bold.value, '**A**\n\n**B**')
  assert.equal(formatNote(bold.value, bold.start, bold.end, 'bold').value, 'A\n\nB')
  const link = formatNote('链接', 0, 2, 'link')
  assert.equal(link.value.slice(link.start, link.end), 'https://')
  const url = 'https://example.org/x'
  const image = formatNote(url, 0, url.length, 'image')
  assert.equal(image.value.slice(image.start, image.end), '图片说明')
  assert.equal(noteInline(image.value)[0].type, 'image')
  const next = source => continueList(source, source.length)?.value
  assert.equal(next('  - [X] 完成'), '  - [X] 完成\n  - [ ] ')
  assert.equal(next('8. 内容'), '8. 内容\n9. ')
  assert.equal(next('- '), '')
  assert.equal(next('```\n- 保留'), undefined)
  assert.equal(next('普通文字'), undefined)
})

test('多行加粗和高亮保留标题、引用、缩进、空行、待办勾选与原始换行', () => {
  const raw = '## 进展\r\n  - [X] 交稿\r\n  - [ ] 审查\r\n\r\n> 提醒\r\n8. 复核'
  for (const [action, mark] of [['bold', '**'], ['mark', '==']]) {
    const formatted = formatNote(raw, 0, raw.length, action)
    assert.equal(formatted.value, raw.replace(/交稿|审查|进展|提醒|复核/g, text => mark + text + mark))
    const blocks = noteBlocks(formatted.value)
    assert.deepEqual(blocks.map(b => b.type), ['heading', 'ul', 'quote', 'ol'])
    assert.deepEqual(blocks[1].items.map(i => i.checked), [true, false])
    assert.equal(formatNote(formatted.value, formatted.start, formatted.end, action).value, raw)
  }
  assert.equal(formatNote('**甲**\n乙', 0, 7, 'bold').value, '**甲**\n**乙**')
  assert.equal(formatNote('**正文**', 0, 6, 'bold').value, '正文')
  assert.equal(formatNote('- [x] 完成', 0, 8, 'bold').value, '- [x] **完成**')
})

test('列表切换替换已有标记且不重复编号，单行光标跟随原文，空行不被填充', () => {
  const apply = (text, tool) => formatNote(text, 0, text.length, tool).value
  assert.equal(apply('  * 计划\n\n  * 去向', 'ordered'), '  1. 计划\n\n  2. 去向')
  assert.equal(apply('6. 计划\n7. 去向', 'ordered'), '计划\n去向')
  assert.equal(apply('- [x] 已办\n待办', 'task'), '- [x] 已办\n- [ ] 待办')
  assert.equal(apply('- [x] 已办\n- [ ] 待办', 'ordered'), '1. [x] 已办\n2. [ ] 待办')
  assert.equal(apply('1. [x] 已办\n2. [ ] 待办', 'ordered'), '[x] 已办\n[ ] 待办')
  assert.deepEqual(formatNote('  12) 记录', 7, 7, 'bullet'), { value: '  - 记录', start: 5, end: 5 })
  assert.deepEqual(formatNote('  - 记录', 5, 5, 'bullet'), { value: '  记录', start: 3, end: 3 })
  assert.equal(apply('', 'task'), '- [ ] ')
})
