import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { projectedPosition, starterLayout } from '../server/board-layout.js'
import { arrange, reviseLayout } from '../server/layout.js'
import { applyRecords } from '../server/records.js'
import { Workbench } from '../server/workbench.js'

function fixture(t) {
  const parent = resolve(tmpdir())
  const dir = mkdtempSync(join(parent, 'observatory-workbench-'))
  const root = join(dir, '测试工程库')
  const handles = []
  let now = 1000
  function open(path = root) {
    const desk = new Workbench(path, () => ++now)
    handles.push(desk)
    return desk
  }
  t.after(() => {
    for (const desk of handles) desk.close()
    assert.equal(dirname(dir), parent)
    rmSync(dir, { recursive: true, maxRetries: 3 })
  })
  const desk = open()
  const edit = (p, action, data) => desk.action({ action, project: p.id, revision: p.revision, ...data })
  const layout = (p, widgets, columns = p.layout.columns) => edit(p, 'layout', { layout: { columns, widgets } })
  const library = (lib, action, data) => desk.action({ action, libraryRevision: lib.revision, ...data })
  return { desk, edit, layout, library, root, dir, open }
}

const card = {
  title: '摘录卡', kind: 'cards', fields: ['title', 'text', 'url'], density: 'compact', accent: true, limit: 5,
}

test('首页只缓存小型缩览，按提交更新，异窗提交后失效且调用者不能修改缓存', t => {
  const {desk,edit,open} = fixture(t), catalog = desk.catalog
  const a = desk.create({title:'A'}), b = desk.create({title:'B'})
  let reads = 0
  const summarize = p => { reads++; return {title:p.title,details:{revision:p.revision}} }
  const all = ()=>catalog.previews(summarize)
  all()[0].details.revision=50
  assert.equal(all()[0].details.revision,1)
  assert.equal(reads,2)
  catalog.bind('test',a.id)
  const update=edit(b,'settings',{title:'B1'})
  assert.throws(()=>edit(b,'settings',{title:'冲突'}))
  assert.equal(all()[1].title,'B1')
  assert.equal(reads,3)
  const other=open()
  other.action({action:'settings',project:a.id,revision:a.revision,title:'A1'})
  edit(update,'settings',{title:'B2'})
  assert.deepEqual(all().map(p=>p.title),['A1','B2'])
  assert.equal(reads,5)
})

test('视图缓存按页面和会话区分，未修改时不重复读取正文，异窗修改后更新关联与缩览', t => {
  const { desk, edit, open } = fixture(t)
  const goal='🌙'.repeat(50),p=desk.create({goal}),sid='local-sidepanel'
  assert.equal(p.title,'🌙'.repeat(42))
  const other=open()
  const home=desk.action({action:'view'})
  assert.deepEqual(home.projects[0].widgetTitles,p.layout.widgets.map(w=>w.title))
  assert.equal(home.projects[0].columns,p.layout.columns)
  const main=desk.readView({token:home.token,project:p.id})
  assert.equal(main.project.id,p.id)
  const get=token=>desk.action({action:'view',project:p.id,sessionId:sid,token})
  const side=get(main.token)
  assert.equal(side.binding,null)
  const original=desk.details
  desk.details=()=>assert.fail('缓存命中不应读取工程')
  assert.deepEqual(get(side.token),{unchanged:true,token:side.token})
  desk.details=original
  other.bind(sid,p.id)
  const linked=get(side.token)
  assert.equal(linked.binding.id,p.id)
  const next=edit(p,'record',{item:{title:'初次手记',channel:'手记'}})
  other.action({action:'settings',project:p.id,revision:next.revision,title:'观察日记'})
  assert.equal(get(linked.token).binding.title,'观察日记')
  const preview=desk.readView({token:home.token}).projects[0]
  assert.equal(preview.latest,'初次手记');assert.equal(preview.channel,'手记')
  const first=desk.start(p.id,sid,'A'),second=desk.start(p.id,sid,'B')
  desk.fail(p.id,second.id,'测试')
  assert.equal(desk.overview().projects[0].status,'running')
  desk.fail(p.id,first.id,'测试')
  assert.equal(desk.overview().projects[0].status,'failed')
  const view=get()
  edit(view.project,'archive')
  assert.equal(get(view.token).binding,null)
})

