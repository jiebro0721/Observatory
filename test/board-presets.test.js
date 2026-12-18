import assert from 'node:assert/strict'
import {beginPreset,copyTitle,previewPreset,sameLayout,updatePreset} from '../ui/preset-model.js'
import {duplicateWidgets,projectFrames} from '../ui/board-math.js'
import test from 'node:test'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { starterLayout } from '../server/board-layout.js'
import { applyTemplate, asTemplate, definition, designTemplate, firstLayout, widget } from '../server/layout.js'
import { normalizeBudget } from '../server/budget.js'
import { exportLibrary, importLibrary } from '../server/library-transfer.js'
import { planTemplate } from '../server/template-plan.js'
import { Workbench } from '../server/workbench.js'

const empty=()=>({components:[],templates:[],preferences:{},revision:0})
const sourceGraph={nodes:[
  {id:'tl-private-a',x:10,y:20,label:'私有标签',date:'2026-07-04',labelPosition:'top',recordIds:['private-a']},
  {id:'tl-private-b',x:-72,y:35,datePosition:'left',recordIds:['private-b']}],
  edges:[{id:'edge-private',from:'tl-private-a',to:'tl-private-b',type:'curve',points:[{x:18,y:-3},{x:4,y:99}]}],
  direction:'s',order:'asc',spacing:'time'}
const expectedGraph={nodes:[{id:'n1',x:10,y:20,labelPosition:'top'},{id:'n2',x:-72,y:35,datePosition:'left'}],
  edges:[{id:'e1',from:'n1',to:'n2',type:'curve',points:[{x:18,y:-3},{x:4,y:99}]}],
  direction:'s',order:'asc',spacing:'time'}
const style={title:'自定义',kind:'cards',fields:['title','url'],accent:false,limit:8,density:'compact',
  design:{nodes:[{id:'title',type:'field',field:'values.price'},{id:'mark',type:'button',interaction:{then:['read']}}]}}

function sample() {
  const library=empty(), c=definition(style,null,10)
  library.components.push(c)
  const layout={columns:1,records:['私有资料'],widgets:[
    {...widget('path'),x:30.5,y:4,width:640,height:420,z:2,group:'g',path:sourceGraph,showRead:true,
      recordIds:['private-a'],excluded:['private-b']},
    {...widget('notes'),content:'私有笔记',draft:'私有草稿',locked:true,noteStyle:{color:'gold',opacity:0,
      references:[{widgetId:'library',recordId:'private-a'}]},group:'g'},
    {...widget(c.id,library),disabled:true,hidden:false,content:'私有文字',recordIds:[]},
  ]}
  library.templates.push({id:'saved',title:'一套预设',layout:asTemplate(layout)})
  return {layout,library,c,saved:library.templates[0]}
}

test('新建默认面板共用三组件布局，默认、另存和导入后追加均按原几何整体避让',()=>{
  const library=empty(), layout=firstLayout('default',library)
  const frames=l=>projectFrames(l).map(({x,y,width,height})=>[x,y,width,height])
  assert.deepEqual(layout.widgets.map(w=>w.type),['cards','timeline','overview'])
  assert.deepEqual(frames(layout),[[0,0,488,608],[504,216,384,392],[504,0,384,200]])
  assert.deepEqual(starterLayout().widgets,layout.widgets.map(({id,locked,content,...w})=>w))
  const saved={id:'starter',title:'另存',layout:asTemplate(layout)}
  library.templates.push(saved)
  const [imported]=importLibrary(empty(),exportLibrary(library)).library.templates
  for (const preset of [{id:'default',layout:starterLayout()},saved,imported]) {
    const current=firstLayout(undefined,library), before=structuredClone({current,preset})
    const preview=previewPreset(current,preset,'append')
    const appended=applyTemplate({layout:current},preset,'append')
    assert.equal(preview.plan.autoPlace,true)
    assert.deepEqual(frames(preview.after),frames(appended))
    assert.deepEqual(frames(appended),[...frames(layout),[0,624,488,608],[504,840,384,392],[504,624,384,200]])
    assert.equal(new Set(appended.widgets.map(w=>w.id)).size,6)
    assert.deepEqual({current,preset},before)
  }
  const single={columns:1,widgets:[]}
  assert.deepEqual(frames(applyTemplate({layout:single},saved,'append')),frames(layout))

  assert.deepEqual(firstLayout('blank',library),{columns:2,widgets:[]})
  const grid={columns:2,widgets:[widget('cards'),widget('timeline')]}
  library.templates.push({id:'grid',layout:grid})
  assert.deepEqual(frames(firstLayout('grid',library)),[[0,0,480,420],[504,0,480,420]])
})

