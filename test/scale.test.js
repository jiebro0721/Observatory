import assert from 'node:assert/strict'
import test from 'node:test'
import { dimensions, geometryKeys, projectedPosition } from '../server/board-layout.js'
import { arrange, widget } from '../server/layout.js'
import { exportLibrary, importLibrary } from '../server/library-transfer.js'
import { planTemplate } from '../server/template-plan.js'
import { fixture } from './observatory-host.js'

const empty={components:[],templates:[]}
const layout=w=>({columns:2,widgets:[w]})
const scales={contentScale:0.25,side:{contentScale:3}}

test('旧布局不补写默认缩放，主区和侧栏可分别缩放、改尺寸和还原',()=>{
  const original=widget('cards'), {id}=original, p={layout:layout(original)}
  function save(patch) {
    p.layout=arrange(p,layout({id,...patch}),empty)
    return p.layout.widgets[0]
  }
  assert.ok(geometryKeys.includes('contentScale'))
  assert.ok(!dimensions.includes('contentScale'))
  assert.ok(!Object.hasOwn(save({}),'contentScale'))
  assert.deepEqual(save({side:scales.side}),{...original,side:scales.side})
  const scaled=save({contentScale:scales.contentScale})
  assert.deepEqual(scaled,{...original,...scales})
  assert.deepEqual(projectedPosition(p.layout,scaled,0),{x:0,y:0,width:480,height:420,z:0})
  const resized=save({width:615,height:425,side:{width:280,height:320}})
  assert.deepEqual(resized,{...scaled,width:615,height:425,side:{...scaled.side,width:280,height:320}})
  assert.deepEqual(save({contentScale:1.125}),{...resized,contentScale:1.125})
  const reset=save({side:{contentScale:1}})
  assert.deepEqual(reset,{...resized,contentScale:1.125,side:{...resized.side,contentScale:1}})
  assert.deepEqual(save({contentScale:1}),{...reset,contentScale:1})
  const mainOnly=save({side:null,contentScale:2})
  assert.deepEqual(mainOnly,{...original,width:615,height:425,contentScale:2})
})

test('普通布局、预设预览和个人库导入均拒绝任一侧非法的内容缩放',()=>{
  const p={layout:{columns:2,widgets:[]}}, error='组件内容缩放范围为 25% 到 300%'
  for (const contentScale of [0,0.24999,3.001,'1',true,null,{},[],NaN,Infinity]) {
    for (const patch of [{contentScale},{side:{contentScale}}]) {
      const input=layout({type:'cards',title:'资料卡',...patch})
      assert.throws(()=>arrange(p,input,empty),{message:error})
      assert.equal(planTemplate(p.layout,{id:'draft',layout:input},'append').error,error)
      assert.throws(()=>importLibrary(empty,{format:'observatory-library',version:1,components:[],
        templates:[{title:'预设',layout:input}]}))
    }
  }
})

test('锁定项和未授权项保护两侧缩放，Agent 排版不能改写或清除已有缩放',()=>{
  const w={...widget('cards'),...scales}, p={layout:layout(w),allowed:['cards']}
  const edits=[{contentScale:1},{side:{contentScale:1}},{side:null}]
  for (const [locked,agent,allowed] of [[true,false,[]],[false,true,[]],[false,true,['cards']]]) {
    const before={...p,layout:layout({...w,locked}),allowed}
    const submit=patch=>arrange(before,layout({id:w.id,...patch}),empty,agent)
    assert.deepEqual(submit({}),before.layout)
    for (const patch of edits) assert.throws(()=>submit({locked:false,...patch}),/位置/)
  }
  assert.throws(()=>arrange(p,layout({type:'cards',...scales}),empty,true),/位置/)
})

test('手动缩放随布局撤销重做，预设另存、追加和个人库 JSON 往返保留两侧数值',t=>{
  const {desk,edit}=fixture(t)
  const {id}=desk.create({title:'预设测试',template:'blank'})
  const before=edit(id,'layout',{layout:{...layout({type:'notes',content:'个人笔记'}),sideIndependent:true}})
  const [note]=before.layout.widgets
  const saved=edit(id,'layout',{layout:layout({id:note.id,...scales})})
  assert.deepEqual(saved.layout.widgets,[{...note,...scales}])
  assert.deepEqual(edit(id,'undo').layout,before.layout)
  assert.deepEqual(edit(id,'redo').layout,saved.layout)
  const lib=edit(id,'template.save',{title:'预设',libraryRevision:0}), [preset]=lib.templates
  const copy=desk.action({action:'template.design',title:'另存',layout:preset.layout,sourceId:preset.id,libraryRevision:lib.revision})
  const applied=edit(id,'template.apply',{template:copy.templates[1].id,mode:'append',libraryRevision:copy.revision})
  assert.deepEqual(applied.layout.widgets[0],saved.layout.widgets[0])
  assert.partialDeepStrictEqual(applied.layout.widgets[1],{...scales,content:''})
  const bundle=JSON.parse(JSON.stringify(desk.action({action:'library.transfer',operation:'export'})))
  assert.deepEqual(bundle.templates[0].layout.widgets,[{type:'notes',title:note.title,...scales}])
  const restored=importLibrary(empty,bundle).library
  assert.deepEqual(exportLibrary(restored),bundle)
  assert.equal(importLibrary(restored,bundle).report.added,0)
  bundle.templates[0].layout.widgets[0].side.contentScale=1.5
  assert.equal(importLibrary(restored,bundle).report.templates.added,1)
})

test('只读任务没有排版权限，排版工具只接受原有位置字段并保留缩放',async t=>{
  const {desk,edit,session}=fixture(t), chat=session('chat')
  const {id}=desk.create({title:'授权测试',template:'blank'})
  desk.bind(chat.id,id)
  const [w]=edit(id,'layout',{layout:layout({type:'cards',...scales})}).layout.widgets
  const review=await chat.queue('review')
  assert.ok(!Object.hasOwn(chat.tool().parameters.properties,'widgets'))
  await assert.rejects(chat.call('layout',{...review,...layout({id:w.id,width:640})}),/未授权/)
  await chat.call('finish',review)
  const target=await chat.queue('layout'), current=await chat.call('current')
  assert.ok(!Object.hasOwn(chat.tool().parameters.properties.widgets.items.properties,'contentScale'))
  assert.ok(!Object.hasOwn(current.widgets[0],'contentScale'))
  const submit=patch=>chat.call('layout',{...target,revision:current.revision,reason:'改尺寸',...layout({id:w.id,...patch})})
  await assert.rejects(submit({contentScale:2}),/位置和布局/)
  await assert.rejects(submit({side:{contentScale:2}}),/位置和布局/)
  await submit({width:640,height:250})
  assert.deepEqual(desk.get(id).layout.widgets,[{...w,width:640,height:250}])
})
