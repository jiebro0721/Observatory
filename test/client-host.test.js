import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

// Exercise the adapter and the props it hands to App without loading DSH or
// creating any real Sessions. The build injects React in the enclosing factory.
const source = await readFile(new URL('../ui/host.jsx', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'jsx', format: 'esm' })
const shim = `const React = {
  createElement: (type, props) => ({ type, props }),
  useSyncExternalStore: (_, get) => get(), useMemo: fn => fn(), useEffect: fn => fn(),
}
const storage = new Map()
const localStorage = {getItem:k=>storage.get(k), setItem:(k,v)=>storage.set(k,v), removeItem:k=>storage.delete(k)}\n`
const { mount, clientModules } = await import(`data:text/javascript;base64,${Buffer.from(shim + code).toString('base64')}`)
const project = { id: 'a'.repeat(32) }
const path = 'C:\\library\\观测站'

function setup({ draft = 'applied', intent, limited = false, onBind } = {}) {
  const slots = new Map(), events = new Map(), disposers = [], calls = [], tabs = []
  let active = 'original', currentPanel = null, onChange, onSelect, definition, decoration, close
  let navigation = new AbortController()
  const ids = ['original', 'archived']
  const session = id => { active = id; onChange?.() }
  const ctx = {
    effect: install => disposers.push(install()),
    get(key) { return this[key] },
    inject(keys, install) { if (keys.every(k => this[k])) install(this) },
    on(name, fn) { events.set(name, fn); disposers.push(() => events.delete(name)) },
    slots: {
      inject: (_, install) => disposers.push(install()),
      register(meta, render) { slots.set(meta.name, { meta, render }); return () => slots.delete(meta.name) },
    },
    layout: {
      beginNavigation() { navigation.abort(); navigation = new AbortController(); return navigation.signal },
      panelInfo: { getSnapshot: () => ({ activePanelId: currentPanel }), subscribe(fn) { onSelect = fn; return () => { onSelect = null } } },
      selectPanel(id) { currentPanel = id; navigation.abort(); onSelect() },
    },
    sidebarRight: {
      mounted: { getSnapshot: () => active, subscribe(fn) { onChange = fn; return () => { onChange = null } } },
      openTab(kind, { params }) { assert.equal(kind, definition.kind); tabs.push(params) },
      registerCloseHandler(_, fn) { close = fn; return () => { close = null } },
    },
    sidebarRightTabs: { register(meta) { definition = meta; return () => { definition = null } } },
    commandUi: { decorate(spec) { decoration = spec; return () => { decoration = null } } },
    workspaces: {
      list: { getSnapshot: () => ({ phase: 'ready', archivedSessionIds: ['archived'] }) },
      create(input) { calls.push(input); return { workspaceId: 'shared' } },
    },
    sessions: {
      list: { getSnapshot: () => ({ phase: 'ready', ids }) },
      create(input) { calls.push(input); const id = `fresh-${ids.length}`; ids.push(id); return id },
      using(id, options, run) {
        calls.push(['retain', id])
        try { return run({ binding: { sessionId: id, session: { getSnapshot: () => ({ blank: true }) } } }) }
        finally { calls.push(['release', id]) }
      },
    },
    conversation: { input: { requestDraftInitialization(binding, options) { calls.push([binding.sessionId, options]); return draft } } },
    uiWorkspace: { openSession(id) { calls.push(['open', id]); session(id); ctx.layout.selectPanel(null) } },
  }
  if (limited) { delete ctx.sidebarRight; delete ctx.conversation }
  async function call(payload) {
    calls.push(payload)
    if (payload.action === 'workspace') return { path }
    if (payload.action === 'bind') return onBind?.()
    if (payload.action === 'intent') return intent?.()
  }
  mount(ctx, { App: 'App', Icon: 'Icon', t: text => text, call })
  const main = () => slots.get('main').render().props
  const command = (id = active, name = 'observatory', kind = 'success') => events.get('command/executed')(id, name, { kind })
  return { host: main().host, calls, slots, ctx, tabs, session, command, decoration, main, close,
    dispose() {
      for (const fn of disposers.reverse()) fn()
      assert.equal(slots.size + events.size, 0)
      assert.ok(!definition && !decoration && !onChange && !onSelect && !close)
    },
  }
}

test('fresh sessions use only the shared workspace, bind, retain, prefill and navigate in order', async () => {
  const { host, calls, tabs, slots, dispose } = setup()
  assert.equal(slots.size, 5)
  assert.deepEqual(calls, [])
  const prompt = '  原文\n第二行  '
  const id = await host.newSession(project, prompt)
  assert.deepEqual(calls, [{ action: 'workspace' }, { path }, { workspaceId: 'shared' },
    { action: 'bind', sessionId: id, project: project.id }, ['retain', id],
    [id, { prompt, whenDraftExists: 'keep' }], ['open', id], ['release', id]])
  const next = await host.newSession({ id: 'b'.repeat(32) }, 'next')
  assert.notEqual(id, next)
  assert.deepEqual(tabs.map(tab => tab.sessionId), [id, next])
  await host.ask('original', 'citation')
  assert.deepEqual(calls.at(-3), ['original', { prompt: 'citation', whenDraftExists: 'append' }])
  dispose()
})