test('从空白画布手动录入、修订、收藏和置顶，不创建对话、工作区或任务', t => {
  const { desk, edit, root } = fixture(t)
  assert.throws(() => desk.action({ action: 'create', title: '  ' }))
  let p = desk.action({ action: 'create', title: '手动摘抄', template: 'blank' })
  assert.equal(p.goal, p.title)
  assert.equal(p.layout.widgets.length, 0)
  assert.equal(p.records.length, 0)
  p = edit(p, 'widget.add', { type: 'cards' })
  p = edit(p, 'widget.add', { type: 'notes', before: p.layout.widgets[0].id })
  assert.deepEqual(p.layout.widgets.map(w => w.type), ['notes', 'cards'])
  p = edit(p, 'record', { item: { title: '初稿', text: '第 3 页' } })
  const id = p.records[0].id
  p = edit(p, 'record', { item: { id, title: '修订稿', text: '第 4 页' } })
  p = edit(p, 'star', { record: id })
  p = edit(p, 'settings', { group: '讲义' })
  p = edit(p, 'pin')
  const other = desk.action({ action: 'create', origin: 'home', goal: '另一目标\n尚未发送' })
  assert.equal(other.title, '另一目标')
  assert.deepEqual(other.layout.widgets.map(w => w.type), ['cards', 'timeline', 'overview'])
  assert.ok(other.allowed.includes('overview'))
  const [preview] = desk.action({ action: 'home' }).projects
  assert.equal(preview.id, p.id)
  assert.equal(preview.group, '讲义')
  assert.equal(preview.count, 1)
  assert.equal(preview.latest, '修订稿')
  const { project, sessions } = desk.action({ action: 'project', project: p.id })
  assert.equal(project.records[0].text, '第 4 页')
  assert.ok(project.records[0].star && project.records[0].manual)
  assert.deepEqual(sessions, [])
  assert.deepEqual(project.runs, [])
  assert.equal(project.routine, null)
  assert.equal(existsSync(join(root, '观测站')), false)
})

test('两个窗口保存时按工程和个人库分别检查版本，旧排版也不能保存为模板', t => {
  const { desk, edit, library, open } = fixture(t)
  const p = desk.create({ title: '多窗口' })
  const other = open()
  const first = other.action({ action: 'widget.add', project: p.id, revision: p.revision, type: 'notes' })
  const stale = desk.overview().library
  const fresh = other.action({ action: 'preferences', libraryRevision: stale.revision, view: 'list' })
  assert.throws(() => edit(p, 'settings', { title: '迟交的修改' }))
  assert.throws(() => edit(p, 'undo'))
  assert.throws(() => edit(p, 'template.save', { libraryRevision: fresh.revision, title: '旧版' }))
  assert.throws(() => library(stale, 'component.save', { component: card }))
  assert.deepEqual(desk.get(p.id), first)
  assert.deepEqual(desk.overview().library, fresh)
  const saved = edit(first, 'template.save', { libraryRevision: fresh.revision, title: '新版' })
  assert.equal(saved.templates[0].title, '新版')
  assert.equal(edit(first, 'settings', { title: '确认后的修改' }).title, '确认后的修改')
})

test('已有工程手动应用内置默认，无需个人库版本，预留手记并支持整次撤销重做', t => {
  const { desk, edit, layout } = fixture(t)
  const blank=desk.create({title:'旧工作台',template:'blank'})
  const limited=edit(blank,'settings',{allowed:['cards','timeline']})
  const p=layout(limited,[{type:'notes',content:'手写'},{type:'table'}])
  const apply={template:'default',mode:'replace'}
  const next=edit(p,'template.apply',apply)
  const [hand,...added]=next.layout.widgets
  assert.deepEqual(hand,p.layout.widgets[0])
  assert.deepEqual(next.allowed,p.allowed)
  assert.deepEqual(added.map(w=>w.type),starterLayout().widgets.map(w=>w.type))
  assert.equal(projectedPosition(next.layout,added[0],1).y,436)
  assert.equal(next.history.length,p.history.length+1)
  assert.equal(desk.library().templates.length,0)
  assert.throws(()=>edit(p,'template.apply',apply),/工程已更新/)
  const restored=edit(next,'undo')
  assert.deepEqual(restored.layout,p.layout)
  assert.deepEqual(edit(restored,'redo').layout,next.layout)
})

