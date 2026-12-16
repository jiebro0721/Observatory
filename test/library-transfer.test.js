import assert from 'node:assert/strict'
import test from 'node:test'
import { asTemplate, definition, firstLayout, uid, widget } from '../server/layout.js'
import { exportLibrary, importLibrary } from '../server/library-transfer.js'

const empty = () => ({revision:9, components:[], templates:[], preferences:{view:'list'}})
function sample(limit = 10, oldLimit = 5) {
  const lib = empty()
  const first = definition({title:'摘录', kind:'cards', fields:['image','title','author','url'],
    density:'compact', accent:true, limit:oldLimit}, null, 10)
  const current = definition({...first, kind:'table', limit}, first, 20)
  lib.components.push(current)
  const layout = asTemplate({columns:2, widgets:[widget('notes', lib), widget(first.id, {components:[first]}),
    widget(current.id, lib), widget('cards', lib)]})
  lib.templates.push({id:uid(), updated:30, title:'阅读面板', layout})
  return lib
}

test('导出按字段重建文件，移除私有内容、本机编号、锁、时间和多余的嵌套属性', () => {
  const lib = sample(), [c] = lib.components, [template] = lib.templates
  const {layout} = template, [note, old, current] = layout.widgets
  Object.assign(lib, {project:'私有工程', sessionId:'私有对话', runs:['私有轮次']})
  Object.assign(c, {extra:'私有字段'})
  Object.assign(template, {instructions:'私有指令', allowed:[c.id]})
  layout.records = [{url:'https://example.test/private'}]
  Object.assign(note, {content:'私有正文', locked:true})
  old.component.extra = '私有快照字段'
  current.content = '私有文本'
  const before = structuredClone(lib), bundle = exportLibrary(lib)
  assert.deepEqual(Object.keys(bundle).sort(), ['components','format','templates','version'])
  assert.equal(bundle.format, 'observatory-library')
  assert.equal(bundle.version, 1)
  const json = JSON.stringify(bundle, null, 2)
  assert.doesNotMatch(json, /私有|example\.test|updated|content|locked|allowed|revision|preferences/)
  for (const id of [c.id, template.id, ...layout.widgets.map(w => w.id)]) assert.ok(!json.includes(id))
  assert.deepEqual(bundle.templates[0].layout.widgets[0], {type:'notes', title:'笔记'})
  assert.deepEqual(bundle, exportLibrary(lib))
  bundle.components[0].fields.reverse()
  bundle.templates[0].layout.widgets[1].component.fields.reverse()
  assert.deepEqual(lib, before)
})

test('预览结果可复现，导入不改入参，当前版本与旧快照共用新编号并各自独立', () => {
  const original = sample(), bundle = JSON.parse(JSON.stringify(exportLibrary(original)))
  const target = empty(), before = structuredClone(bundle)
  const review = importLibrary(target, bundle).report
  const {library, report} = importLibrary(target, bundle)
  assert.deepEqual(review, report)
  assert.deepEqual(report, {added:2, skipped:0, components:{added:1, skipped:0}, templates:{added:1, skipped:0}, conflicts:[]})
  assert.deepEqual(target, empty())
  assert.equal(library.revision, target.revision)
  assert.deepEqual(library.preferences, target.preferences)
  assert.deepEqual(exportLibrary(library), before)
  const [c] = library.components, [template] = library.templates
  const [note, old, current] = template.layout.widgets
  assert.notEqual(c.id, original.components[0].id)
  assert.notEqual(template.id, original.templates[0].id)
  assert.equal(new Set(template.layout.widgets.map(w => w.id)).size, 4)
  assert.equal(note.content, '')
  assert.equal(note.locked, false)
  for (const w of [old, current]) {
    assert.equal(w.type, c.id)
    assert.equal(w.component.id, c.id)
    assert.ok(Number.isFinite(w.component.updated))
  }
  assert.deepEqual([old.component.version, old.component.limit, current.component.version, c.limit], [1,5,2,10])
  assert.deepEqual(current.component, c)
  c.fields.reverse()
  assert.deepEqual(current.component.fields, before.components[0].fields)
  old.component.fields.reverse()
  library.preferences.view = 'grid'
  assert.deepEqual(target, empty())
  assert.deepEqual(bundle, before)
})

