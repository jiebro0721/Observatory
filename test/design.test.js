import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { Worker } from 'node:worker_threads'
import { cleanDesign } from '../server/design.js'
import { canEditField, canInteract, chooseActions, conditionWorkerSource, decide, editValue, fieldValue, operands, performActions } from '../ui/design-interaction.js'

const field={id:'price',type:'field',field:'values.cost',parent:'group'}
const group={id:'group',type:'container',layout:'column'}
const rule={match:'all',when:[{field:'values.cost',op:'lte',value:'10'},{field:'unread',op:'eq',value:'true'}],
  then:['read','toggle:group','detail'],else:['star']}
const button={id:'open',type:'button',interaction:rule}
const schema={nodes:[field,group,button]}
const record={id:'private-id',title:'private-title',unread:true,values:{cost:7.5,private:'not projected'},history:[1,2]}

test('可选设计保持旧结构，规范化支持扁平嵌套、八种类型和稳定的导入导出',()=>{
  assert.equal(cleanDesign(undefined),undefined)
  const input={nodes:[...schema.nodes,{type:'image',id:'img'},{type:'line',id:'line'},
    {type:'text',id:'tip',text:'hello'},{type:'switch',id:'star'},{type:'shape',id:'shape',hidden:true}]}
  const d=cleanDesign(input)
  assert.deepEqual([d.width,d.height,d.layout,d.nodes.length],[360,220,'free',8])
  assert.equal(d.nodes[0].field,field.field)
  assert.deepEqual(d.nodes[6].interaction.then,['star'])
  assert.deepEqual(d,cleanDesign(JSON.parse(JSON.stringify(d))))
  d.nodes[2].interaction.when[0].value='0'
  assert.equal(rule.when[0].value,'10')
  const nodes=Array.from({length:64},(_,i)=>({type:'text',id:`n${i}`}))
  assert.equal(cleanDesign({width:120,height:1600,nodes}).nodes.length,64)
  assert.throws(()=>cleanDesign({nodes:[...nodes,button]}))
})

test('拒绝跨实例数据、非法键、原型链、访问器与越界尺寸',()=>{
  let touched=false
  const getter=Object.defineProperty([],'0',{get(){ touched=true },enumerable:true})
  for (const invalid of [null,false,{},Object.create(schema),{nodes:getter},{nodes:[,]},
    {...schema,width:119},{...schema,height:1601},{...schema,width:'300'},{...schema,project:'secret'},
    {...schema,record},{...schema,disabled:true},{...schema,background:'url(https://example.test)'},
    {...schema,layout:'grid'},JSON.parse('{"nodes":[],"__proto__":{}}')]) assert.throws(()=>cleanDesign(invalid))
  for (const invalid of [{id:'constructor'},{id:'a/b'},{id:'a'.repeat(33)},{type:'script'},{x:-1},{y:2.2},
    {w:Infinity},{h:0},{radius:null},{hidden:1},{color:'red'},{field:'values.__proto__'},{field:'history'},
    {field:'values.cost.secret'},{field:'id'},{attributes:{}},{onclick:'star'},{text:'persisted value'},
    {get field(){ touched=true }}]) {
    const copy=Object.defineProperties({...field},Object.getOwnPropertyDescriptors(invalid))
    assert.throws(()=>cleanDesign({nodes:[copy,group]}))
  }
  assert.equal(touched,false)
  for (const node of [{type:'image',src:'https://example.test/'},{type:'shape',style:{}},
    {type:'text',text:'x'.repeat(501)},{type:'text',text:'\u202eabc'},{type:'button',url:'file:///'},
    {type:'switch',field:'other'}]) assert.throws(()=>cleanDesign({nodes:[{id:'a',...node}]}))
})

test('设计检查父节点、重复编号、层数和动作目标',()=>{
  const nodes=Array.from({length:5},(_,i)=>({id:`n${i}`,type:'container',...(i && {parent:`n${i-1}`})}))
  assert.doesNotThrow(()=>cleanDesign({nodes}))
  for (const invalid of [[field],[field,group,group],[group,{...group,id:'x',parent:'x'}],
    [{...group,parent:'other'},{...group,id:'other',parent:'group'}],
    [field,{...group,type:'text',layout:undefined}],[...nodes,{...field,parent:'n4'}],[button]]) {
    assert.throws(()=>cleanDesign({nodes:invalid}))
  }
})

test('交互语法限制字段、条件、数量和可调用操作',()=>{
  for (const invalid of [null,[],{match:'some'},{when:'read'},{then:[] ,script:'code'},
    {else:['star:record']},{then:['open']},{then:['read:other']},{then:['hide:group:record']},{then:[{}]},
    {then:['show:missing']},{then:Array(7).fill('detail')},{when:Array(7).fill(rule.when[0])},
    ...[{field:'project'},{op:'exec'},{value:'1'.repeat(121)},{op:'filled',value:'secret'}]
      .map(part=>({when:[{...rule.when[0],...part}]}))]) {
    const interaction=invalid && !Array.isArray(invalid) ? {...rule,...invalid} : invalid
    assert.throws(()=>cleanDesign({nodes:[group,{...button,interaction}]}))
  }
})

test('只投影当前条件涉及的标量，缺失值不读取其他对象，禁止过长操作数',()=>{
  assert.deepEqual(operands(rule,record,false),['all',[['lte','7.5','10'],['eq','true','true']]])
  assert.equal(fieldValue(record,'id'),'')
  assert.equal(fieldValue(record,'history'),'')
  assert.equal(fieldValue({values:Object.create({cost:2})},field.field),'')
  assert.equal(fieldValue(Object.create(record),field.field),'')
  const long={text:'x'.repeat(12001)}
  assert.deepEqual(operands({match:'any',when:[{field:'text',op:'filled'}]},long),['any',[['filled','1','']]])
  assert.throws(()=>operands({match:'all',when:[{field:'text',op:'eq',value:'X'}]},long))
  assert.equal(decide(operands({match:'all',when:[{field:'checked',op:'eq',value:'false'}]},record,false)),true)
})