test('组件定义只接收有效字段，旧实例保留安装时快照，新实例使用新版', t => {
  const { desk, edit, layout, library } = fixture(t)
  let lib = desk.overview().library
  for (const patch of [{ kind: 'unknown' }, { fields: ['title'] }, { fields: ['title', 'url', 'url'] },
    { fields: ['title', 'url', 'unknown'] }, { limit: 0 }, { id: '已移除' }]) {
    assert.throws(() => library(lib, 'component.save', { component: { ...card, ...patch } }))
  }
  lib = library(lib, 'component.save', { component: { ...card, content: '额外数据', version: 99 } })
  const [v1] = lib.components
  assert.equal(v1.content, undefined)
  assert.notEqual(v1.version, 99)
  let p = desk.create({ title: '组件版本', template: 'blank' })
  p = layout(p, [{ type: v1.id, component: { title: '客户端快照' } }])
  assert.deepEqual(p.layout.widgets[0].component, v1)
  assert.ok(!p.allowed.includes(v1.id))
  lib = library(lib, 'component.save', { component: { ...v1, title: '新版', limit: 3 } })
  const [v2] = lib.components
  assert.equal(v2.id, v1.id)
  assert.ok(v2.version > v1.version)
  assert.throws(()=>library(lib,'component.save',{component:{...v1,title:'已刷新但编辑器仍是旧版'}}),/另存/)
  assert.equal(desk.overview().library.components[0].version,v2.version)
  assert.equal(v2.limit, 3)
  const [old] = p.layout.widgets
  p = layout(p, [{ ...old, component: v2 }, { type: v1.id, component: v1 }])
  assert.deepEqual(p.layout.widgets.map(w => w.component), [v1, v2])
  for (const widgets of [[old, old], [{ ...old, type: 'table' }], [{ id: '不存在' }]]) {
    assert.throws(() => layout(p, widgets))
  }
  library(lib, 'library.remove', { kind: 'component', id: v1.id })
  assert.throws(() => edit(p, 'widget.add', { type: v1.id }))
  assert.deepEqual(desk.get(p.id), p)
})

test('模板可离开原组件独立复用，保留样式但隔离内容、锁、会话与额外授权', t => {
  const { desk, edit, layout, library } = fixture(t)
  let lib = library(desk.overview().library, 'component.save', { component: card })
  const [component] = lib.components
  let p = desk.create({ title: '原工程', template: 'blank', limits: { 课堂: 2 } })
  p = edit(p, 'settings', { instructions: '原工程要求', allowed: [component.id] })
  p = layout(p, [{ type: 'notes' }, { type: component.id }], 1)
  const [note, custom] = p.layout.widgets
  p = layout(p, [{ ...note, content: '原工程手记', locked: true }, custom])
  p = edit(p, 'record', { item: { text: '原工程摘录' } })
  desk.bind('原工程对话', p.id)
  desk.start(p.id, '原工程对话', '原工程任务')
  lib = edit(desk.get(p.id), 'template.save', { libraryRevision: lib.revision, title: '讲义' })
  const [template] = lib.templates
  assert.doesNotMatch(JSON.stringify(template), /原工程/)
  lib = library(lib, 'library.remove', { kind: 'component', id: component.id })
  const copy = desk.create({ title: '复用', template: template.id })
  const sibling = desk.create({ title: '再次复用', template: template.id })
  assert.equal(copy.layout.columns, 1)
  assert.deepEqual(copy.layout.widgets.map(w => w.type), ['notes', component.id])
  assert.deepEqual(copy.layout.widgets[1].component, component)
  assert.ok(!copy.layout.widgets[0].content && !copy.layout.widgets[0].locked)
  const ids = [p, copy, sibling].flatMap(x => x.layout.widgets.map(w => w.id))
  assert.equal(new Set(ids).size, ids.length)
  assert.ok(!copy.allowed.includes(component.id))
  assert.deepEqual(copy.records, [])
  assert.deepEqual(copy.runs, [])
  assert.deepEqual(copy.history, [])
  assert.deepEqual(copy.limits, {})
  assert.equal(copy.instructions, '')
  assert.deepEqual(desk.details(copy.id).sessions, [])
  library(lib, 'library.remove', { kind: 'template', id: template.id })
  assert.throws(() => desk.create({ title: '失效模板', template: template.id }))
  assert.deepEqual(desk.get(copy.id).layout, copy.layout)
})

