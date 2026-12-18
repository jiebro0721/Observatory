import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { applyTemplate, asTemplate, definition, firstLayout, reviseLayout, widget } from '../server/layout.js'
import { planTemplate } from '../server/template-plan.js'
import { Workbench } from '../server/workbench.js'

const project = (widgets, columns=2) => ({layout:{columns,widgets},allowed:['cards'],records:[{title:'当前资料'}],history:[]})
const saved = (widgets, columns=1) => ({id:'saved',title:'讲义',updated:20,layout:asTemplate({columns,widgets})})
const note = content => ({...widget('notes'),content})
const lock = type => ({...widget(type),locked:true})
const cards = n => Array.from({length:n},()=>widget('cards'))

test('追加保留原列数和组件，使用保存时的独立快照，不传入笔记、锁或授权',()=>{
  const v1 = definition({title:'摘录',kind:'cards',fields:['title','url'],density:'compact',limit:3,accent:true},null,4)
  const v2 = definition({...v1,limit:4},v1,6)
  const source = widget(v2.id,{components:[v2]})
  source.component.instructions='源工程要求'
  const template = saved([{...note('源工程笔记'),locked:true},source])
  assert.doesNotMatch(JSON.stringify(template),/源工程/)
  // Never copy extra fields out of a template.
  Object.assign(template.layout,{records:['源工程资料'],allowed:[v2.id]})
  Object.assign(template.layout.widgets[0],{locked:true,content:'源工程旧笔记',component:{text:'源工程片段'}})
  Object.assign(template.layout.widgets[1].component,{content:'源工程片段',allowed:['notes']})
  const p = project([lock('table'),note('我的笔记')])
  const before = structuredClone({p,template})
  const a = applyTemplate(p,template,'append'), b = applyTemplate(p,template,'append')
  assert.equal(a.columns,2)
  assert.deepEqual(a.widgets.slice(0,2),p.layout.widgets)
  assert.equal(a.widgets[2].content,'')
  assert.equal(a.widgets[2].locked,false)
  assert.deepEqual(a.widgets[3].component,v2)
  assert.doesNotMatch(JSON.stringify(a),/源工程|allowed|records/)
  const ids = [p.layout,template.layout,{widgets:a.widgets.slice(2)},{widgets:b.widgets.slice(2)}]
    .flatMap(layout=>layout.widgets.map(w=>w.id))
  assert.equal(new Set(ids).size,ids.length)
  a.widgets[1].content='修改副本'
  a.widgets[3].component.fields.reverse()
  assert.deepEqual({p,template},before)
  assert.deepEqual(b.widgets[3].component,v2)
})

test('替换按模板顺序填入空位，锁定项原位保留，手写笔记缩短时仍按顺序保留原文',()=>{
  const p = project([widget('cards'),lock('timeline'),note('第一条\n  '),note(''),widget('table'),note('  ')])
  const before = structuredClone(p)
  const template = saved([widget('table'),widget('cards')])
  const next = applyTemplate(p,template,'replace')
  assert.deepEqual(p,before)
  assert.equal(next.columns,2)
  assert.deepEqual(next.widgets.map(w=>w.type),['table','timeline','notes','cards','notes'])
  for (const [from,to] of [[1,1],[2,2],[5,4]]) assert.deepEqual(next.widgets[to],before.layout.widgets[from])
  reviseLayout(p,next,'应用模板','user',30)
  assert.deepEqual(p.history[0].layout,before.layout)
  assert.deepEqual(p.allowed,before.allowed)
  assert.deepEqual(p.records,before.records)
})

test('没有锁定项时替换采用模板列数，空白模板只移走可替换组件',()=>{
  const hand = note('不随排版清除')
  const p = project([widget('cards'),note(''),hand])
  const template = saved([])
  assert.deepEqual(applyTemplate(p,template,'replace'),{columns:1,widgets:[hand]})
  assert.throws(()=>applyTemplate(p,template,'append'),/空白/)
  assert.throws(()=>applyTemplate(project([hand],1),template,'replace'),/没有变化/)
})

test('锁定项前不能留下空洞，替换受阻仍能选择追加',()=>{
  const p = project([widget('cards'),widget('cards'),lock('table')])
  const template = saved([widget('timeline')])
  assert.throws(()=>applyTemplate(p,template,'replace'),/锁定组件前/)
  assert.deepEqual(applyTemplate(p,template,'append').widgets.slice(0,3),p.layout.widgets)
  const shorter = project([widget('cards'),lock('cards'),note('甲'),note('乙')])
  assert.deepEqual(applyTemplate(shorter,saved([]),'replace').widgets,
    [shorter.layout.widgets[2],shorter.layout.widgets[1],shorter.layout.widgets[3]])
})