test('资料说明可绑定和判断，待更新状态不参与设计，说明不能通过字段或动作写入',()=>{
  const slot={id:'info',type:'field',field:'explanation'}
  const interaction={when:[{field:'explanation',op:'filled'}],then:['detail']}
  const design=cleanDesign({nodes:[slot,{...button,interaction}]})
  const condition=design.nodes[1].interaction
  const item={text:'原文',explanation:'说明',explanationStale:true,values:{explanation:'手填'}}
  assert.equal(fieldValue(item,design.nodes[0].field),'说明')
  assert.equal(fieldValue(item,'explanationStale'),'')
  assert.equal(fieldValue(item,'values.explanation'),'手填')
  assert.equal(decide(operands(condition,item)),true)
  for (const old of [{text:'原文'},Object.create(item),{explanation:false},{explanation:0},{explanation:'  '}]) {
    assert.equal(fieldValue(old,'explanation'),'')
    assert.equal(decide(operands(condition,old)),false)
  }
  for (const key of ['explanation','explanationStale','unread','values.__proto__']) assert.equal(canEditField(key),false)
  for (const key of ['text','title','values.explanation']) assert.equal(canEditField(key),true)
  for (const node of [{...slot,field:'explanationStale'},{...slot,explanation:'写入'},
    {...button,interaction:{...interaction,then:['edit:explanation']}},
    {...button,interaction:{...interaction,when:[{field:'explanationStale',op:'filled'}]}}]) {
    assert.throws(()=>cleanDesign({nodes:[node]}))
  }
})

test('固定 Worker 源在独立线程判断条件，只返回布尔分支',{timeout:5000},async t=>{
  const wrapper=`import { parentPort } from 'node:worker_threads'
    const self = {postMessage:value=>parentPort.postMessage(value)}
    ${conditionWorkerSource}
    parentPort.on('message',data=>self.onmessage({data}))`
  const worker=new Worker(new URL('data:text/javascript,'+encodeURIComponent(wrapper)))
  t.after(()=>worker.terminate())
  for (const [packet,expected] of [[operands(rule,record),true],[operands(rule,{...record,unread:false}),false],
    [operands({...rule,match:'any'},{...record,unread:false}),true],[['all',[]],true],
    [['any',[['contains','window.eval(x)','eval']]],true],[['all',[['gt','','-1']]],false],
    [['all',[['gt','4','3'],['lt','4','5'],['gte','4','4'],['ne','4','5'],['empty','',''],['filled','0','']]],true],
    [['all',[['bad','1','2']]],null],[['any',[['eq','x','x'],['exec','x','y']]],null],
    [['all',Array(7).fill(['eq','',''])],null],[['all',[[{},0,null]]],null],[{then:['read']},null]]) {
    const reply=once(worker,'message')
    worker.postMessage(packet)
    assert.deepEqual(await reply,[expected])
  }
})

test('无资料编号、只读和实例停用都禁止交互，字段值区分 0、false 和清空',()=>{
  assert.equal(canInteract(record),true)
  assert.equal(canInteract(record,true,false),false)
  assert.equal(canInteract(record,false,true),false)
  for (const id of [undefined,'','  ',null,123]) assert.equal(canInteract({id}),false)
  assert.equal(canInteract({},false,false,true),true)
  assert.equal(canInteract({},true,false,true),false)
  assert.equal(editValue(undefined,''),'')
  assert.equal(editValue('boolean','false'),false)
  assert.equal(editValue('number','0'),0)
  assert.equal(editValue('number','-3.5'),-3.5)
  assert.equal(editValue('text','0'),'0')
  for (const type of ['text','date','number','boolean','url']) assert.equal(editValue(type,''),null)
  assert.throws(()=>editValue('boolean','no'))
  assert.throws(()=>editValue('number','1e999'))
})

test('隔离消息校验、取消、并发限制和资源清理',async t=>{
  const workers=[]
  const previous=Object.getOwnPropertyDescriptor(globalThis,'Worker')
  t.after(()=>{
    if (previous) Object.defineProperty(globalThis,'Worker',previous)
    else delete globalThis.Worker
  })
  globalThis.Worker=class {
    constructor(url){ assert.match(url,/^blob:/); workers.push(this) }
    postMessage(packet){ assert.deepEqual(packet,operands(rule,record)) }
    terminate(){ this.done=true }
  }
  const controller=new AbortController()
  const start=()=>chooseActions(rule,record,false,controller.signal)
  const calls=[start(),start(),start(),start()]
  await assert.rejects(start())
  workers[0].onmessage({data:true})
  workers[1].onmessage({data:false})
  workers[2].onmessage({data:{actions:['star']}})
  controller.abort()
  assert.deepEqual(await calls[0],rule.then)
  assert.deepEqual(await calls[1],rule.else)
  await assert.rejects(calls[2])
  await assert.rejects(calls[3])
  await assert.rejects(start())
  assert.equal(workers.length,4)
  assert.ok(workers.every(w=>w.done))
})

test('动作按序执行，只回调当前资料的操作，切换或停用后不继续',async()=>{
  const controller=new AbortController(), steps=[]
  const handlers={signal:controller.signal,onAction:async action=>{
    steps.push(action)
    if (action==='star') controller.abort()
  },detail:()=>steps.push('detail'),visibility:(op,id)=>steps.push([op,id])}
  await performActions([...rule.then,'delete','star','read','detail'],handlers)
  assert.deepEqual(steps,['read',['toggle','group'],'detail','star'])
})