test('替换保留锁定有效坐标，自动避让仅针对未指定落点的预设，手动重叠照原样应用',()=>{
  const lock={...widget('cards'),locked:true,x:0}, starter={id:'default',layout:starterLayout()}
  const current={columns:2,widgets:[...Array.from({length:5},()=>widget('table')),lock]}
  const preview=previewPreset(current,starter,'replace')
  const applied=applyTemplate({layout:current},starter,'replace')
  const frame=(layout,id)=>projectFrames(layout).find(w=>w.id===id)
  const position=({x,y,width,height,z})=>({x,y,width,height,z})
  assert.deepEqual(position(frame(current,lock.id)),position(frame(applied,lock.id)))
  assert.deepEqual(position(frame(preview.after,lock.id)),position(frame(applied,lock.id)))
  assert.equal(preview.plan.slots.at(-1).original,lock)
  assert.equal(lock.y,undefined)
  const manual={id:'manual',layout:{columns:2,widgets:[{...widget('cards'),x:0,y:0},{...widget('table'),x:0,y:0}]}}
  const user=firstLayout('default',empty())
  const plan=planTemplate(user,manual,'append')
  assert.equal(plan.autoPlace,false)
  const result=applyTemplate({layout:user},manual,'append')
  for (const w of result.widgets.slice(-2)) assert.partialDeepStrictEqual(w,{x:0,y:0})
})

test('预设实例化只携带共享几何、空白路径、样式及展示规则',()=>{
  const {layout,library,c,saved}=sample()
  assert.equal(layout.widgets[0].path.nodes[0].label,'私有标签')
  assert.deepEqual(Object.keys(saved.layout),['columns','widgets'])
  const [path,note,custom]=saved.layout.widgets
  assert.deepEqual(path.path,expectedGraph)
  assert.equal(path.width,640)
  assert.equal(path.showRead,true)
  assert.equal(path.group,note.group)
  assert.deepEqual(note.noteStyle,{color:'gold',opacity:0})
  assert.equal(note.content,'')
  assert.equal(note.locked,false)
  assert.deepEqual(custom.component,c)
  assert.equal(custom.disabled,true)
  assert.doesNotMatch(JSON.stringify(saved),/私有|private|2026-07-04|recordIds|excluded|references|draft/)
  const fresh=firstLayout(saved.id,library)
  assert.equal(fresh.widgets[0].group,fresh.widgets[1].group)
  assert.deepEqual(fresh.widgets[0].path,expectedGraph)
  assert.notEqual(fresh.widgets[0].id,path.id)
  fresh.widgets[0].path.edges[0].points[0].x=99
  fresh.widgets[2].component.design.nodes[0].field='title'
  assert.equal(path.path.edges[0].points[0].x,18)
  assert.equal(custom.component.design.nodes[0].field,'values.price')
})

test('独立占位设计忽略客户端组件实现，只允许沿用指定源模板中可信的旧快照',()=>{
  const {library,c,saved}=sample()
  const current=definition({...c,title:'更新版',design:null},c,20)
  assert.equal(Object.hasOwn(current,'design'),false)
  assert.deepEqual(definition({...style,design:undefined},c,30).design,c.design)
  library.components=[current]
  const input={columns:2,widgets:[{id:'local',type:c.id,component:{...current,design:style.design},x:25},
    {id:'draft',type:'notes',content:'私有笔记',noteStyle:{opacity:40}},{type:'path',path:sourceGraph}]}
  const designed=designTemplate(input,library)
  assert.deepEqual(designed.widgets[0].component,current)
  assert.notEqual(designed.widgets[0].id,'local')
  assert.doesNotMatch(JSON.stringify(designed),/私有|private/)
  input.widgets[0].component=c
  assert.throws(()=>designTemplate(input,library),/版本/)
  assert.throws(()=>designTemplate(input,library,'removed'),/不存在/)
  library.components=[]
  const source=structuredClone(saved.layout)
  source.widgets[2].component.design.nodes[0].field='text'
  const reused=designTemplate(source,library,saved.id)
  assert.deepEqual(reused.widgets[2].component,c)
  assert.throws(()=>designTemplate(source,library),/移出/)
  source.widgets[2].component.version=91
  assert.throws(()=>designTemplate(source,library,saved.id),/版本/)
  assert.throws(()=>designTemplate({columns:2,widgets:Array(33).fill({type:'notes'})},library),/32/)
})