test('追加与替换分别按保留项计入 32 个上限，预览与写入一致',()=>{
  const p = project([...cards(29),lock('table'),note('保留')])
  assert.equal(applyTemplate(p,saved(cards(1)),'append').widgets.length,32)
  const template = saved(cards(30))
  assert.equal(planTemplate(p.layout,template,'append').count,61)
  assert.throws(()=>applyTemplate(p,template,'append'),/32/)
  const preview = planTemplate(p.layout,template,'replace')
  const replaced = applyTemplate(p,template,'replace')
  assert.equal(replaced.widgets.length,32)
  assert.equal(preview.columns,replaced.columns)
  assert.deepEqual(preview.slots.map(s=>s.widget.type),replaced.widgets.map(w=>w.type))
  assert.deepEqual(preview.slots.filter(s=>!s.added).map(s=>s.widget),p.layout.widgets.slice(29))
  assert.throws(()=>applyTemplate(p,saved(cards(31)),'replace'),/32/)
  assert.throws(()=>applyTemplate(project([]),saved(cards(33)),'replace'),/32/)
})

test('预设预览与应用只按主区组件计算上限，不引入其他画板',()=>{
  const p = project(cards(31)), template=saved([widget('timeline')])
  template.layout.widgets.push({...widget('table'),board:'other'})
  const preview=planTemplate(p.layout,template,'append')
  assert.equal(preview.slots.length,32)
  const applied=applyTemplate(p,template,'append')
  assert.equal(applied.widgets.length,32)
  assert.equal(applied.widgets.at(-1).type,'timeline')
})

test('拒绝库外布局、未知模板版本、不匹配的组件快照和无效方式',()=>{
  const p = project([]), valid = saved([widget('cards')])
  assert.throws(()=>applyTemplate(p,valid.layout,'replace'),/模板不存在/)
  assert.throws(()=>applyTemplate(p,valid,'merge'),/追加或替换/)
  assert.throws(()=>applyTemplate(p,{...valid,layout:{columns:3,widgets:[]}},'append'),/布局无效/)
  assert.equal(applyTemplate(p,{...valid,version:1},'replace').widgets.length,1)
  for (const key of ['version','schema','schemaVersion']) {
    for (const where of [x=>x,x=>x.layout,x=>x.layout.widgets[0]]) {
      const template = structuredClone(valid)
      where(template)[key] = 2
      assert.throws(()=>applyTemplate(p,template,'append'),/版本/)
      assert.throws(()=>firstLayout(template.id,{templates:[template]}),/版本/)
    }
  }
  const custom = valid.layout.widgets[0]
  custom.type='missing'
  assert.throws(()=>applyTemplate(p,valid,'append'),/组件快照/)
  custom.component={id:'another',version:3,updated:6}
  assert.throws(()=>applyTemplate(p,valid,'append'),/组件快照/)
})

test('工作台按库 ID 套用，拒绝过期或重复写入，撤销只还原排版',t=>{
  const parent = resolve(tmpdir()), dir = mkdtempSync(join(parent,'observatory-preset-'))
  const desk = new Workbench(dir)
  t.after(()=>{
    desk.close()
    assert.equal(dirname(dir),parent)
    rmSync(dir,{recursive:true,maxRetries:3})
  })
  const edit = (p,action,data={})=>desk.action({action,project:p.id,revision:p.revision,...data})
  const source = desk.create({title:'源工程',goal:'原有要求'})
  const library = edit(source,'template.save',{libraryRevision:0,title:'资料概览'})
  let p = desk.create({title:'本工程',template:'blank'})
  p = edit(p,'settings',{allowed:[]})
  p = edit(p,'layout',{layout:{columns:1,widgets:[{type:'notes',locked:true,content:'本地笔记'},{type:'table'}]}})
  const request = {template:library.templates[0].id,mode:'replace',libraryRevision:library.revision}
  assert.throws(()=>edit(p,'template.apply',{...request,libraryRevision:0}),/个人库已更新/)
  assert.throws(()=>edit(p,'template.apply',{...request,template:library.templates[0]}),/模板不存在/)
  assert.deepEqual(desk.get(p.id),p)
  const changed = edit(p,'template.apply',request)
  assert.deepEqual(changed.layout.widgets.map(w=>w.type),['notes','cards','timeline','overview'])
  assert.deepEqual(changed.layout.widgets[0],p.layout.widgets[0])
  assert.deepEqual(changed.allowed,[])
  assert.equal(changed.history.length,p.history.length+1)
  assert.throws(()=>edit(p,'template.apply',request),/工程已更新/)
  assert.deepEqual(desk.get(p.id),changed)
  const latest = edit(changed,'record',{item:{text:'应用后新增资料'}})
  const restored = edit(latest,'undo')
  assert.deepEqual(restored.layout,p.layout)
  assert.deepEqual(restored.records,latest.records)
  assert.deepEqual(restored.allowed,[])
})