test('同名保留原件并顺延副本序号，组件、模板及重映射后的快照均可去重', () => {
  const source = sample(), target = sample(12)
  target.components.push({...target.components[0], id:uid(), title:'摘录 (2)'})
  target.templates[0].layout.columns = 1
  const before = structuredClone(target), bundle = exportLibrary(source)
  const {library, report} = importLibrary(target, bundle)
  assert.deepEqual(target, before)
  assert.deepEqual(library.components.slice(0,2), before.components)
  assert.deepEqual(library.templates[0], before.templates[0])
  assert.deepEqual(report.conflicts, [
    {kind:'component', from:'摘录', to:'摘录 (3)'}, {kind:'template', from:'阅读面板', to:'阅读面板 (2)'},
  ])
  const copy = library.components.at(-1), widgets = library.templates.at(-1).layout.widgets
  assert.notEqual(copy.id, before.components[0].id)
  assert.equal(widgets[1].type, copy.id)
  assert.deepEqual(widgets[2].component, copy)
  assert.equal(widgets[2].title, '摘录')
  assert.doesNotThrow(() => exportLibrary(library))
  const again = importLibrary(library, exportLibrary(sample()))
  assert.deepEqual(again.library, library)
  assert.deepEqual(again.report, {added:0, skipped:2, components:{added:0, skipped:1}, templates:{added:0, skipped:1}, conflicts:[]})
})

test('编辑同名副本后重新导入，只补回原定义，不重建仍然一致的旧模板', () => {
  const bundle = exportLibrary(sample()), target = sample(20)
  target.templates = []
  const {library} = importLibrary(target, bundle)
  const copy = library.components[1]
  library.components[1] = definition({...copy, limit:21}, copy, 40)
  const next = importLibrary(library, bundle)
  assert.deepEqual(next.report.conflicts, [{kind:'component', from:'摘录', to:'摘录 (3)'}])
  assert.deepEqual(next.library.templates, library.templates)
  assert.equal(next.report.templates.skipped, 1)
  assert.equal(next.library.templates[0].layout.widgets[2].component.limit, 10)
  next.library.components.splice(1,1)
  assert.equal(importLibrary(next.library, bundle).report.added, 0)
  assert.doesNotThrow(() => exportLibrary(next.library))
})

test('只导入模板可使用已移除的组件，也不会关联本机恰好同名的定义', () => {
  const lib = sample(), target = sample(18)
  lib.components = []
  target.templates = []
  const bundle = exportLibrary(lib)
  const {library, report} = importLibrary(target, bundle)
  assert.equal(report.added, 1)
  assert.deepEqual(library.components, target.components)
  const [saved] = library.templates, p = firstLayout(saved.id, library)
  const [,old,current] = p.widgets
  assert.notEqual(old.id, saved.layout.widgets[1].id)
  assert.notEqual(old.type, target.components[0].id)
  assert.equal(old.type, current.type)
  assert.equal(current.component.id, current.type)
  assert.deepEqual([old.component.limit, current.component.limit], [5,10])
  library.components[0] = definition({...current.component, limit:25}, library.components[0], 50)
  assert.equal(firstLayout(saved.id, library).widgets[2].component.limit, 10)
  assert.equal(importLibrary(library, bundle).report.added, 0)
})

test('相同的现行定义可以复用，来源不同的同版本历史快照互不污染', () => {
  const target = sample(10, 4), bundle = exportLibrary(sample(10, 3))
  const {library, report} = importLibrary(target, bundle)
  assert.equal(report.components.skipped, 1)
  assert.equal(report.templates.added, 1)
  const [a,b] = library.templates.map(x => x.layout.widgets)
  assert.notEqual(a[1].type, b[1].type)
  assert.equal(a[2].type, b[2].type)
  assert.deepEqual([a[1].component.limit,b[1].component.limit], [4,3])
  const roundTrip = importLibrary(empty(), exportLibrary(library)).library
  assert.deepEqual(exportLibrary(roundTrip), exportLibrary(library))
  assert.deepEqual(importLibrary(roundTrip, bundle).library, roundTrip)
})

test('同一文件内的重名与重复项、保留的名称和含有表情的长名称', () => {
  const source = sample(), target = sample(12), long = '甲'.repeat(43) + '🧭尾尾尾'
  source.templates = []
  const [c] = source.components
  source.components.push({...c, id:uid()}, {...c, id:uid(), title:'摘录 (2)'}, {...c, id:uid(), title:long})
  target.components.push({...target.components[0], id:uid(), title:long})
  const bundle = exportLibrary(source), {library, report} = importLibrary(target, bundle)
  assert.deepEqual([report.added, report.skipped], [3,1])
  assert.deepEqual(library.components.slice(2).map(x => x.title), ['摘录 (3)','摘录 (2)','甲'.repeat(43)+' (2)'])
  assert.doesNotThrow(() => exportLibrary(library))
  assert.equal(importLibrary(library, bundle).report.added, 0)
})