test('预设编辑器连续复制已从个人库移除的组件时只复用原模板快照',()=>{
  const {library,c,saved}=sample()
  library.components=[]
  let p=beginPreset(saved)
  for(let i=0;i<2;i++){
    const source=p.layout.widgets.at(-1)
    assert.equal(source.type,c.id)
    p=updatePreset(p,{action:'layout',layout:{...p.layout,widgets:[...p.layout.widgets,{type:c.id,copyOf:source.id,x:i*20}]}},library)
  }
  const result=designTemplate(p.layout,library,saved.id)
  assert.deepEqual(result.widgets.at(-1).component,c)
  assert.equal(result.widgets.at(-1).x,20)
  assert.doesNotMatch(JSON.stringify(result),/copyOf/)
  assert.throws(()=>designTemplate(p.layout,library),/移出/)
})

test('中英文副本名称始终可保存，截断处遇到双码元字符也保留有效文字',()=>{
  for(const suffix of ['副本','Copy']) {
    for (const name of ['标题','a'.repeat(48),'📷'.repeat(24),'a'.repeat(40)+'📷📷📷📷','a'.repeat(42)+'📷📷📷']) {
      const copy=copyTitle(name,()=>suffix)
      assert.ok(copy.isWellFormed())
      assert.ok(copy.length<=48)
      assert.ok(copy.endsWith(' · '+suffix))
      assert.equal(definition({...style,title:copy}).title,copy)
    }
  }
})

test('追加受限时预览不自动切换替换，明确选择后展示共享画板和受保护组件',()=>{
  const {saved}=sample()
  const fixed={...widget('cards'),locked:true},note={...widget('notes'),noteStyle:{references:[{widgetId:'library',recordId:'a'}]}}
  const current={columns:2,widgets:[fixed,note,...Array.from({length:30},()=>widget('cards'))]}
  const preview=previewPreset(current,saved,'append')
  assert.match(preview.plans.append.error,/32/)
  assert.equal(preview.plans.replace.error,undefined)
  assert.equal(preview.mode,null)
  assert.equal(preview.after,undefined)
  assert.equal(preview.plan,undefined)
  const replace=previewPreset(current,saved,'replace')
  assert.equal(replace.mode,'replace')
  assert.deepEqual([...replace.kept],[fixed,note])
  const applied=applyTemplate({layout:current},saved,'replace')
  assert.deepEqual(replace.after.widgets.map(w=>w.type),applied.widgets.map(w=>w.type))
  assert.equal(replace.after.columns,applied.columns)
  const blank={id:'blank',layout:{columns:2,widgets:[]}}
  assert.equal(previewPreset(current,blank,'append').mode,null)
  assert.equal(previewPreset(current,blank,'replace').after.widgets.length,2)
  const append=previewPreset({columns:2,widgets:[]},saved,'append')
  assert.equal(append.mode,'append')
  assert.equal(append.after.widgets.length,saved.layout.widgets.length)
})

test('预设只编辑新副本，复制共享路径、比例与新的落点，撤销后无草稿，无效修改不清除重做',()=>{
  const {saved,library}=sample()
  const original=saved.layout.widgets[0]
  original.contentScale=1.25
  const before=structuredClone(saved)
  const first=beginPreset(saved),source=projectFrames(first.layout)[0]
  const copies=duplicateWidgets([source],{top:5,offset:{x:20,y:25},newId:()=>'copy-group'})
  const change={...first.layout,widgets:[...first.layout.widgets,...copies]}
  const next=updatePreset(first,{action:'layout',layout:change},library)
  const copy=next.layout.widgets.at(-1)
  assert.equal(copy.contentScale,1.25)
  assert.deepEqual(copy.path,original.path)
  assert.equal(copy.x,source.x+20)
  assert.equal(copy.y,source.y+25)
  assert.equal(sameLayout(first.layout,next.layout),false)
  const undo=updatePreset(next,{action:'undo'},library)
  assert.equal(sameLayout(first.layout,undo.layout),true)
  const noop=updatePreset(undo,{action:'layout',layout:structuredClone(undo.layout)},library)
  assert.equal(noop,undo)
  const redo=updatePreset(noop,{action:'redo'},library)
  const result=designTemplate(redo.layout,library,saved.id)
  assert.equal(result.widgets.at(-1).contentScale,1.25)
  assert.deepEqual(result.widgets.at(-1).path,original.path)
  assert.deepEqual(saved,before)
})

