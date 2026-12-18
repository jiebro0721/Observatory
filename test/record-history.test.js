import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { serve } from '../index.js'
import { recordHistory, viewHistory } from '../server/record-history.js'
import { call } from '../ui/transport.js'
import { fixture } from './observatory-host.js'

test('保存、重读与 HTTP 往返只保留一份相邻重复的大字段，v1 与裁剪后的版本可分别恢复', async t=>{
  const {desk,edit}=fixture(t), {id:project}=desk.create({title:'版本测试'})
  const text='标记甲'.repeat(30000)
  const [r]=edit(project,'materials.save',{item:{title:'甲',text,type:'data',data:{sameAsNext:'字段原文',other:[1,2]}}}).records
  for(let i=0;i<13;i++)edit(project,'materials.batch',{operation:'tag',ids:[r.id],tag:`tag-${i}`})
  const get=()=>desk.get(project).records[0]
  const mirror=()=>readFileSync(join(desk.catalog.root,'projects',project,'project.json'),'utf8')
  assert.equal(get().history.length,10)
  assert.equal(mirror().split(text).length,2)
  const server=serve(input=>desk.action(input))
  let wire
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    assert.equal(url,'/observatory/project')
    const req=Object.assign([Buffer.from(opts.body)],{headers:opts.headers,method:opts.method})
    await server(req,{writeHead(status){assert.equal(status,200)},end(body){wire=body}},{principal:{kind:'owner'}})
    return {ok:true,json:async()=>JSON.parse(wire)}
  })
  const result=await call({action:'view',project})
  assert.equal(wire.split(text).length,2)
  assert.deepEqual(result.project.records[0],get())
  const change=await call({action:'materials.save',project,revision:result.project.revision,
    item:{id:r.id,type:'table',table:[['新内容']],text:'标记乙'.repeat(5000)}})
  assert.equal(wire.split(text).length,2)
  assert.deepEqual(change.records[0],get())
  const first=get().history[0]
  assert.equal(first.version,1)
  assert.deepEqual(first.data,{sameAsNext:'字段原文',other:[1,2]})
  const restored=edit(project,'materials.revert',{id:r.id,version:1}).records[0]
  assert.ok(restored.text===text)
  assert.deepEqual(restored.tags,[])
  assert.deepEqual(restored.history.at(-1).table,[['新内容']])
  assert.equal(restored.history.at(-1).data,undefined)
})

test('回收站的表格、字段和缺失值能无损往返，非法历史不得读取别的字段',()=>{
  const row={table:[['字段','值']],values:{k:'标题'},text:'A'.repeat(550)}
  const p={records:[],trash:[{...row,history:[{...row,text:''},structuredClone(row)]}],history:[{text:'布局'}]}
  const packed=viewHistory({project:p},true)
  assert.deepEqual(packed.project.trash[0].history[0],{text:'',sameAsNext:['table','values']})
  assert.deepEqual(viewHistory(JSON.parse(JSON.stringify(packed)),false),{project:p})
  for(const keys of [['id'],['__proto__'],['text','text'],[],['data'],'text']) {
    const broken={records:[{...row,history:[{sameAsNext:keys}]}]}
    assert.throws(()=>recordHistory(broken,false),/资料历史格式无效/)
  }
})

test('附件仅使用原有本机所有者入口，未认证或跨站请求不读取资料',async()=>{
  const server=serve(()=>assert.fail('不得触发读取'))
  for(const [kind,site] of [['viewer','same-origin'],['owner','cross-site']]){
    const request=Object.assign([Buffer.from('{"action":"attachment"}')],{method:'POST',headers:{
      'content-type':'application/json','x-observatory':'workbench','sec-fetch-site':site,
    }})
    let status
    await server(request,{writeHead(code){status=code},end(){}},{principal:{kind}})
    assert.equal(status,403)
  }
})
