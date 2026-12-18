import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { sharedLayout } from '../server/board-layout.js'
import { widget } from '../server/layout.js'
import { Workbench } from '../server/workbench.js'

function sample() {
  const path={nodes:[{id:'n',x:1,y:2,recordIds:['a']}],edges:[]}
  const ref={widgetId:'route',nodeId:'n'}
  const route={...widget('path'),id:'route',group:'g',x:-8,y:4,width:600,height:350,contentScale:1.75,locked:true,path}
  const note={...widget('notes'),id:'note',group:'g',x:20,y:80,content:'当前手记',noteStyle:{color:'mint',references:[ref]}}
  const main={columns:2,widgets:[route,note]}
  const raw={columns:2,boards:[{id:'main',title:'首页'},{id:'other',title:'其他画板'}],sideIndependent:true,widgets:[
    {...route,board:'main',side:{x:200,path:{nodes:[{id:'n',x:9,y:2,label:'已废弃'}],edges:[]}}},
    {...widget('cards'),board:'other',group:'g',x:0,y:0,locked:true,title:'已废弃'},
    {...note,noteStyle:{...note.noteStyle,references:[{...ref,side:true},ref]}},
  ]}
  return {main,raw}
}
function fixture(t) {
  const parent=resolve(tmpdir()), root=mkdtempSync(join(parent,'ob-shared-'))
  const desk=new Workbench(root)
  t.after(()=>{
    desk.close()
    assert.equal(dirname(root),parent)
    rmSync(root,{recursive:true,maxRetries:3})
  })
  return {desk,root}
}

test('只取主区，不合并或移动其他画板；去掉旧侧栏引用，不误指主区同名节点',()=>{
  const {main,raw}=sample(), before=structuredClone(raw)
  assert.deepEqual(sharedLayout(raw),main)
  assert.deepEqual(sharedLayout({...raw,sideIndependent:false}),main)
  assert.equal(sharedLayout(main),main)
  assert.deepEqual(raw,before)
})

test('读取只显示主区，普通保存从工程、镜像和历史栈去掉废弃数据，撤销重做保留手记与资料',t=>{
  const {desk,root}=fixture(t), {main,raw}=sample()
  const p=desk.create({title:'测试',template:'blank'}), id=p.id
  const entry={layout:{...raw,columns:1},by:'user',time:7,reason:'调整列数'}
  const stored=desk.catalog.save({...p,layout:raw,history:[entry],redo:[entry],records:[{id:'a',title:'甲',version:1}],
    legacyLayout:{layout:raw,previous:{layout:raw}}},p.revision)
  const mirror=join(root,'projects',id,'project.json'), bytes=readFileSync(mirror)
  desk.bind('临时',id)
  for(const view of [desk.details(id).project,desk.resolve(p.code),desk.current('临时'),desk.readView({project:id}).project]) {
    assert.equal(view.revision,stored.revision)
    assert.ok(!Object.hasOwn(view,'legacyLayout'))
    assert.deepEqual(view.layout,main)
    for (const item of [...view.history,...view.redo]) assert.deepEqual(item,{...entry,layout:{...main,columns:1}})
  }
  assert.deepEqual(desk.overview().projects[0].widgets,['path','notes'])
  assert.deepEqual(desk.catalog.get(id),stored)
  assert.deepEqual(readFileSync(mirror),bytes)
  const saved=desk.action({action:'star',project:id,revision:stored.revision,record:'a'})
  assert.equal(saved.records[0].star,true)
  assert.deepEqual(saved.layout,main)
  assert.deepEqual(desk.catalog.get(id),saved)
  assert.deepEqual(JSON.parse(readFileSync(mirror,'utf8')),saved)
  assert.doesNotMatch(JSON.stringify(saved),/legacyLayout|previous|已废弃|"boards?"|"side(Independent)?"/)
  const undo=desk.action({action:'undo',project:id,revision:saved.revision})
  assert.deepEqual(undo.layout,{...main,columns:1})
  const redo=desk.action({action:'redo',project:id,revision:undo.revision})
  assert.deepEqual(redo.layout,main)
  assert.deepEqual(redo.records,saved.records)
})

test('个人库读取、导出、去重、新建工程与联合保存都只使用主区预设',t=>{
  const {desk}=fixture(t), {main,raw}=sample()
  const lib=desk.catalog.library()
  lib.templates.push({id:'preset',title:'模板',updated:1,layout:raw})
  const stored=desk.catalog.saveLibrary(lib,lib.revision)
  const p=desk.create({title:'测试',template:'preset'})
  assert.deepEqual(p.layout.widgets.map(w=>w.type),['path','notes'])
  for (const view of [desk.overview(),desk.details(p.id)]) assert.deepEqual(view.library.templates[0].layout,main)
  const bundle=desk.transfer({operation:'export'})
  assert.doesNotMatch(JSON.stringify(bundle),/已废弃|手记|recordIds|references|"boards?"|"side(Independent)?"/)
  const result=desk.transfer({operation:'import',libraryRevision:stored.revision,bundle})
  assert.equal(result.report.added,0)
  assert.deepEqual(result.library.templates[0].layout,main)
  assert.deepEqual(desk.catalog.library(),stored)
  const allowed=desk.action({action:'settings',project:p.id,revision:p.revision,allowAgentComponents:true})
  const added=desk.design(p.id,allowed.revision,{title:'新增实例',design:{nodes:[{id:'f',type:'field'}]}})
  assert.deepEqual(desk.catalog.get(p.id).layout.widgets.at(-1),added)
  assert.deepEqual(desk.catalog.library().templates[0].layout,main)
})