test('替换和追加均保留锁定项和仅有引用的便签，同名组与原有组分开且不占用其他组名',()=>{
  const {saved}=sample()
  saved.layout.widgets[2].group='group-1'
  const fixed={...widget('cards'),locked:true,group:'g',x:20,y:315,z:15}
  const note={...widget('notes'),noteStyle:{references:[{widgetId:'library',recordId:'r'}]}}
  const current={columns:2,widgets:[...Array.from({length:6},()=>widget('table')),note,fixed]}
  for (const mode of ['replace','append']) {
    const plan=planTemplate(current,saved,mode)
    const applied=applyTemplate({layout:current},saved,mode)
    assert.deepEqual(plan.slots.map(s=>s.widget.group),applied.widgets.map(w=>w.group))
    assert.deepEqual(applied.widgets.find(w=>w.id===fixed.id),fixed)
    assert.deepEqual(applied.widgets.find(w=>w.id===note.id),note)
    const path=applied.widgets.find(w=>w.type==='path')
    assert.notEqual(path.group,'g')
    assert.notEqual(path.group,'group-1')
    assert.equal(applied.widgets.find(w=>w.component).group,'group-1')
    const newNote=applied.widgets.find(w=>w.type==='notes' && w.id!==note.id)
    assert.equal(path.group,newNote.group)
    assert.deepEqual(path.path,expectedGraph)
  }
})

test('个人库 JSON 往返保留几何、设计和展示规则，重复导入去重，样式变化则另存',()=>{
  const {library,c,saved}=sample()
  const [path,note]=saved.layout.widgets
  path.path=sourceGraph
  note.content='私有笔记'
  note.noteStyle.references=[{widgetId:'library',recordId:'private-a'}]
  const bundle=exportLibrary(library)
  assert.doesNotMatch(JSON.stringify(bundle),/私有|private|recordIds|excluded|references|draft|content|locked|updated/)
  assert.deepEqual(bundle.components[0].design,c.design)
  assert.deepEqual(bundle.templates[0].layout.widgets[0].path,expectedGraph)
  const restored=importLibrary(empty(),JSON.parse(JSON.stringify(bundle))).library
  assert.deepEqual(exportLibrary(restored),bundle)
  assert.equal(importLibrary(restored,bundle).report.added,0)
  const changed=structuredClone(bundle)
  changed.templates[0].layout.widgets[0].x++
  assert.equal(importLibrary(restored,changed).report.templates.added,1)
  const revised=structuredClone(bundle)
  revised.components[0].design.width++
  revised.templates[0].layout.widgets[2].component.design.width++
  const report=importLibrary(restored,revised).report
  assert.equal(report.components.added,1)
  assert.equal(report.templates.added,1)
})

test('导入拒绝模板中夹带的正文、引用、额外字段、非数据属性和版本冲突',()=>{
  const bundle=exportLibrary(sample().library)
  let read=false
  const getter={enumerable:true,get(){read=true;return 5}}
  for (const patch of [
    (l,[w])=>w.recordIds=['private-a'],(l,[w])=>w.path.nodes[0].recordIds=['private-a'],
    (l,[w])=>w.path.nodes[0].label='私有', (l,[w])=>w.side={x:1},
    (l,[w])=>w.path.edges[0].points[0].data='私有',(l,[,n])=>n.noteStyle.references=[],
    (l,[w])=>w.path.nodes[0].date='2026-07-04',(l,[w])=>w.board='main',
    (l,[w])=>w.schema=2,(l,[w])=>w.width=-5,l=>l.boards=[{id:'main',title:'单板'}],l=>l.sideIndependent=false,
    (l,[w])=>Object.defineProperty(w.path.nodes[0],'x',getter),
    (l,[,,w])=>Object.defineProperty(w.component.design.nodes[0],'field',getter),
    (l,[,,w])=>w.component.design.nodes[0].records=[],(l,[,,w])=>w.component.design.width++,
    (l,widgets,b)=>b.components[0].design=null,
  ]) {
    const bad=structuredClone(bundle), layout=bad.templates[0].layout
    patch(layout,layout.widgets,bad)
    assert.throws(()=>importLibrary(empty(),bad))
  }
  assert.equal(read,false)
})

test('相同现行定义的导入快照不得冒用本地历史版本',()=>{
  const {library,c}=sample()
  library.components=[definition({...c,limit:16},c,16)]
  const target={...empty(),components:structuredClone(library.components),versions:[{...c,limit:7}]}
  const incoming=exportLibrary(library)
  const result=importLibrary(target,incoming).library
  const w=result.templates[0].layout.widgets[2]
  assert.notEqual(w.type,c.id)
  assert.equal(w.component.limit,8)
  assert.deepEqual(result.versions,target.versions)
  assert.equal(importLibrary(result,incoming).report.added,0)
})