test('draft refusal, failed binding and inaccessible conversations do not navigate', async () => {
  for (const draft of ['blocked', 'preserved']) {
    const { host, calls, tabs, dispose } = setup({ draft })
    await assert.rejects(host.newSession(project, 'keep me'), /输入框/)
    assert.equal(calls.at(-1)[0], 'release')
    assert.equal(tabs.length, 0)
    assert.throws(() => host.openSession('archived', project.id))
    assert.throws(() => host.openSession('absent', project.id))
    dispose()
  }
  const { host, calls } = setup({ onBind: () => { throw Error('offline') } })
  await assert.rejects(host.newSession(project, 'text'), /offline/)
  assert.equal(calls.at(-1).action, 'bind')
})

test('only successful local commands may navigate; ignore late and duplicate responses', async () => {
  const pending = Promise.withResolvers()
  const { command, session, calls, tabs, decoration, dispose } = setup({ intent: () => pending.promise })
  await command('original', 'other')
  await command('original', 'observatory', 'error')
  await command('elsewhere')
  assert.deepEqual(calls, [])
  const late = command()
  session('second')
  pending.resolve({ mode: 'list', query: 'term', nonce: 'request' })
  await late
  assert.equal(tabs.length, 0)
  session('original')
  await command()
  await command()
  assert.deepEqual(tabs, [{ sessionId: 'original', mode: 'list', query: 'term', nonce: 'request' }])
  decoration.ui.run({ sessionId: 'original' })
  assert.equal(tabs.at(-1).mode, 'list')
  dispose()
})

test('preview is restored by session and tab until closed, never changing binding', () => {
  const { host, tabs, slots, close, calls, main, ctx, dispose } = setup()
  const body = slots.get('sidebar.right.pane.tab').render
  const tab = { id: 't1', navigation: {} }
  const render = sessionId => body({ sessionId, useTabInfo: () => ({ tab }) }).props
  host.openPanel('original', project.id, 'preview')
  tab.navigation.params = tabs[0]
  assert.equal(render('original').request.mode, 'preview')
  assert.deepEqual(render('second').request, {})
  tab.navigation.params = undefined
  assert.equal(render('original').request.project, project.id)
  assert.deepEqual(render('second').request, {})
  close('original', tab)
  assert.deepEqual(render('original').request, {})
  host.openMain(project.id)
  assert.equal(main().request.project, project.id)
  host.openMain(project.id,{preview:true,selected:'a1',filter:'原件'})
  assert.equal(main().request.mode,'preview')
  assert.equal(main().request.view.selected,'a1')
  assert.equal(main().request.view.filter,'原件')
  ctx.layout.selectPanel(null)
  assert.deepEqual(main().request, {})
  assert.deepEqual(calls, [])
  dispose()
})

test('use readable session names and retain editing when entering from manual creation', () => {
  const {host,ctx,tabs,dispose}=setup()
  assert.equal(host.sessionTitle('session-12345678-long'),'对话 · 12345678')
  ctx.sessions.list.getSnapshot=()=>({byId:{original:{title:'备课讨论'}}})
  assert.equal(host.sessionTitle('original'),'备课讨论')
  host.openPanel('original',project.id,'panel',true)
  assert.equal(tabs[0].editing,true)
  dispose()
})

test('manual workbench survives missing optional services', async () => {
  const { host, slots, calls, dispose } = setup({ limited: true })
  assert.deepEqual([...slots.keys()], ['sidebar.panellist', 'main'])
  assert.ok(clientModules.includes('@deepseek-ai/dsh-client-ui-sidebar-right'))
  await assert.rejects(host.newSession(project, 'text'), /DSH/)
  assert.deepEqual(calls, [])
  dispose()
})

test('wait for sidebar adoption, and cancel retries on session change or disposal', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { host, ctx, session, dispose } = setup()
  let attempts = 0
  ctx.sidebarRight.openTab = () => {
    if (++attempts !== 2) throw new Error('sidebarRight: no session surface is mounted')
  }
  host.openSession('original', project.id)
  assert.equal(attempts, 1)
  t.mock.timers.tick(25)
  assert.equal(attempts, 2)
  host.openPanel('original', project.id)
  session('another')
  session('original')
  t.mock.timers.tick(1000)
  assert.equal(attempts, 3)
  host.openPanel('original', project.id)
  dispose()
  t.mock.timers.tick(1000)
  assert.equal(attempts, 4)
})

test('slow bind cannot hijack a later user navigation or a disposed plugin', async () => {
  for (const unload of [false, true]) {
    const binding = Promise.withResolvers(), started = Promise.withResolvers()
    const { host, ctx, calls, tabs, dispose } = setup({ onBind: () => { started.resolve(); return binding.promise } })
    const pending = host.newSession(project, 'prompt')
    await started.promise
    if (unload) dispose()
    else ctx.layout.selectPanel('plugins')
    binding.resolve()
    if (unload) await assert.rejects(pending)
    else { await pending; dispose() }
    assert.equal(calls.some(call => call[0] === 'open'), false)
    assert.equal(tabs.length, 0)
  }
})
