import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { budgetView, normalizeBudget, normalizeIncrement } from '../server/budget.js'
import { applyRecords } from '../server/records.js'
import { Workbench } from '../server/workbench.js'

const custom = (queries,fetches,minutes) => ({tier:'custom',queries,fetches,minutes})
const url = 'https://example.org/source'

// No host, real clock or network. Two workbenches can share this isolated
// catalog so a reservation can lose a genuine SQLite revision race.
function fixture(t, budget) {
  const parent = resolve(tmpdir()), root = mkdtempSync(join(parent,'observatory-budget-'))
  const clock = {now:0}, desks = []
  const open = () => {
    const handle = new Workbench(root, () => clock.now)
    desks.push(handle)
    return handle
  }
  t.after(() => {
    for (const handle of desks) handle.close()
    assert.equal(dirname(root),parent)
    rmSync(root,{recursive:true,maxRetries:3})
  })
  const desk = open(), {id} = desk.create({title:'测试预算',budget,limits:{讲义:2}})
  desk.bind('a',id)
  const get = () => desk.get(id)
  const edit = (action, data) => desk.action({project:id,revision:get().revision,action,...data})
  const start = (meta={}) => desk.start(id,'a','查找讲义',undefined,{task:'search',active:true,...meta})
  const view = run => budgetView(get().runs.find(r=>r.id===run.id),clock.now)
  const search = (run,...queries) => desk.chargeBudget(id,'a',run.id,'web_search',{queries})
  const fetch = run => desk.chargeBudget(id,'a',run.id,'web_fetch',{url})
  const finish = run => {
    const p = get()
    Object.assign(p.runs.find(r=>r.id===run.id),{status:'completed',ended:clock.now,summary:'已整理'})
    desk.save(p)
  }
  return {clock,open,desk,id,get,edit,start,view,search,fetch,finish}
}

test('三档固定数值；旧工程按标准读取，不因打开工程改写旧文档', t => {
  const {desk,get,id,edit} = fixture(t)
  const standard = {tier:'standard',queries:30,fetches:60,minutes:10}
  assert.deepEqual(get().budget,standard)
  const old = get()
  delete old.budget
  const saved = desk.save(old)
  assert.deepEqual(get().budget,standard)
  assert.deepEqual(desk.resolve(old.code).budget,standard)
  assert.deepEqual(desk.catalog.get(id),saved)
  assert.deepEqual(edit('settings',{budget:{tier:'quick',queries:999}}).budget,{tier:'quick',queries:8,fetches:15,minutes:3})
  assert.deepEqual(edit('settings',{budget:{tier:'deep'}}).budget,{tier:'deep',queries:100,fetches:250,minutes:45})
  assert.deepEqual(edit('settings',{budget:custom(1000,5000,1440)}).budget,custom(1000,5000,1440))
  assert.deepEqual(edit('settings',{budget:custom(1,1,1)}).budget,custom(1,1,1))
  const before = get()
  for (const budget of [null,{},'quick',{tier:'constructor'},custom(0,1,1),custom(1,0,1),custom(1,1,0),
    custom(1001,1,1),custom(1,5001,1),custom(1,1,1441),custom(1.5,1,1),custom(1,'1',1),custom(1,1,NaN)]) {
    assert.throws(() => edit('settings',{budget,limits:{}}))
  }
  assert.deepEqual(get(),before)
})

test('只有含搜索的任务使用启动时的工程预算，定时跟进也按工程取值', t => {
  const {desk,id,start,edit,view} = fixture(t)
  for (const task of ['review','organize','layout','compare','component']) assert.equal(start({task}).budget,undefined)
  assert.equal(budgetView(start({task:'new',search:false})),undefined)
  const first = start({task:'new'})
  edit('settings',{budget:{tier:'quick'}})
  const second = start()
  assert.equal(view(first).tier,'standard')
  assert.equal(view(second).tier,'quick')
  desk.setRoutine(id,{id:'weekly',sessionId:'timer'})
  const scheduled = desk.start(id,'timer','跟进',undefined,{task:'update',deliveryId:'test',active:true})
  assert.deepEqual(view(scheduled).limits,{queries:8,fetches:15,minutes:3})
  assert.equal(desk.chargeBudget(id,'timer',scheduled.id,'web_fetch',{url}).used.fetches,1)
  assert.throws(() => desk.extendBudget(id,'timer',undefined,scheduled.id))
  desk.setRoutine(id,{id:'replaced',sessionId:'timer'})
  assert.throws(() => desk.chargeBudget(id,'timer',scheduled.id,'web_fetch',{url}))
})