function fixture(t) {
  const parent=resolve(tmpdir()), dir=mkdtempSync(join(parent,'observatory-board-'))
  const desks=[]
  const open=(folder=dir)=>{
    const desk=new Workbench(folder)
    desks.push(desk)
    return desk
  }
  t.after(()=>{
    for (const desk of desks) desk.close()
    assert.equal(dirname(dir),parent)
    rmSync(dir,{recursive:true,maxRetries:3})
  })
  return {desk:open(),open,dir}
}

test('工作台独立预设不创建临时工程，拒绝旧库修订，重新打开后仍能使用保存的画板',t=>{
  const {desk,open}=fixture(t)
  const {layout}=sample()
  layout.widgets.pop()
  const request={action:'template.design',title:'阅读',layout,libraryRevision:0}
  assert.throws(()=>desk.action({...request,layout:{...layout,sideIndependent:true}}),/共享画板/)
  const lib=desk.action(request)
  assert.throws(()=>desk.action(request),/个人库已更新/)
  assert.equal(desk.overview().projects.length,0)
  assert.doesNotMatch(JSON.stringify(lib),/私有|private/)
  desk.close()
  const p=open().create({title:'新工程',template:lib.templates[0].id})
  assert.deepEqual(Object.keys(p.layout),['columns','widgets'])
  assert.deepEqual(p.layout.widgets[0].path,expectedGraph)
  assert.equal(p.records.length,0)
  assert.ok(p.allowed.includes('path'))
})

test('从旧工程的格式 1 备份恢复后，读取不写入新字段，撤销和重做不会扩展授权或丢掉较新笔记',t=>{
  const {desk,open,dir}=fixture(t)
  const id='a'.repeat(32), timeline={id:'original',type:'timeline',title:'时间线',content:'',locked:true}
  const note={id:'note',type:'notes',title:'笔记',content:'旧手记',locked:false}
  const old=desk.catalog.create({schema:1,id,code:'AAAAAA',revision:1,created:1,updated:2,title:'旧项目',goal:'原要求',
    allowed:['cards','timeline','table','notes'],records:[{id:'r1',title:'原件'}],runs:[],routine:null,
    layout:{columns:1,widgets:[timeline,{...note,content:'保留最新手记\n'}]},
    history:[{by:'user',reason:'调整面板',time:1,layout:{columns:2,widgets:[timeline,note]}}]})
  desk.bind('旧会话',id)
  const restoredFolder=join(dir,'restore')
  mkdirSync(restoredFolder)
  copyFileSync(desk.catalog.backup(),join(restoredFolder,'catalog.sqlite'))
  const other=open(restoredFolder), copy=join(restoredFolder,'projects',id,'project.json')
  const raw=readFileSync(copy,'utf8')
  assert.deepEqual(JSON.parse(raw),old)
  const view={...old,budget:normalizeBudget()}
  assert.deepEqual(other.current('旧会话'),view)
  assert.deepEqual(other.details(id).project,view)
  assert.deepEqual(other.catalog.get(id),old)
  assert.equal(readFileSync(copy,'utf8'),raw)
  const previous=other.action({action:'undo',project:id,revision:1})
  assert.equal(previous.layout.columns,2)
  assert.equal(previous.layout.widgets[1].content,old.layout.widgets[1].content)
  assert.throws(()=>other.action({action:'redo',project:id,revision:1}),/已更新/)
  const p=other.action({action:'redo',project:id,revision:previous.revision})
  assert.deepEqual(p.allowed,old.allowed)
  assert.deepEqual(p.layout,old.layout)
  assert.deepEqual(p.records,old.records)
  assert.deepEqual(desk.get(id),view)
  assert.deepEqual(desk.catalog.get(id),old)
})

test('个人组件切换不同展示类型的版本时仍可移动，切回后共享路径仍能复用',t=>{
  const {desk}=fixture(t)
  const lib=desk.action({action:'component.save',libraryRevision:0,component:{...style,kind:'timeline'}})
  const [c]=lib.components
  const created=desk.create({title:'切换版本',template:'blank'})
  const edit=(p,action,patch)=>desk.action({action,project:p.id,revision:p.revision,...patch})
  const first=edit(created,'layout',{layout:{columns:1,widgets:[{type:c.id,path:expectedGraph}]}})
  const item=first.layout.widgets[0]
  desk.action({action:'component.save',libraryRevision:lib.revision,component:{...c,kind:'cards'}})
  const switched=edit(first,'instance.version',{widget:item.id,version:2})
  const moved=edit(switched,'layout',{layout:{columns:1,widgets:[{...switched.layout.widgets[0],x:100}]}})
  const restored=edit(moved,'instance.version',{widget:item.id,version:1})
  assert.deepEqual(restored.layout.widgets[0],{...item,x:100})
})
