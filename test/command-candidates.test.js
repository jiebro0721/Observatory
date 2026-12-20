import test from 'node:test'
import assert from 'node:assert/strict'
import { controls, tasks } from '../server/tasks.js'
import { commandEnglish, mountCommandCandidates } from '../ui/command-candidates.js'
import { fixture } from './observatory-host.js'

function registry(t, translate = key => key) {
  let source, dispose
  mountCommandCandidates({ inject(keys, mount) {
    assert.deepEqual(keys, ['inputTriggers', 'sessions'])
    mount({
      sessions: { subagentAddress: id => id === 'child' ? {} : undefined },
      inputTriggers: { registerSource(value) {
        assert.equal(source, undefined)
        source = value
        return () => { source = undefined }
      } },
      effect: fn => { dispose = fn() },
    })
  } }, translate)
  t.after(() => { dispose(); assert.equal(source, undefined) })
  const candidates = (query = 'ob', position = 'leading', sessionId = 'main', signal = new AbortController().signal) =>
    source.candidates({ sessionId }, { query, position, signal })
  return { source, candidates }
}

test('一层原生候选包含全部操作，主命令仍由 DSH 提供。选中只填草稿', async t => {
  const { source, candidates } = registry(t)
  assert.equal(source.trigger, '/')
  const rows = await candidates()
  const expected = Object.keys({ ...controls, ...tasks }).map(key => `/ob ${key}`)
  assert.deepEqual(rows.map(row => row.name).sort(), expected.sort())
  for (const row of rows) {
    assert.match(row.description, /\p{Script=Han}/u)
    assert.equal(row.drill, undefined)
    assert.deepEqual(source.onPick({ candidate: row }), { text: row.name + ' ' })
  }
  const en = registry(t, key => commandEnglish[key])
  for (const row of await en.candidates()) assert.match(row.description, /^[A-Z]/)
})

test('不接管空格或发信，不在行内、子对话、其他命令或已取消的查询中给出候选', async t => {
  const { source, candidates } = registry(t)
  for (const key of ['matchEnter', 'matchSpace', 'matchClaim', 'lexicon']) assert.equal(source[key], undefined)
  for (const query of ['', 'o', 'ob ', 'ob new', 'observable', 'ob-', 'duck']) assert.deepEqual(await candidates(query), [])
  assert.deepEqual(await candidates('ob', 'inline'), [])
  assert.deepEqual(await candidates('ob', 'leading', 'child'), [])
  assert.deepEqual(await candidates('ob', 'leading', 'main', AbortSignal.abort()), [])
})

test('从候选得到的原文通过现有命令入口提交，保留用途、权限与撤销', async t => {
  const { source, candidates } = registry(t)
  const { session, desk, access } = fixture(t)
  const chat = session('main')
  const rows = await candidates()
  function choose(key) {
    return source.onPick({ candidate: rows.find(row => row.name === `/ob ${key}`) }).text.slice('/ob '.length)
  }
  const enable = choose('on')
  assert.equal(access.status(chat.id).on, false)
  chat.command(enable)
  await chat.next()
  chat.end()
  const start = choose('new')
  assert.equal(desk.overview().projects.length, 0)
  const { project } = await chat.queue(start + '只建空白工程，记录月相')
  assert.equal(desk.current(chat.id).id, project)
  assert.equal(desk.get(project).runs[0].task, 'new')
  chat.command(choose('off'))
  assert.equal(access.status(chat.id).on, false)
  assert.equal(chat.tool(), undefined)
})