test('锁定位置、撤回授权和保护手记分别生效，用户仍能调整未授权组件', t => {
  const { desk, edit, layout } = fixture(t)
  let p = desk.create({ title: '排版许可' })
  p = edit(p, 'widget.add', { type: 'notes' })
  const [cards, timeline, , notes] = p.layout.widgets
  p = layout(p, [{ ...cards, locked: true }, timeline, { ...notes, content: '自己写的' }])
  assert.throws(() => edit(p, 'settings', { allowed: ['已移除的组件'] }))
  p = edit(p, 'settings', { allowed: ['cards', 'notes', 'table'] })
  const [fixed, denied, hand] = p.layout.widgets
  const lib = desk.overview().library
  const agent = (widgets, columns = p.layout.columns) => arrange(p, { widgets, columns }, lib, true)
  assert.throws(() => agent([hand, denied, fixed]))
  assert.throws(() => agent([fixed, hand, denied]))
  assert.throws(() => agent([fixed, denied]))
  assert.throws(() => agent([fixed, denied, hand, { type: 'timeline' }]))
  assert.throws(() => agent([fixed, denied, hand], p.layout.columns === 1 ? 2 : 1))
  assert.throws(() => layout(p, [hand, denied, fixed]))
  const next = agent([{ id: fixed.id, locked: false }, { id: denied.id, title: '改名' },
    { type: 'table' }, { id: hand.id, content: '改写' }])
  assert.deepEqual(next.widgets.slice(0, 2), [fixed, denied])
  assert.equal(next.widgets[2].type, 'table')
  assert.deepEqual(next.widgets[3], hand)
  assert.deepEqual(desk.get(p.id), p)
  p = layout(p, [fixed, hand, denied])
  assert.equal(p.layout.widgets[2].id, denied.id)
  assert.ok(!p.allowed.includes(denied.type))
})

test('自动改版记录原因，撤销只回退布局，改版后新增的资料仍在', t => {
  const { desk, edit } = fixture(t)
  let p = desk.create({ title: '撤销排版' })
  const original = structuredClone(p.layout)
  const next = arrange(p, { columns: 1, widgets: [...p.layout.widgets].reverse() }, desk.overview().library, true)
  reviseLayout(p, next, '优先显示时间线', 'agent', desk.now())
  p = desk.save(p)
  assert.equal(p.history[0].reason, '优先显示时间线')
  assert.equal(p.history[0].by, 'agent')
  p = edit(p, 'record', { item: { text: '改版后新增的材料' } })
  const restored = edit(p, 'undo')
  assert.deepEqual(restored.layout, original)
  assert.deepEqual(restored.records, p.records)
  assert.throws(() => edit(restored, 'undo'))
})

test('用户一次新增笔记可同时写入原文和锁定状态，自动排版不能代写或加锁', t => {
  const { desk, layout } = fixture(t)
  const p = desk.create({ title: '一次保存', template: 'blank' })
  const note = { type: 'notes', title: '讲义', content: '  按原格式写入\n', locked: true }
  const saved = layout(p, [note])
  const [added] = saved.layout.widgets
  assert.equal(added.content, note.content)
  assert.equal(added.title, note.title)
  assert.equal(added.locked, true)
  assert.throws(() => layout(saved, [added, { ...note, locked: '否' }]))
  assert.throws(() => layout(saved, [added, { ...note, content: 123 }]))
  const next = arrange(saved, { columns: saved.layout.columns, widgets: [added, note] }, desk.overview().library, true)
  assert.ok(!next.widgets[1].content && !next.widgets[1].locked)
  assert.deepEqual(desk.get(p.id), saved)
})

