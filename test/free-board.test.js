import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transform } from 'esbuild'
import { arrange, reviseLayout, restoreLayout } from '../server/layout.js'
import { bindRecords, duplicateWidgets, patchFrames, placeWidgets, projectFrames, transformFrames } from '../ui/board-math.js'

const source = file => readFile(new URL(`../ui/${file}`, import.meta.url), 'utf8')
const library = { components: [], templates: [] }
const specimen = () => ({
  id: 'board-tests', history: [], allowed: [], records: [{ id: 'first', version: 1 }, { id: 'second', version: 4 }],
  layout: { columns: 2, widgets: [
    { id: 'a', type: 'cards', title: '资料卡', locked: false, recordIds: ['first'], excluded: ['second'] },
    { id: 'b', type: 'timeline', title: '时间线', locked: true },
  ] },
})

test('画板 JSX 能独立转换，界面文案包含英文，样式取自宿主主题并限制于 .obv', async () => {
  const jsx = await source('free-board.jsx')
  const script = await transform(jsx, { loader: 'jsx', target: 'es2022' })
  assert.deepEqual(script.warnings, [])
  assert.match(script.code, /export function FreeBoard/)
  const [, dictionary, body] = jsx.match(/export const boardEnglish = \{([\s\S]*?)\n\}([\s\S]*)/)
  const translations = new Set([...dictionary.matchAll(/'([^']+)':\s*'[^']+'/g)].map(m => m[1]))
  for (const [, text] of body.matchAll(/\bt\('([^']+)'\)/g)) {
    assert.ok(translations.has(text), `缺少英文词条 ${text}`)
  }
  const css = await source('free-board.css')
  const result = await transform(css, { loader: 'css', target: 'es2022' })
  assert.deepEqual(result.warnings, [])
  assert.doesNotMatch(css, /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?)\(|:root\b|\b(?:html|body)\s*\{/i)
  for (const rule of result.code.matchAll(/^\s*([^@{}\s].*?)\s*\{/gm)) assert.match(rule[1], /^\.obv\b/)
})

test('真实保存协议只提交一次侧栏缩放，主布局、旧版锁定项与撤销重做均保留', () => {
  const project = specimen()
  const original = structuredClone(project.layout)
  const [a] = projectFrames(project.layout, true)
  const resized = transformFrames([a], { x: 48, y: 32 }, { edge: 'nw' })
  const input = patchFrames(project.layout, resized.frames, true)
  const saved = arrange(project, input, library)
  reviseLayout(project, saved, '调整尺寸', 'user', 10)
  assert.equal(project.history.length, 1)
  assert.equal(project.layout.widgets[0].x, undefined)
  assert.deepEqual(project.layout.widgets[1], original.widgets[1])
  assert.equal(projectFrames(project.layout, true)[0].x, 48)
  restoreLayout(project)
  assert.deepEqual(project.layout, original)
  restoreLayout(project, true)
  assert.deepEqual(project.layout, saved)
})

test('拖入资料、跨画板粘贴与移除源实例可连续保存，不影响资料及锁定项投影', () => {
  const project = specimen()
  const old = projectFrames(project.layout)[1]
  const options = { point: { x: -20, y: 15 }, ids: ['first', 'second'], board: 'sheet2', top: 2 }
  const path = placeWidgets('path', options)
  const [a, b] = project.layout.widgets
  const first = bindRecords(a, ['second'], project.records)
  const boards = [{ id: 'main', title: '一' }, { id: 'sheet2', title: '二' }]
  project.layout = arrange(project, { columns: 2, boards, widgets: [first, b, ...path] }, library)
  const [frame] = projectFrames(project.layout)
  const clone = duplicateWidgets([frame], { ...options, offset: { x: 20, y: 30 } })
  project.layout = arrange(project, { ...project.layout, widgets: [...project.layout.widgets, ...clone] }, library)
  const copy = project.layout.widgets.at(-1)
  assert.notEqual(copy.id, a.id)
  assert.deepEqual(copy.recordIds, ['first', 'second'])
  assert.deepEqual(copy.excluded, [])
  assert.equal(copy.board, 'sheet2')
  project.layout = arrange(project, { ...project.layout, widgets: project.layout.widgets.slice(1) }, library)
  const [locked] = projectFrames(project.layout)
  assert.deepEqual([locked.x, locked.y, locked.z], [old.x, old.y, old.z])
  assert.deepEqual(project.records.map(r => r.id), ['first', 'second'])
})

// Exercise the handlers supplied by FreeBoard with the same lightweight JSX approach as client-host.test.js.
// DOM layout and effects are deliberately excluded. The saved payloads go through the real layout validator.
const hooks = `
  let index, state
  const requestAnimationFrame = () => {}
  const memory = new Map()
  const localStorage = { getItem: key => memory.get(key), setItem: (key, value) => memory.set(key, value), removeItem: key => memory.delete(key) }
  const window = { getSelection: () => null }
  function useSlot(init) {
    const i = index++
    if (!(i in state)) state[i] = init()
    return [state[i], value => { state[i] = typeof value === 'function' ? value(state[i]) : value }]
  }
  const React = {
    createElement: (type, props, ...children) => ({type, props:{...props,children}}),
    useState: init => useSlot(() => typeof init === 'function' ? init() : init),
    useRef: value => useSlot(() => ({current:value}))[0], useCallback: fn => fn, useMemo: fn => fn(),
    useEffect() {}, useLayoutEffect() {},
  }
  const Icon = 'icon'
  export function draw(props, slots) {
    index = 0
    state = slots
    const board = FreeBoard(props)
    return board.type(board.props)
  }
`
const compiled = await transform(await source('free-board.jsx'), { loader: 'jsx', format: 'esm' })
const moduleSource = hooks + compiled.code.replace(/import\s*\{\s*Icon\s*\}\s*from\s*['"].\/icons\.jsx['"];?/, '')
  .replace(/from "(\..*?\.js)"/g, (_, path) => `from "${new URL(path, new URL('../ui/', import.meta.url)).href}"`)
const { draw } = await import(`data:text/javascript;base64,${Buffer.from(moduleSource).toString('base64')}`)

function harness(overrides = {}, measured) {
  const calls = [], drops = [], views = [], slots = []
  const props = {
    t: text => text, project: { ...specimen(), revision: 1 }, library, renderWidget: w => w.id,
    view: { board: 'main', selected: ['a'], zoom: 2, x: 10, y: 20, grid: false, snap: false },
    onView: next => views.push(JSON.parse(JSON.stringify(next))), onDropRecords: (...args) => drops.push(args),
    act: async payload => {
      calls.push(payload)
      if (payload.action === 'layout') props.project = { ...props.project, layout: arrange(props.project, payload.layout, library) }
      return props.project
    }, ...overrides,
  }
  function render() {
    const root = draw(props, slots).props, nodes = []
    if (measured) {
      const size = slots.find(slot => slot?.width === 0 && slot?.height === 0)
      if (size) {
        Object.assign(size, measured)
        return render()
      }
    }
    function walk(node) {
      if (Array.isArray(node)) return node.forEach(walk)
      if (!node?.props) return
      nodes.push(node.props)
      walk(node.props.children)
    }
    walk({ props: root })
    const stage = nodes.find(p => p.className === 'fb-viewport')
    stage.ref.current = { focus() {}, getBoundingClientRect: () => ({ left: 5, top: 10 }) }
    return { root, stage, nodes, button: label => nodes.find(p => p.label === label && p.onClick) }
  }
  return { props, calls, drops, views, render }
}

const eventAt = (id, x, y) => ({
  target: { closest: selector => selector === '.fb-frame' && id ? { dataset: { widgetId: id } } : null,
    setPointerCapture() {}, hasPointerCapture() { return false } },
  clientX: x, clientY: y, button: 0, pointerId: 1, nativeEvent: {}, preventDefault() {}, stopPropagation() {},
})
const settle = () => new Promise(resolve => setImmediate(resolve))
async function placeClick(render, event = eventAt(null, 100, 100)) {
  render().stage.onPointerDownCapture(event)
  await render().stage.onPointerUp(event)
}

test('直接拖动空白处平移，单击清空选择，Shift 拖动和框选工具保留框选能力',async()=>{
  const {render,calls,views}=harness()
  async function drag(from,to,keys={}){
    render().stage.onPointerDownCapture({...eventAt(null,...from),...keys})
    render().stage.onPointerMove({...eventAt(null,...to),...keys})
    await render().stage.onPointerUp({...eventAt(null,...to),...keys})
    return views.at(-1)
  }
  const pan=await drag([20,20],[120,90])
  assert.deepEqual([pan.x,pan.y,pan.zoom,pan.selected],[110,90,2,['a']])
  const cleared=await drag([35,50],[35,50])
  assert.deepEqual(cleared.selected,[])
  const box=await drag([40,50],[150,170],{shiftKey:true})
  assert.deepEqual([box.x,box.y,box.selected],[110,90,['a']])
  render().button('框选组件').onClick()
  assert.deepEqual((await drag([1100,90],[1190,180])).selected,['b'])
  assert.equal(calls.length,0)
})

test('双击组件的缩放控件或在平移模式双击标题时不会打开重命名框',()=>{
  const {render}=harness()
  const event=eventAt('a',100,100), title=event.target.closest
  const renaming=()=>render().nodes.some(item=>item['aria-label']==='组件名称')
  for (const control of ['.fb-content-zoom','select','button']) {
    event.target.closest=selector=>selector.split(',').includes(control)||title(selector)
    render().stage.onDoubleClick(event)
    assert.equal(renaming(),false)
  }
  event.target.closest=title
  render().button('拖动任意位置平移').onClick()
  render().stage.onDoubleClick(event)
  assert.equal(renaming(),false)
  render().button('拖动任意位置平移').onClick()
  render().stage.onDoubleClick(event)
  assert.equal(renaming(),true)
})

test('从标题栏缩放只改内容比例，Shift 拖角点同步缩放宽高，普通拖角点保持内容比例',async()=>{
  const {render,calls,props}=harness()
  const first=render().nodes.find(p=>p.frame?.id==='a')
  await first.resize(first.frame,1.25)
  assert.deepEqual(props.project.layout.widgets[0],{...specimen().layout.widgets[0],contentScale:1.25})
  async function corner(shiftKey){
    const start=eventAt(null,100,100),move={...eventAt(null,580,520),shiftKey}
    start.target.closest=selector=>selector==='[data-resize]'?{dataset:{resize:'se'}}:null
    render().stage.onPointerDownCapture({...start,shiftKey})
    render().stage.onPointerMove(move)
    await render().stage.onPointerUp(move)
    return props.project.layout.widgets[0]
  }
  const scaled=await corner(true)
  assert.deepEqual([scaled.width,scaled.height,scaled.contentScale],[720,630,1.875])
  const resized=await corner(false)
  assert.deepEqual([resized.width,resized.height,resized.contentScale],[960,840,1.875])
  assert.equal(calls.length,3)
})

test('画板手势只在松手后写一次，按缩放换算位移，取消或版本变化不提交', async () => {
  const { render, calls, props } = harness({ side: true, independent: true })
  const down = eventAt('a', 100, 100), move = eventAt('a', 160, 138)
  render().stage.onPointerDownCapture(down)
  render().stage.onPointerMove(move)
  assert.equal(calls.length, 0)
  render().stage.onPointerCancel(move)
  await render().stage.onPointerUp(move)
  render().stage.onPointerDownCapture(down)
  props.project.revision++
  await render().stage.onPointerUp(move)
  assert.equal(calls.length, 0)
  render().stage.onPointerDownCapture(down)
  render().stage.onPointerMove(move)
  await render().stage.onPointerUp(move)
  assert.equal(calls.length, 1)
  assert.deepEqual(Object.keys(calls[0]).sort(), ['action', 'layout', 'reason'])
  const [widget] = calls[0].layout.widgets
  assert.deepEqual([widget.side.x, widget.side.y, widget.x], [30, 19, undefined])
})

test('资料库点击放置和拖入现有组件在保存后通知父级，并以指针位置计算坐标', async () => {
  const { render, calls, drops, views, props } = harness({ placing: ['second', 'first'] })
  await placeClick(render, eventAt(null, 115, 90))
  assert.equal(calls.length, 0)
  await render().button('组合为一组资料卡').onClick()
  const added = calls[0].layout.widgets.at(-1)
  assert.deepEqual([added.x, added.y, added.recordIds], [50, 30, ['second', 'first']])
  assert.deepEqual(drops, [[props.placing, [props.project.layout.widgets.at(-1).id]]])
  assert.deepEqual(views.at(-1).selected, drops[0][1])
  props.placing = []
  render().stage.onDrop({ ...eventAt('a', 100, 100), dataTransfer: {
    getData: key => key === 'application/x-observatory-records' ? '["second","foreign"]' : '',
  } })
  await settle()
  assert.deepEqual(drops.at(-1), [['second'], ['a']])
  assert.deepEqual(calls.at(-1).layout.widgets[0].excluded, [])
})

test('设计模式支持旧时间线组件拖入，忽略个人库外的类型和真实资料', async () => {
  const { render, calls } = harness({ designing: true })
  const drop = (mime, value) => render().stage.onDrop({ ...eventAt(null, 95, 180), dataTransfer: {
    getData: key => key === mime ? value : '',
  } })
  drop('application/x-observatory-records', '["first"]')
  drop('application/x-observatory-widget', 'unknown')
  assert.equal(calls.length, 0)
  drop('application/x-observatory-widget', 'timeline')
  await settle()
  assert.equal(calls.length, 1)
  const widget = calls[0].layout.widgets.at(-1)
  assert.deepEqual([widget.type, widget.x, widget.y], ['timeline', 40, 75])
  assert.equal(widget.recordIds, undefined)
})

test('快捷键尊重只读、草稿、编辑区与组件锁定，设计画板拒绝真实资料', async () => {
  const { render, calls, props } = harness({ readOnly: true })
  function press(key, extra = {}) { render().root.onKeyDown({ ...eventAt(), key, ...extra }) }
  press('ArrowLeft')
  props.readOnly = false
  props.project.history = [{}]
  props.dirty = true
  press('z', { ctrlKey: true })
  press('ArrowLeft', { target: { closest: selector => selector.includes('input') } })
  props.designing = true
  render().stage.onDrop({ ...eventAt(null, 80, 20), dataTransfer: { getData: () => '["first"]' } })
  assert.equal(render().button('添加资料'), undefined)
  assert.equal(calls.length, 0)
  props.dirty = false
  press('ArrowLeft', { shiftKey: true })
  await settle()
  assert.equal(calls[0].layout.widgets[0].x, -10)
  press('z', { ctrlKey: true })
  await settle()
  assert.deepEqual(calls[1], { action: 'undo' })
  press('a', { ctrlKey: true })
  press('ArrowRight')
  assert.equal(calls.length, 2)
})

test('跨画板复制、粘贴和返回保留独立缩放与选择，不写入项目视口', async () => {
  const { render, calls, props, views } = harness()
  props.project.layout.boards = [{ id: 'main', title: '主画板' }, { id: 'other', title: '另一张' }]
  const press = key => render().root.onKeyDown({ ...eventAt(), key, ctrlKey: true })
  const switchTo = value => render().nodes.find(n => n['aria-label'] === '切换画板').onChange({ target: { value } })
  press('c')
  switchTo('other')
  assert.deepEqual(views.at(-1).selected, [])
  assert.equal(calls.length, 0)
  press('v')
  await settle()
  assert.equal(calls.length, 1)
  assert.deepEqual(Object.keys(calls[0].layout).sort(), ['boards', 'columns', 'widgets'])
  assert.equal(calls[0].layout.widgets.at(-1).board, 'other')
  const added = views.at(-1).selected
  switchTo('main')
  const previous = views.at(-1)
  assert.deepEqual([previous.zoom, previous.x, previous.y, previous.selected], [2, 10, 20, ['a']])
  switchTo('other')
  assert.deepEqual(views.at(-1).selected, added)
})

test('记住的空白放置方式按工程隔离，按住 Alt 可重新打开菜单', async () => {
  const project = { ...specimen(), id: 'remember', revision: 1 }
  const props = { project, placing: ['first'], library: { components: [{ id: 'personal', title: '我的设计' }] } }
  const first = harness(props)
  await placeClick(first.render)
  first.render().nodes.find(n => n.type === 'checkbox').onChange({ target: { checked: true } })
  await first.render().button('表格').onClick()
  const again = harness(props)
  await placeClick(again.render)
  await settle()
  assert.equal(again.calls[0].layout.widgets.at(-1).type, 'table')
  const other = harness({ ...props, project: { ...project, id: 'other' } })
  await placeClick(other.render)
  assert.equal(other.calls.length, 0)
  assert.ok(other.render().button('我的设计'))
  const override = harness(props)
  await placeClick(override.render, { ...eventAt(null, 100, 100), altKey: true })
  assert.ok(override.render().button('独立卡片'))
})

test('待放置资料时允许从组件上拖动平移，松手才提交单击，取消、锁定和失效的放置都不会写入', async () => {
  const { render, props, calls, views, drops } = harness({ placing: ['second'] })
  const start = eventAt('a', 80, 50), move = eventAt('a', 130, 90)
  render().stage.onPointerDownCapture(start)
  render().stage.onPointerMove(move)
  assert.equal(calls.length, 0)
  await render().stage.onPointerUp(move)
  assert.deepEqual([views.at(-1).x, views.at(-1).y], [60, 60])
  render().stage.onPointerDownCapture(start)
  render().stage.onPointerCancel(start)
  await render().stage.onPointerUp(start)
  await placeClick(render, eventAt('b', 1210, 50))
  render().stage.onPointerDownCapture(start)
  props.placing = ['first']
  await render().stage.onPointerUp(start)
  props.placing = ['second']
  render().stage.onPointerDownCapture(start)
  props.project.revision++
  await render().stage.onPointerUp(start)
  assert.deepEqual([calls.length, drops.length], [0, 0])
  await placeClick(render, start)
  assert.equal(calls.length, 1)
  assert.deepEqual(drops, [[['second'], ['a']]])
})

test('放置期间按 Enter 可居中选样式，输入法、删除、粘贴和方向键不会误改组件', async () => {
  const { render, calls, drops } = harness({ placing: ['first','second'] })
  const press = (key, extra) => render().root.onKeyDown({ ...eventAt(), key, ...extra })
  press('Enter', {nativeEvent:{isComposing:true}})
  press('ArrowLeft')
  press('Delete')
  press('d', { ctrlKey: true })
  assert.equal(render().button('独立卡片'), undefined)
  assert.equal(calls.length, 0)
  press('Enter')
  await render().button('独立卡片').onClick()
  assert.equal(calls.length, 1)
  const [a,b] = calls[0].layout.widgets.slice(-2)
  assert.deepEqual([a.x + (b.x + b.width - a.x)/2, a.y + a.height/2], [-5,-10])
  assert.equal(drops[0][1].length, 2)
})

test('图层可按组增减选中项，点隐藏行显示并定位，锁定、只读和保存失败时不改变选择', async () => {
  const sample = specimen()
  sample.layout.widgets.push({ id:'c', type:'notes', hidden:true, x:-700, y:400 })
  const { render, calls, views, props } = harness({ project: sample })
  render().button('图层').onClick()
  const list = () => render().nodes.find(n => n.locate)
  await list().locate(list().frames[1], { shiftKey:true })
  assert.deepEqual(views.at(-1).selected, ['a','b'])
  await list().locate(list().frames[0], { ctrlKey:true })
  assert.deepEqual(views.at(-1).selected, ['b'])
  await list().locate({ ...list().frames[2], locked:true }, {})
  assert.equal(calls.length, 0)
  const perform = props.act
  props.act = async () => { throw Error('保存失败') }
  await list().locate(list().frames[2], {})
  assert.deepEqual(views.at(-1).selected, ['b'])
  props.act = perform
  await list().locate(list().frames[2], {})
  assert.equal(calls.length, 1)
  assert.equal(props.project.layout.widgets[2].hidden, false)
  assert.deepEqual(views.at(-1).selected, ['c'])
  props.readOnly = true
  render().button('图层').onClick()
  await list().locate({ ...list().frames[2], hidden:true }, {})
  assert.equal(calls.length, 1)
})

test('快捷键帮助可用问号打开，尊重编辑区与原生控件，手掌点按不会改变选区', async () => {
  const { render, calls, views } = harness()
  const press = (key, extra) => render().root.onKeyDown({ ...eventAt(), key, ...extra })
  const open = () => render().nodes.some(n => n.label === '快捷键')
  press('?', { target:{closest:selector=>selector.includes('input')} })
  assert.equal(open(), false)
  press('?')
  assert.equal(open(), true)
  press('Escape')
  assert.equal(open(), false)
  press('ArrowRight', { altKey:true })
  press('ArrowDown', { target:{closest:selector=>selector.includes('button')} })
  render().button('拖动任意位置平移').onClick()
  await placeClick(render, eventAt('b', 1400, 110))
  assert.deepEqual([calls.length,views.length], [0,0])
})

test('全部移出视野时提供找回入口，保留组件位置和选择，隐藏和空画板不误报', () => {
  const view = { x: -3500, y: 2400, zoom: .8, selected: ['a'] }
  for (const readOnly of [true, false]) {
    const { render, calls, props, views } = harness({ view, readOnly }, { width: 410, height: 320 })
    const unchanged = structuredClone(props.project.layout)
    const find = () => render().nodes.find(p => p.children.includes('找回画板上的组件') && p.onClick)
    find().onClick()
    assert.equal(find(), undefined)
    assert.deepEqual(views.at(-1).selected, ['a'])
    assert.deepEqual(props.project.layout, unchanged)
    assert.equal(calls.length, 0)
    const press = key => render().root.onKeyDown({ ...eventAt(), key, ctrlKey: true })
    press('0')
    assert.deepEqual(views.at(-1), views.at(-2))
  }
  for (const widgets of [[], [{ id:'hidden', type:'notes', hidden:true }]]) {
    const { render } = harness({ view, project:{ ...specimen(), layout: {columns:2, widgets} } }, { width:410, height:320 })
    assert.equal(render().nodes.some(p => p.children.includes('找回画板上的组件')), false)
  }
})

test('组件名额不足时只禁用独立卡片，满额后仍能添加到现有组件', async () => {
  const project = specimen()
  for (let i = 2; i < 31; i++) project.layout.widgets.push({id:`card${i}`,type:'cards'})
  const { render, calls, props, drops } = harness({placing:['second','first'],project})
  await placeClick(render)
  assert.equal(render().button('独立卡片').disabled,true)
  assert.equal(render().button('组合为一组资料卡').disabled,false)
  await render().button('组合为一组资料卡').onClick()
  assert.equal(props.project.layout.widgets.length,32)
  await placeClick(render)
  assert.equal(render().button('独立卡片'),undefined)
  assert.equal(calls.length,1)
  await placeClick(render,eventAt('a',120,100))
  assert.equal(calls.length,2)
  assert.deepEqual(drops.at(-1),[props.placing,['a']])
})
