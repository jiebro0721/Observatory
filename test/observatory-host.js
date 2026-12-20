import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { registerCommands } from '../server/commands.js'
import { createAccess } from '../server/access.js'
import { toolName } from '../server/project-tool.js'
import { instruction } from '../server/routines.js'
import { Workbench } from '../server/workbench.js'

export const message = (text,kind='user') => ({id: randomUUID(),role:'user',source:{kind},content:[{type:'text',text}]})

export function guardCall(guards, chat, name, args={}) {
  const exec = {...chat.exec(args), name, definition:{name}}
  for (const guard of guards) {
    const denial = guard(exec)
    if (denial) return denial
  }
}

export function reminder(project,id='daily') {
  const text = ['[SCHEDULE REMINDER]', 'This is a scheduled message from the user',
    `schedule_id_json: ${JSON.stringify(id)}`, 'occurrence_at: 2099-10-29T01:00:00.000Z',
    `reminder_prompt_json: ${JSON.stringify(instruction(project))}`].join('\n')
  return message(text,'schedule')
}

// Mirror the Host's order: insert, start turn, claim, capture tools, pre-step,
// commit step and user input, run guards, execute. All fixtures use a new DB.
export function fixture(t, options={}) {
  const parent = resolve(tmpdir())
  const dir = mkdtempSync(join(parent, 'observatory-project-tool-'))
  let now = 1000, sequence = 0
  const desk = new Workbench(dir, options.now ?? (() => ++now))
  const commands = new Map(), hooks = new Map(), providers = new Set(), agents = new Map(), guards = new Set()
  const add = (set, item) => { set.add(item); return () => set.delete(item) }
  const ctx = {
    agents: { get:id=>agents.get(id), turnBoundaryOf: session=>session.boundary },
    tools: { include:provider=>add(providers,provider), guard:fn=>add(guards,fn) },
    commands: { register(def) { commands.set(def.name,def); return () => commands.delete(def.name) } },
    on(name, fn) {
      const callbacks=hooks.get(name)??new Set()
      hooks.set(name,callbacks)
      callbacks.add(fn)
      return () => { callbacks.delete(fn); if(!callbacks.size)hooks.delete(name) }
    },
  }
  const emit = (name,...args) => {
    let result
    for(const fn of hooks.get(name)??[])result=fn(...args)
    return result
  }
  const routines = { assertSession: () => assert.fail('普通对话不应检查定时任务') }
  const access = createAccess(ctx,desk,routines,options)
  const removeCommands = registerCommands(ctx,desk,access)
  t.after(async () => {
    try {
      access.dispose()
      await removeCommands()
      assert.equal(commands.size + hooks.size + providers.size + guards.size, 0)
    } finally {
      desk.close()
      assert.equal(dirname(dir),parent)
      rmSync(dir,{recursive:true,maxRetries:3})
    }
  })
  function lookup(agent) {
    const all=[...providers].flatMap(provider=>provider.getAll(agent))
    const single=[...providers].map(provider=>provider.get(toolName,agent)).filter(Boolean)
    assert.deepEqual(single,all)
    assert.ok(all.length<=1)
    return all[0]
  }
  function session(id) {
    const boundary={lastTurn:0,openTurnStartSeq:null,lastStepBoundary:null}
    const inbox=[]
    let seq=0, previous, lastPrompt='', header, controller
    const agent={id,session:{id,header:{},boundary,requestHeader:()=>header},followup:insert,inject:insert,whenIdle:async()=>{},
      inbox:{get hasPending(){return inbox.length>0},remove(mid){
        const index=inbox.findIndex(m=>m.id===mid)
        if(index<0)return
        emit('agent/inbox/discarded',{agent,message:inbox.splice(index,1)[0]})
      }}}
    agents.set(id,agent)
    function insert(msg) {
      inbox.push(msg)
      emit('agent/inbox/inserted',{agent,message:msg})
      return msg
    }
    const event=(type,data)=>emit('session/event',agent.session,{type,data})
    function end(reason={kind:'completed'}) {
      if(boundary.openTurnStartSeq===null)return
      boundary.openTurnStartSeq=null
      event('turn/end',{turn:boundary.lastTurn,reason})
      lastPrompt=''
    }
    function claim(msg=inbox.shift(),steer=false) {
      if(!steer){
        end()
        controller=new AbortController()
        boundary.openTurnStartSeq=++seq
        ++boundary.lastTurn
        event('turn/start',{turn:boundary.lastTurn})
      }
      emit('agent/inbox/claimed',{agent,message:msg,turn:boundary.lastTurn})
      previous=lookup(agent)??previous
      return msg
    }
    async function prepare(messages) {
      const input={agent,turn:boundary.lastTurn,signal:controller.signal,messages}
      return emit('agent/pre-step',input,async()=>({kind:'enter',messages}))
    }
    function commit(messages) {
      const visible=lookup(agent)
      header={tools:visible?[{name:toolName}]:[]}
      boundary.lastStepBoundary={kind:'start',seq:++seq}
      event('step/start',{turn:boundary.lastTurn})
      lastPrompt=messages.flatMap(m=>m.content.map(block=>block.text)).join('\n')
      for(const m of messages) event('user/message',m)
    }
    async function next(msg,steer=false) {
      if(msg)insert(msg)
      const result=await prepare([claim(undefined,steer)])
      if(result.kind==='enter')commit(result.messages)
      return result
    }
    function exec(input,definition=lookup(agent)??previous,signal=new AbortController().signal) {
      return {name:toolName,agent,signal,definition,arguments:input,toolStep:{agent}}
    }
    async function call(action,args,signal) {
      const input={action,...args}
      const execution=exec(input,undefined,signal)
      for(const guard of guards){
        const denial=guard(execution)
        if(denial)throw new Error(denial)
      }
      const tool=execution.definition
      const value=await tool.execute(input,execution)
      const [block]=tool.output.render(input,value)
      assert.equal(block.type,'text')
      assert.deepEqual(JSON.parse(block.text),value)
      return value
    }
    function invoke(rawInput,extra={},name='ob') {
      const input={agent,rawInput,commandId:String(++sequence),...extra}
      event('command/run',{name,args:rawInput,commandId:input.commandId,source:{kind:'user'}})
      try { return commands.get(name).handler(input) }
      finally { event('command/done',{commandId:input.commandId}) }
    }
    function command(rawInput,extra,name) {
      const result=invoke(rawInput,extra,name)
      assert.equal(result.kind,'success',result.text)
      return result.text
    }
    async function enable() {
      assert.equal(inbox.length,0)
      command('on')
      const result=await next()
      assert.equal(result.kind,'enter')
      assert.equal(lookup(agent),undefined)
      assert.equal(access.status(id).on,true)
      end()
    }
    async function queue(rawInput) {
      if(!access.status(id).on)await enable()
      command(rawInput)
      assert.equal(inbox.length,1)
      const result=await next()
      assert.equal(result.kind,'enter')
      const text=result.messages[0].content[0].text
      assert.ok(text.includes(toolName))
      const {project,runId}=JSON.parse(text.match(/\{[^{}\n]+\}/)[0])
      assert.equal(desk.get(project).runs[0].id,runId)
      return {project,runId}
    }
    return {id,agent,inbox,insert,claim,prepare,commit,end,next,invoke,command,enable,queue,exec,call,
      tool:()=>lookup(agent),prompt:()=>lastPrompt,abort:()=>controller.abort(),boundary}
  }
  const edit=(project,action,data)=>desk.action({project,action,revision:desk.get(project).revision,...data})
  return {desk,edit,session,routines,commands,access,emit,guards,lookup}
}