test('连续撤销到新增笔记之前，仍保留最新手写原文及换行缩进', t => {
  const { desk, edit, layout } = fixture(t)
  let p = desk.create({ title: '手写原文', template: 'blank' })
  p = edit(p, 'widget.add', { type: 'notes' })
  const [note] = p.layout.widgets
  const content = '  第一段\n    公式\n\n第二段\n'
  p = layout(p, [{ ...note, content: '初稿' }])
  p = layout(p, [{ type: 'table' }, { ...note, content }])
  assert.equal(p.layout.widgets[1].content, content)
  const steps = p.history.length
  assert.ok(steps > 0)
  for (let i = 0; i < steps; i++) {
    p = edit(p, 'undo')
    assert.equal(p.layout.widgets.find(w => w.id === note.id)?.content, content)
  }
  assert.equal(p.layout.widgets.length, 1)
  assert.equal(desk.get(p.id).layout.widgets[0].content, content)
})

test('同名工程按编号切换，预览不改绑定，归档仅解绑本工程并结束未完成轮次', t => {
  const { desk, edit } = fixture(t)
  const a = desk.create({ title: '同名' })
  const b = desk.create({ title: '同名' })
  assert.throws(() => desk.resolve('同名'))
  assert.equal(desk.resolve(a.code.toLowerCase()).id, a.id)
  assert.equal(desk.resolve(b.id).id, b.id)
  desk.action({ action: 'bind', sessionId: '甲', project: a.id })
  desk.bind('乙', a.id)
  desk.bind('丙', b.id)
  desk.action({ action: 'project', project: b.id })
  assert.equal(desk.action({ action: 'binding', sessionId: '甲' }).id, a.id)
  assert.throws(() => desk.start(b.id, '甲'))
  assert.throws(() => desk.start(a.id, '未绑定'))
  const failed = desk.start(a.id, '甲')
  desk.fail(a.id, failed.id, '未取得资料')
  const active = desk.start(a.id, '乙')
  const saved = edit(desk.get(a.id), 'record', { item: { text: '归档前的摘录' } })
  const archived = edit(saved, 'archive')
  assert.equal(archived.runs.find(r => r.id === active.id).status, 'cancelled')
  assert.equal(archived.runs.find(r => r.id === failed.id).status, 'failed')
  assert.equal(desk.current('甲'), null)
  assert.equal(desk.current('乙'), null)
  assert.equal(desk.current('丙').id, b.id)
  assert.equal(desk.resolve('同名').id, b.id)
  assert.throws(() => desk.resolve(a.code))
  assert.throws(() => desk.bind('丙', a.id))
  assert.throws(() => desk.catalog.bind('丙', a.id))
  assert.equal(desk.current('丙').id, b.id)
  assert.throws(() => edit(archived, 'settings', { title: '归档时改名' }))
  const restored = edit(archived, 'archive')
  assert.equal(restored.archived, false)
  assert.deepEqual(restored.records, saved.records)
  assert.deepEqual(desk.details(a.id).sessions, [])
  desk.bind('丙', a.id)
  assert.equal(desk.current('丙').id, a.id)
  assert.deepEqual(desk.details(b.id).sessions, [])
})

test('归档遇到解绑失败时整个操作回滚，重开后保留会话和未结束轮次', t => {
  const { desk, edit, open, root } = fixture(t)
  const p = desk.create({ title: '归档失败' })
  desk.bind('甲', p.id)
  desk.bind('乙', p.id)
  desk.start(p.id, '甲')
  const before = desk.get(p.id)
  const db = new DatabaseSync(join(root, 'catalog.sqlite'))
  try {
    db.exec(`CREATE TRIGGER fail_unbind BEFORE DELETE ON bindings BEGIN
      SELECT RAISE(ABORT, '模拟解绑失败'); END`)
  } finally { db.close() }
  assert.throws(() => edit(before, 'archive'), /模拟解绑失败/)
  const reopened = open()
  assert.deepEqual(reopened.current('甲'), before)
  assert.deepEqual(reopened.current('乙'), before)
})