test('查询按同批精确去重条数扣减，整批拒绝不扣费；原文、查询与渠道名额彼此独立', t => {
  const {desk,id,get,start,view,search,fetch} = fixture(t,custom(3,1,1))
  const run = start()
  assert.equal(search(run,'相同','相同').remaining.queries,2)
  assert.equal(search(run,'相同').remaining.queries,1)
  const before = get()
  assert.throws(() => search(run,'甲','乙'),/仅余 1/)
  assert.throws(() => search(run),/查询列表/)
  assert.throws(() => search(run,' '),/查询列表/)
  assert.throws(() => desk.chargeBudget(id,'a',run.id,'web_search',{queries:'非数组'}))
  assert.throws(() => desk.chargeBudget(id,'a',run.id,'web_fetch',{url:' '}))
  assert.throws(() => desk.chargeBudget(id,'a',run.id,'other',{}))
  assert.deepEqual(get(),before)
  assert.deepEqual(fetch(run).exhausted,['fetches'])
  assert.throws(() => fetch(run),/原文访问预算已用尽/)
  assert.deepEqual(search(run,'甲').exhausted,['queries','fetches'])
  assert.throws(() => search(run,'乙'),/查询预算已用尽/)
  const p = get()
  assert.deepEqual(p.runs[0].counts,{})
  const items = [1,2,3].map(n => ({channel:'讲义',url:url+n}))
  assert.equal(applyRecords(p,{runId:run.id,items,now:0}).limited,1)
  desk.save(p)
  assert.deepEqual(get().runs[0].counts,{讲义:2})
  assert.deepEqual(view(run).used,{queries:3,fetches:1,minutes:0})
})

test('不计排队，重复激活不重置，精确到时两个工具都拒绝，活跃追加不重开任务', t => {
  const {desk,id,clock,start,get,search,fetch,view} = fixture(t,custom(3,2,1))
  const run = start({task:'update',active:false})
  clock.now += 3_600_000
  assert.equal(view(run).used.minutes,0)
  assert.throws(() => search(run,'甲'),/尚未启用/)
  assert.throws(() => desk.extendBudget(id,'a',undefined,run.id))
  desk.activateBudget(id,'a',run.id)
  clock.now += 59_999
  assert.equal(desk.activateBudget(id,'a',run.id).remaining.minutes,1/60_000)
  search(run,'甲')
  clock.now++
  assert.throws(() => search(run,'乙'),/时长已用尽/)
  assert.throws(() => fetch(run),/时长已用尽/)
  assert.deepEqual(view(run).exhausted,['minutes'])
  clock.now += 10_000
  const extended = desk.extendBudget(id,'a',{queries:0,fetches:0,minutes:1},run.id)
  assert.equal(extended.id,run.id)
  assert.equal(extended.task,'update')
  assert.deepEqual(view(run).remaining,{queries:2,fetches:2,minutes:1})
  fetch(run)
  clock.now += 30_000
  desk.extendBudget(id,'a',undefined,run.id)
  assert.deepEqual(view(run).limits,{queries:6,fetches:4,minutes:3})
  assert.deepEqual(view(run).used,{queries:1,fetches:1,minutes:1.5})
  assert.equal(get().runs.length,1)
})

test('并发的旧快照不能覆盖已记账的批次，也不能授权剩余次数之外的调用', t => {
  const {desk,id,open,start,view,search} = fixture(t,custom(2,1,1))
  const run = start(), other = open(), save = desk.save.bind(desk)
  desk.save = p => {
    other.chargeBudget(id,'a',run.id,'web_search',{queries:['甲','乙']})
    return save(p)
  }
  assert.throws(() => search(run,'丙'),{code:'REVISION_CONFLICT'})
  desk.save = save
  assert.throws(() => search(run,'丙'),/已用尽/)
  assert.equal(view(run).used.queries,2)
  assert.deepEqual(budgetView(other.get(id).runs[0],0),view(run))
})