test('文件和嵌套字段使用严格白名单，拒绝额外数据、原型属性及非 JSON 对象', () => {
  const original = exportLibrary(sample())
  for (const get of [x=>x, x=>x.components[0], x=>x.templates[0], x=>x.templates[0].layout,
    x=>x.templates[0].layout.widgets[0], x=>x.templates[0].layout.widgets[1].component]) {
    for (const key of ['__proto__','constructor','prototype','allowed','sessionId','content','locked','updated','records','code']) {
      const bad = structuredClone(original)
      Object.defineProperty(get(bad), key, {enumerable:true, value:'多余'})
      assert.throws(() => importLibrary(empty(), bad), /格式/)
    }
  }
  const bad = structuredClone(original)
  let read = false
  Object.defineProperty(bad.components[0], 'title', {enumerable:true, get(){read = true}})
  assert.throws(() => importLibrary(empty(), bad))
  assert.equal(read, false)
  for (const input of [null, [], '[]', {...original, templates:null}, Object.create(original),
    {...original, components:Object.assign([], {custom:1})}, {...original, components:new Array(2)}]) {
    assert.throws(() => importLibrary(empty(), input))
  }
})

test('拒绝错误版本、非法样式与字段、未知组件、空快照和不一致的引用', () => {
  const target = sample(), original = exportLibrary(target)
  for (const patch of [
    b=>b.format='unknown', b=>b.version='1', b=>b.version=2, b=>b.components.push(b.components[0]),
    b=>b.templates[0].layout.columns='1', b=>b.templates[0].layout.columns=3, b=>b.templates[0].title='  ',
    (b,[w])=>w.title='a'.repeat(65), (b,[w])=>w.type='constructor', (b,[w])=>w.type='unknown',
    (b,[w,s])=>w.component=s.component, (b,[,s])=>s.type='c5', (b,[,s])=>delete s.component,
    (b,[,s])=>s.component.version=3, (b,[,,s])=>s.component.limit=15,
    (b,[,s])=>s.component.fields=['title'], (b,[,s])=>s.component.accent=0,
  ]) {
    const bad = structuredClone(original)
    patch(bad, bad.templates[0].layout.widgets)
    assert.throws(() => importLibrary(target, bad))
  }
  for (const patch of [{id:'notes'},{id:'__proto__'},{id:1},{version:0},{version:1.5},{version:Number.MAX_SAFE_INTEGER},
    {version:'2'},{title:'x'.repeat(49)},{title:'x\0y'},{title:'\u202Ex'},{title:'\uD801'},{kind:'notes'},
    {limit:0},{limit:51},{limit:'2'},{limit:NaN},{accent:1},{density:'loose'},{fields:'title,url'},
    {fields:['url','title','title']},{fields:['url','title',{}]},{fields:['title','url','other']}]) {
    const bad = structuredClone(original)
    bad.templates = []
    Object.assign(bad.components[0], patch)
    assert.throws(() => importLibrary(target, bad))
  }
  assert.deepEqual(exportLibrary(target), original)
})

test('拒绝超过文件、条目和单个面板上限的内容', () => {
  const bundle = exportLibrary(sample()), [c] = bundle.components, [template] = bundle.templates
  const full = {...bundle, components:Array.from({length:200}, (_,i)=>({...c, id:`c${i+1}`, title:`摘录 ${i}`})), templates:[]}
  assert.equal(importLibrary(empty(), full).report.added, 200)
  assert.throws(() => importLibrary(empty(), {...full, components:[...full.components,c]}), /200/)
  assert.throws(() => importLibrary(empty(), {...bundle, templates:Array(201).fill(template)}), /200/)
  const snapshot = template.layout.widgets[2]
  template.layout.widgets = Array(33).fill(snapshot)
  assert.throws(() => importLibrary(empty(), bundle))
  template.layout.widgets.pop()
  assert.equal(importLibrary(empty(), bundle).library.templates[0].layout.widgets.length, 32)
  bundle.templates = Array(100).fill(template)
  assert.throws(() => importLibrary(empty(), bundle), /1 MiB/)
})