test('专用会话不出现在普通列表中，不能被其他工程占用，解除任务后才能归档', t => {
  const { desk, edit } = fixture(t)
  const a = desk.create({ title: '有任务' })
  const b = desk.create({ title: '普通' })
  desk.bind('手动', a.id)
  desk.bind('另一对话', b.id)
  assert.throws(() => desk.setRoutine(a.id, { id: '任务', sessionId: '另一对话' }))
  const linked = desk.setRoutine(a.id, { id: '任务', sessionId: '专用', active: true })
  assert.equal(desk.current('专用').id, a.id)
  assert.deepEqual(desk.details(a.id).sessions, ['手动'])
  assert.throws(() => desk.bind('专用', b.id))
  assert.throws(() => desk.bind('专用', null))
  assert.throws(() => edit(linked, 'archive'))
  const released = desk.setRoutine(a.id, null)
  assert.equal(desk.current('专用'), null)
  assert.equal(desk.current('手动').id, a.id)
  assert.ok(edit(released, 'archive').archived)
})

test('修改工程上限只影响后续轮次，停止后迟到的失败通知不覆盖状态', t => {
  const { desk, edit } = fixture(t)
  let p = desk.create({ title: '分轮收集', limits: { 课堂: 1 } })
  desk.bind('备课', p.id)
  const items = [1, 2, 3].map(n => ({ channel: '课堂', url: `https://example.org/lesson/${n}` }))
  const first = desk.start(p.id, '备课')
  p = edit(desk.get(p.id), 'settings', { limits: { 课堂: 2 } })
  const report = applyRecords(p, { items, runId: first.id, now: desk.now() })
  assert.equal(report.added, 1)
  assert.equal(report.limited, 2)
  p = edit(desk.save(p), 'run.stop', { runId: first.id })
  desk.fail(p.id, first.id, '迟到的失败通知')
  assert.equal(desk.get(p.id).runs.find(r => r.id === first.id).status, 'cancelled')
  const next = desk.start(p.id, '备课')
  p = desk.get(p.id)
  assert.equal(applyRecords(p, { items: items.slice(1), runId: next.id, now: desk.now() }).added, 2)
  p = desk.save(p)
  assert.equal(desk.overview().projects[0].unread, 3)
  p = edit(p, 'read', { record: p.records[0].id })
  assert.equal(desk.overview().projects[0].unread, 2)
  edit(p, 'read')
  assert.equal(desk.overview().projects[0].unread, 0)
})

test('从工作台备份独立恢复，可按原会话继续编辑和撤销，原工程不受影响', t => {
  const { desk, edit, layout, dir, open } = fixture(t)
  let p = desk.create({ title: '备份恢复', template: 'blank' })
  p = edit(p, 'widget.add', { type: 'notes' })
  p = layout(p, [{ ...p.layout.widgets[0], content: '备份时的笔记', locked: true }])
  p = edit(p, 'widget.add', { type: 'timeline' })
  p = edit(p, 'record', { item: { text: '备份时的资料' } })
  desk.bind('编辑', p.id)
  const backup = desk.action({ action: 'backup' })
  const later = edit(p, 'settings', { title: '备份后改名' })
  desk.bind('编辑', null)
  const folder = join(dir, '恢复校验')
  mkdirSync(folder)
  copyFileSync(backup.path, join(folder, 'catalog.sqlite'))
  const restored = open(folder)
  const current = restored.current('编辑')
  assert.equal(current.title, p.title)
  assert.deepEqual(current.layout, p.layout)
  const undone = restored.action({ action: 'undo', project: current.id, revision: current.revision })
  assert.deepEqual(undone.layout.widgets, [p.layout.widgets[0]])
  assert.deepEqual(undone.records, p.records)
  assert.deepEqual(desk.get(p.id), later)
  assert.equal(desk.current('编辑'), null)
})