test('已完成续搜只授权搜索，沿用原始要求、预算和已收紧渠道，不重复发放余量', t => {
  const {desk,id,clock,start,get,edit,finish,search,fetch,view} = fixture(t)
  const first = start({task:'new',requestId:'old'})
  search(first,'甲','乙')
  fetch(first)
  const p = get()
  p.runs[0].limits.讲义 = 1
  applyRecords(p,{runId:first.id,items:[{channel:'讲义',url}],now:0})
  desk.save(p)
  clock.now += 90_000
  finish(first)
  const frozen = view(first)
  edit('settings',{budget:{tier:'quick'},limits:{讲义:10}})
  finish(start({task:'review'}))
  clock.now += 86_400_000
  assert.deepEqual(view(first),frozen)
  const second = desk.extendBudget(id,'a')
  assert.notEqual(second.id,first.id)
  assert.equal(second.requestId,undefined)
  assert.partialDeepStrictEqual(second,{continuedFrom:first.id,prompt:first.prompt,task:'search',limits:{讲义:1},counts:{讲义:1}})
  assert.deepEqual(view(second),{tier:'standard',limits:{queries:60,fetches:120,minutes:20},
    used:{queries:2,fetches:1,minutes:1.5},remaining:{queries:58,fetches:119,minutes:18.5},exhausted:[]})
  assert.equal(applyRecords(get(),{runId:second.id,items:[{channel:'讲义',url:url+'2'}],now:0}).limited,1)
  assert.throws(() => desk.extendBudget(id,'a'),/未结束/)
  clock.now += 600_000
  desk.activateBudget(id,'a',second.id)
  search(second,'丙')
  clock.now += 30_000
  finish(second)
  const third = desk.extendBudget(id,'a',{queries:5,fetches:0,minutes:0})
  assert.equal(third.continuedFrom,second.id)
  assert.deepEqual(view(third).remaining,{queries:62,fetches:119,minutes:18})
  assert.deepEqual(view(first),frozen)
})

test('不能借同工程其他对话、旧工程或旧的已完成任务绕过限制；停止和失败后不可续搜', t => {
  const {desk,id,start,get,edit,finish,search} = fixture(t)
  const other = desk.create({title:'另一个测试工程'})
  const run = start()
  desk.bind('b',id)
  assert.throws(() => desk.extendBudget(id,'b',undefined,run.id))
  assert.throws(() => desk.chargeBudget(id,'b',run.id,'web_fetch',{url}))
  desk.bind('a',other.id)
  assert.throws(() => search(run,'错位'))
  assert.throws(() => desk.extendBudget(id,'a',undefined,run.id))
  desk.bind('a',id)
  finish(run)
  assert.throws(() => desk.extendBudget(id,'b'))
  assert.throws(() => desk.extendBudget(other.id,'a'))
  assert.throws(() => desk.extendBudget(id,'a',undefined,run.id))
  const review = start({task:'review'})
  assert.throws(() => desk.extendBudget(id,'a'),/未结束/)
  finish(review)
  const next = desk.extendBudget(id,'a')
  edit('run.stop',{runId:next.id})
  assert.throws(() => desk.activateBudget(id,'a',next.id))
  assert.throws(() => desk.extendBudget(id,'a'))
  const last = start()
  desk.fail(id,last.id,'模拟失败')
  assert.throws(() => desk.extendBudget(id,'a'))
  assert.throws(() => search(last,'已结束'))
  assert.equal(get().runs.length,4)
})

test('追加须指定非负整数且至少有一项为正，拒绝无效追加不改变运行记录', t => {
  const {desk,id,start,finish,get} = fixture(t)
  finish(start())
  const before = get(), valid = {queries:1000,fetches:5000,minutes:1440}
  assert.deepEqual(normalizeIncrement(valid),valid)
  assert.deepEqual(normalizeBudget(),before.budget)
  for (const delta of [null,{},[],{queries:0,fetches:0,minutes:0},{...valid,queries:-1},
    {...valid,fetches:0.5},{...valid,minutes:'10'},{...valid,queries:1001},{...valid,fetches:5001},{...valid,minutes:1441}]) {
    assert.throws(() => desk.extendBudget(id,'a',delta))
  }
  assert.deepEqual(get(),before)
  assert.throws(() => desk.action({action:'extend',project:id,revision:before.revision}),/不支持/)
})
