import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transform } from 'esbuild'
import { cleanPath, pathLimits } from '../server/path.js'
import { pathFrame } from '../ui/path-model.js'
import { beginPreset, updatePreset } from '../ui/preset-model.js'
import { selectReferences } from '../ui/references.js'

// Exercise the JSX handlers with a measured scene, without a browser or a live
// workbench. Keep real path tools, projection, validation and preset history.
const source = file => new URL(`../ui/${file}`, import.meta.url)
const uri = code => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
const modules = { './path.css': uri('export default ""'),
  './inspector.js': uri('export const useInspector = (...args) => React.useInspector(...args)') }
for (const file of ['icons.jsx', 'path-tools.jsx', 'path.jsx']) {
  const jsx = (await readFile(source(file), 'utf8')).replace(/from '([^']+)'/g,
    (_, path) => `from '${modules[path] || source(path).href}'`)
  const result = await transform(jsx, { loader: 'jsx', format: 'esm', target: 'es2022' })
  assert.deepEqual(result.warnings, [])
  modules[`./${file}`] = uri(result.code)
}
const { PathDiagram, pathEnglish } = await import(modules['./path.jsx'])

const records = ['甲', '乙', '丙', '丁'].map((title, i) => ({ title, id: `r${i}`, version: i + 1 }))
function graph() {
  return { nodes: [
    { id: 'a', x: -10, y: 0, recordIds: ['r0', 'r1'] }, { id: 'b', x: 70, y: 20 },
    { id: 'c', x: 140, y: 10, recordIds: ['r2'] }, { id: 'd', x: 200, y: 30, recordIds: ['r0'] },
  ], edges: [
    { id: 'ab', from: 'a', to: 'b', type: 'curve', points: [{ x: -2, y: 50 }, { x: 61, y: 70 }] },
    { id: 'bc', from: 'b', to: 'c', type: 'polyline', points: [{ x: 112, y: 80 }] },
  ] }
}

function setup(context, overrides = {}, ratio = 0.5) {
  const writes = [], toggles = [], selections = [], slots = []
  const props = { t: key => key, widget: { id: 'w', type: 'path', path: graph() }, records, project: { records },
    scale: 3, toggle: ref => toggles.push(ref), selectMany: (...args) => selections.push(args),
    onChange(path) { writes.push(path); props.widget = { ...props.widget, path } }, ...overrides }
  let index, effects, captured, inspector, materialInspector, mounted
  const previous = globalThis.React
  context.after(() => { if (previous) globalThis.React = previous; else delete globalThis.React })
  const react = {
    createElement: (type, props, ...children) => ({ type, props: { ...props, children: children.flat(Infinity) } }),
    Fragment: 'fragment',
    useState(initial) {
      const i = index++
      if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial
      return [slots[i], next => { slots[i] = typeof next === 'function' ? next(slots[i]) : next }]
    },
    useId: () => 'path-info',
    useRef: initial => slots[index++] ??= { current: initial },
    useMemo: fn => fn(),
    useInspector(ref, shown, close, options) {
      const item = { ref, shown, close, ...options }
      if (options.trigger) materialInspector = item
      else inspector = item
    },
    useLayoutEffect(fn, deps) {
      const i = index++
      if (deps.some((v, j) => v !== slots[i]?.[j])) effects.push(fn)
      slots[i] = deps
    },
  }
  const viewport = { focus() {}, clientWidth: 300, clientHeight: 200, scrollLeft: 0, scrollTop: 0 }
  const tray = { scrollTop: 0 }, layoutForm = {}, infoPanel = { focus(options) { this.focused = options } }
  const scene = { offsetWidth: 600, getBoundingClientRect: () => ({ left: 17, top: -20, width: 600 * ratio }),
    setPointerCapture: id => { captured = id }, hasPointerCapture: id => id === captured, releasePointerCapture: () => { captured = null } }
  function draw() {
    globalThis.React = react
    index = 0
    effects = []
    inspector = materialInspector = null
    const elements = [], tags = []
    function visit(el) {
      if (!el?.type) return
      if (typeof el.type === 'function') return visit(el.type(el.props))
      tags.push(el.type)
      elements.push(el.props)
      el.props.children.forEach(visit)
    }
    const child = PathDiagram(props)
    if (mounted !== child.type) slots.length = index
    mounted = child.type
    visit(child)
    // Child editors mounted at the end of this tree lose their local state
    // when closed. A new edit must take its base from the latest node.
    slots.length = index
    const byClass = name => elements.find(p => p.className?.split(' ').includes(name))
    const stage = byClass('op-scene')
    byClass('op-viewport').ref.current = viewport
    if (materialInspector) materialInspector.ref.current = infoPanel
    if (stage) {
      stage.ref.current = scene
      byClass('op-path').ref.current = {}
      inspector.ref.current = byClass('op-tray') ? tray : null
      if (byClass('op-layout-form')) byClass('op-layout-form').ref.current = layoutForm
    }
    effects.forEach(run => run())
    return { stage, elements, byClass, tags, inspector, materialInspector, pin: id => elements.find(p => p['data-path-node'] === id),
      button: label => elements.find(p => p['aria-label'] === label && p.onClick),
      active: elements.filter(p => p['data-path-node'] && p['aria-pressed']).map(p => p['data-path-node']) }
  }
  function point(x, y, extra = {}) {
    const frame = pathFrame(props.widget.path || graph())
    return { button: 0, pointerId: 1, detail: 1, target: scene, currentTarget: scene, ctrlKey: false, shiftKey: false, metaKey: false,
      clientX: 17 + (x - frame.left) * ratio, clientY: -20 + (y - frame.top) * ratio,
      nativeEvent: {}, preventDefault() {}, stopPropagation() {}, ...extra }
  }
  function down(id, e) {
    const { pin, stage } = draw()
    stage.onPointerDownCapture(e)
    const target = id ? pin(id) : stage
    target.onPointerDown(e)
  }
  const click = (id, mod = {}) => draw().pin(id).onClick(point(0, 0, mod))
  const move = e => draw().stage.onPointerMove(e)
  const up = e => draw().stage.onPointerUp(e)
  return { props, writes, toggles, selections, draw, point, down, move, up, click, viewport, tray }
}

test('点选与 Shift 增减节点独立于资料勾选，侧栏追加共享节点和版本引用', context => {
  const { draw, click, toggles, selections, writes } = setup(context, { side: true })
  click('a')
  assert.deepEqual(draw().active, ['a'])
  click('c', { shiftKey: true })
  assert.deepEqual(draw().active, ['a', 'c'])
  assert.equal(draw().byClass('op-extend'), undefined)
  const ref = (i, nodeId) => ({ recordId: `r${i}`, widgetId: 'w', version: i + 1, ...(nodeId && { nodeId }) })
  assert.deepEqual(toggles, [])
  assert.deepEqual(selections, [])
  draw().button('选中关联资料').onClick()
  assert.deepEqual(selections, [[[ref(0, 'a'), ref(1, 'a'), ref(2, 'c')], true]])
  draw().button('选中资料 · 甲').onClick({})
  click('a', { ctrlKey: true })
  assert.deepEqual(draw().active, ['c'])
  click('b', { metaKey: true })
  assert.deepEqual(draw().active, ['b', 'c'])
  click('b', { shiftKey: true })
  assert.deepEqual(toggles, [ref(0, 'a')])
  assert.equal(selections.length, 1)
  assert.equal(draw().button('选中资料 · 丁'), undefined)
  draw().button('待安排 · 1').onClick()
  draw().button('选中资料 · 丁').onClick({ shiftKey: true })
  assert.deepEqual(selections.at(-1), [[ref(0, 'a'), ref(1, 'a'), ref(2, 'c'), ref(0, 'd'), ref(3)], true])
  assert.deepEqual(draw().active, ['c'])
  click('b', { shiftKey: true })
  click('b')
  assert.deepEqual(draw().active, ['b'])
  assert.equal(writes.length, 0)
})

test('反向框选包含空节点，修饰键再次框选可移除节点，显式追加只取剩余节点的可见资料', async context => {
  const { draw, down, point, move, up, selections, props, writes } = setup(context, { records: records.slice(1) }, 1.25)
  const end = point(-20, -15)
  down(null, point(150, 40))
  move(end)
  assert.deepEqual(draw().active, ['a', 'b', 'c'])
  assert.equal(selections.length, 0)
  await up(end)
  down(null, point(50, -30, { shiftKey: true }))
  await up(point(150, 40, { shiftKey: true }))
  assert.deepEqual(draw().active, ['a'])
  assert.deepEqual(selections, [])
  draw().button('选中关联资料').onClick()
  assert.deepEqual(selections, [[[{ widgetId: 'w', nodeId: 'a', recordId: 'r1', version: 2 }], true]])
  props.selected = selections[0][0]
  down(null, end)
  await up(end)
  assert.deepEqual(draw().active, [])
  assert.equal(draw().button('取消选中资料 · 乙')['aria-pressed'], true)
  assert.equal(writes.length, 0)
})

test('选中关联资料保留跨组件选择，同一资料在两个节点分别引用且重复点击不会重复加入', context => {
  const project = { id: 'p', records }
  const existing = { project: 'p', widgetId: 'other', recordId: 'r0', version: 1 }
  const { draw, click, props } = setup(context, { project, selected: [existing], selectMany(items, append) {
    props.selected = selectReferences(project, props.selected, items, { append })
  } })
  click('d'); click('a', { ctrlKey: true })
  draw().button('选中关联资料').onClick()
  draw().button('选中关联资料').onClick()
  draw().button('取消选择节点').onClick()
  assert.deepEqual(props.selected, [existing,
    { ...existing, widgetId: 'w', nodeId: 'a' },
    { ...existing, widgetId: 'w', nodeId: 'a', recordId: 'r1', version: 2 },
    { ...existing, widgetId: 'w', nodeId: 'd' },
  ])
  assert.deepEqual(draw().active, [])
})

test('成组拖动使用实测缩放比例，松手保存一次，浏览器随后派发点击仍保留多选', async context => {
  const { draw, down, point, move, up, click, writes, toggles, selections } = setup(context)
  click('a'); click('b', { shiftKey: true })
  down('b', point(70, 20))
  move(point(72, 21))
  assert.equal(draw().byClass('op-anchor').style.left, -10)
  move(point(90, 25))
  const end = point(80, 10)
  move(end)
  assert.deepEqual(draw().byClass('op-anchor').style, { left: 0, top: -10 })
  assert.equal(draw().byClass('op-stroke').d, 'M0 -10 C8 40 71 60 80 10')
  assert.equal(writes.length, 0)
  await up(end)
  await up(end)
  let stopped = false
  draw().stage.onClickCapture({ ...end, stopPropagation() { stopped = true } })
  assert.equal(stopped, true)
  assert.deepEqual(draw().active, ['a', 'b'])
  assert.equal(writes.length, 1)
  assert.deepEqual(writes[0].nodes.map(n => [n.x, n.y]), [[0, -10], [80, 10], [140, 10], [200, 30]])
  assert.deepEqual(writes[0].edges[0].points, [{ x: 8, y: 40 }, { x: 71, y: 60 }])
  assert.deepEqual(writes[0].edges[1], graph().edges[1])
  draw().pin('a').onKeyDown({ ...end, key: 'ArrowRight', shiftKey: true })
  assert.deepEqual(writes[1].nodes.map(n => n.x), [10, 90, 140, 200])
  assert.equal(writes[1].edges[0].points[0].x, 18)
  assert.deepEqual(toggles, [])
  assert.deepEqual(selections, [])
})

test('移动到负坐标扩展图面后，松手不会带着其它节点一起跳动', async context => {
  const { draw, down, up, click, point, props } = setup(context, {}, 1)
  click('a'); click('b', { shiftKey: true })
  const before = pathFrame(props.widget.path)
  const view = draw().byClass('op-viewport').ref.current
  down('a', point(-10, 0))
  await up(point(-42, -25))
  draw()
  const after = pathFrame(props.widget.path)
  assert.ok(after.left < before.left && after.top < before.top)
  assert.equal(after.left + view.scrollLeft, before.left)
  assert.equal(after.top + view.scrollTop, before.top)
  assert.deepEqual(props.widget.path.nodes[2], graph().nodes[2])
})

test('取消、失去捕获、零位移、锁定、只读和并发修改都不提交拖动', async context => {
  const { draw, down, point, move, up, click, props, writes, selections } = setup(context)
  click('a'); click('b', { metaKey: true })
  const start = point(-10, 0), end = point(0, 20)
  for (const cancel of ['onPointerCancel', 'onLostPointerCapture', 'Escape', 'return', 'locked']) {
    down('a', start); move(end)
    const view = draw()
    if (cancel === 'Escape') view.byClass('op-path').onKeyDown({ ...end, key: 'Escape' })
    else if (cancel === 'locked') { props.widget.locked = true; draw(); props.widget.locked = false }
    else if (cancel !== 'return') view.stage[cancel](end)
    await up(cancel === 'return' ? start : end)
    assert.deepEqual(draw().active, ['a', 'b'])
    assert.equal(draw().byClass('op-anchor').style.left, -10)
  }
  down('a', start); move(end)
  props.widget.path = graph()
  props.widget.path.nodes[0].label = '更新'
  await up(end)
  assert.ok(draw().elements.some(p => p.role === 'alert'))
  for (const locked of [true, false]) {
    props.widget.locked = locked; props.readOnly = !locked
    down('a', start); move(end); await up(end)
    draw().pin('a').onKeyDown({ ...end, key: 'ArrowRight' })
    assert.equal(draw().byClass('op-styles'), undefined)
    down(null, point(-20, -10)); await up(end)
    draw().button('选中关联资料').onClick()
    assert.equal(selections.at(-1)[0].length, 2)
  }
  assert.equal(writes.length, 0)
})

test('等待保存时保留移动预览，保存失败恢复原位置和选区', async context => {
  const { promise, resolve } = Promise.withResolvers()
  const { draw, point, down, up, click, props } = setup(context, { onChange: () => promise })
  click('a'); click('b', { shiftKey: true })
  down('a', point(-10, 0))
  const pending = up(point(22, -9))
  assert.equal(draw().byClass('op-anchor').style.left, 22)
  assert.equal(draw().byClass('op-path')['aria-busy'], true)
  resolve(false)
  await pending
  assert.deepEqual(props.widget.path, graph())
  assert.equal(draw().byClass('op-anchor').style.left, -10)
  assert.deepEqual(draw().active, ['a', 'b'])
  assert.ok(draw().elements.some(p => p.role === 'alert'))
})

test('预设占位节点无需关联资料即可整组移动，一次撤销还原节点与曲线', async context => {
  const widget = { id: 'preset', type: 'path', path: cleanPath(graph(), true) }
  const before = beginPreset({ layout: { columns: 1, widgets: [widget] } })
  let project = before
  const { draw, down, point, up } = setup(context, { designing: true, records: [], project, widget,
    toggle: undefined, selectMany: undefined, onChange(path) {
      project = updatePreset(project, { action: 'layout', layout: { ...project.layout, widgets: [{ ...widget, path }] } })
    } })
  down(null, point(-20, -10)); await up(point(90, 30))
  assert.deepEqual(draw().active, ['n1', 'n2'])
  assert.equal(draw().button('选中关联资料'), undefined)
  down('n1', point(-10, 0)); await up(point(0, 30))
  assert.equal(project.history.length, 1)
  const moved = project.layout.widgets[0].path
  assert.deepEqual(moved.nodes[0], { id: 'n1', x: 0, y: 30 })
  assert.deepEqual(moved.edges[0].points[0], { x: 8, y: 80 })
  assert.deepEqual(updatePreset(project, { action: 'undo' }).layout, before.layout)
})

test('默认不铺开样式、帮助、待安排和八向手柄，Esc 关闭当前工具并保留节点，预览不保存', context => {
  const { draw, point, click, tray, writes } = setup(context)
  const escape = () => draw().byClass('op-path').onKeyDown(point(0, 0, { key: 'Escape' }))
  let opened = 0, returned = 0
  tray.focus = () => opened++
  const event = { currentTarget: { isConnected: true, focus: () => returned++ } }
  for (const name of ['op-help', 'op-styles', 'op-options', 'op-waiting', 'op-extend']) assert.equal(draw().byClass(name), undefined, name)
  for (const key of ['布局与样式', '资料与引用', '延伸', '连接']) assert.ok(pathEnglish[key])
  assert.equal(draw().button('布局与样式')['aria-expanded'], false)
  draw().button('布局与样式').onClick(event)
  assert.equal(draw().button('布局与样式')['aria-expanded'], true)
  assert.ok(draw().byClass('op-help') && draw().byClass('op-options'))
  escape()
  assert.equal(draw().byClass('op-styles'), undefined)
  assert.deepEqual([opened, returned], [1, 1])
  click('a')
  assert.equal(draw().button('延伸或分叉')['aria-expanded'], false)
  assert.equal(draw().byClass('op-extend'), undefined)
  draw().button('延伸或分叉').onClick(event)
  assert.equal(draw().elements.filter(p => p.className === 'op-extend').length, 8)
  escape()
  assert.equal(draw().byClass('op-extend'), undefined)
  assert.deepEqual(draw().active, ['a'])
  draw().button('待安排 · 1').onClick(event)
  assert.ok(draw().byClass('op-waiting'))
  assert.equal(draw().button('编辑标签和日期'), undefined)
  escape()
  assert.equal(draw().byClass('op-waiting'), undefined)
  assert.deepEqual(draw().active, ['a'])
  assert.deepEqual([opened, returned], [2, 3])
  assert.deepEqual(writes, [])
})

test('节点、连线、布局和待安排共用图外浮层；外部关闭不丢节点编辑草稿', context => {
  const { draw, point, click, writes } = setup(context)
  const closed = () => {
    assert.equal(draw().inspector.shown, false)
    assert.equal(draw().byClass('op-tray'), undefined)
  }
  closed()
  for (const open of [() => click('a'), () => draw().byClass('op-hit').onClick(point(30, 42)),
    () => draw().button('布局与样式').onClick(), () => draw().button('待安排 · 1').onClick()]) {
    open()
    const { inspector, byClass } = draw()
    assert.equal(inspector.shown, true)
    assert.equal(inspector.width, 350)
    assert.equal(inspector.ref, byClass('ow-inspector').ref)
    assert.equal(inspector.boundary, byClass('op-path').ref)
    assert.equal(byClass('op-tray').popover, 'manual')
    inspector.close()
    closed()
  }
  draw().button('布局与样式').onClick()
  const step = () => draw().elements.find(p => p.type === 'number')
  step().onChange({ target: { value: '144' } })
  assert.equal(draw().inspector.close, null)
  assert.equal(draw().byClass('op-viewport').inert, true)
  assert.equal(step().value, 144)
  step().onChange({ target: { value: '196' } })
  draw().inspector.close()
  closed()
  click('b')
  draw().button('编辑标签和日期').onClick()
  const title = () => draw().elements.find(p => p.placeholder === '默认显示资料标题')
  title().onChange({ target: { value: '未提交的节点' } })
  assert.equal(draw().inspector.close, null)
  draw().button('取消').onClick()
  assert.equal(draw().inspector.close, null)
  draw().button('继续编辑').onClick()
  assert.equal(title().value, '未提交的节点')
  assert.deepEqual(writes, [])
})

test('纯阅读只保留可滚动内容，手工图保留折点、曲线和位置；自动时间线按字段展示正文', context => {
  const items = records.map((r, i) => ({ ...r, date: `2026-01-0${i + 1}`, unread: true, text: `正文${i}`, channel: `来源${i}`, author: `作者${i}` }))
  const { draw, props, writes, toggles, selections } = setup(context, { records: items, reading: true, resetFilters: () => assert.fail(),
    selected: [{ widgetId: 'w', nodeId: 'a', recordId: 'r0' }] })
  const display = () => {
    const view = draw()
    assert.equal(view.inspector, null)
    assert.equal(view.byClass('op-viewport').tabIndex, 0)
    assert.equal(view.tags.some(tag => ['button', 'select', 'form', 'input', 'title', 'details'].includes(tag)), false)
    for (const name of ['op-toolbar', 'op-tray', 'op-unread', 'op-check', 'op-hit', 'op-active', 'op-picked']) assert.equal(view.byClass(name), undefined)
    for (const p of view.elements) {
      assert.equal(p.title, undefined)
      assert.equal(Object.keys(p).some(key => key.startsWith('on') && typeof p[key] === 'function'), false)
    }
    return view
  }
  const paths = display()
  assert.deepEqual(paths.byClass('op-anchor').style, { left: -10, top: 0 })
  assert.deepEqual(paths.elements.filter(p => p.className === 'op-stroke').map(p => p.d), ['M-10 0 C-2 50 61 70 70 20', 'M70 20 L112 80 140 10'])
  props.widget = { type: 'timeline', id: 'w' }
  props.readOnly = true
  props.graphRecords = items
  props.records = items.slice(0, 2)
  const timeline = display()
  assert.ok(timeline.byClass('op-timeline'))
  assert.deepEqual(timeline.elements.filter(p => p['data-path-node']).map(p => p['data-path-node']), ['tl-r1', 'tl-r0'])
  const text = view => view.elements.flatMap(p => p.children).filter(c => typeof c === 'string').join('|')
  assert.match(text(timeline), /2026-01-02\|来源1 · 作者1\|乙\|正文1/)
  props.widget = { type: 'custom', component: { kind: 'timeline', fields: ['title', 'channel'] } }
  const custom = text(display())
  assert.match(custom, /来源1\|乙/)
  assert.doesNotMatch(custom, /作者|正文|2026/)
  props.records = []
  const empty = display()
  assert.equal(empty.byClass('op-pin'), undefined)
  assert.match(text(empty), /尚无节点/)
  assert.deepEqual([writes, toggles, selections], [[], [], []])
})

test('节点浮层只读，键盘返回入口，多条资料和重复节点保留说明、状态和完整链接', context => {
  const url = 'https://example.com/路径?q=1#片段', second = 'http://example.org/source/' + 'x'.repeat(512)
  const items = [{ ...records[0], explanation:'说明甲', explanationStale:true, url, values:{ link:second, other:second } },
    { ...records[1], explanation:'说明乙', url:'https://me:pass@example.com', values:{ link:'javascript:alert(1)' } },
    { ...records[2], explanation:'  ', url:'https:///' }, records[3]]
  const project = { records:items, fields:[{id:'link',name:'原文',type:'url'}, {id:'other',name:'备注',type:'text'}] }
  for (const reading of [true, false]) {
    const { draw, writes, props, point, click, toggles, selections } = setup(context, { records:items, project, reading })
    if (!reading) click('a')
    const first = draw(), trigger = first.byClass('op-info-trigger')
    assert.equal(first.elements.filter(p => p.className === 'op-info-trigger').length, 2)
    assert.equal(trigger['aria-label'], '资料说明与链接 · 节点 1 · 甲 · 待更新')
    assert.equal(trigger['aria-expanded'], false)
    assert.equal(trigger['aria-haspopup'], 'dialog')
    let stopped = 0, returned
    const opener = { focus(opts) { returned = opts } }
    const event = point(0, 0, { currentTarget:opener, stopPropagation() { stopped++ } })
    trigger.onPointerDown(event)
    trigger.onClick(event)
    assert.equal(stopped, 2)
    const opened = draw(), panel = opened.byClass('op-material-info')
    assert.equal(panel.role, 'dialog')
    assert.equal(panel.popover, 'manual')
    assert.equal(panel.id, opened.byClass('op-info-trigger')['aria-controls'])
    assert.equal(opened.byClass('op-info-trigger')['aria-expanded'], true)
    assert.equal(opened.materialInspector.trigger.current, opener)
    assert.deepEqual(panel.ref.current.focused, { preventScroll:true })
    assert.deepEqual(opened.byClass('op-sheet').style, first.byClass('op-sheet').style)
    assert.deepEqual(opened.byClass('op-anchor').style, first.byClass('op-anchor').style)
    const links = opened.elements.filter(p => p.href)
    assert.deepEqual(links.map(p => p.href), [url,second])
    assert.ok(links.every(p => p.target === '_blank' && p.rel === 'noopener noreferrer' && p.children.includes(p.href)))
    for (const text of ['说明甲','说明乙','待更新','Agent 整理','原文']) assert.ok(opened.elements.some(p => p.children.includes(text)), text)
    panel.onKeyDown({ ...event, key:'Escape', nativeEvent:{isComposing:true} })
    assert.ok(draw().materialInspector)
    panel.onKeyDown({ ...event, key:'Escape' })
    assert.deepEqual(returned, {preventScroll:true})
    assert.equal(draw().materialInspector, null)
    assert.deepEqual(draw().active, first.active)
    draw().button('资料说明与链接 · 节点 4 · 甲 · 待更新').onClick(event)
    props.records = [{ ...items[0], explanation:'新版', explanationStale:false }, ...items.slice(1)]
    const refreshed = draw()
    assert.ok(refreshed.elements.some(p => p.children.includes('新版')))
    assert.equal(refreshed.elements.some(p => p.children.includes('说明乙') || p.children.includes('说明甲')), false)
    assert.equal(refreshed.byClass('op-info-stale'), undefined)
    props.records = items.slice(1)
    assert.equal(draw().materialInspector, null)
    props.records = items
    assert.equal(draw().materialInspector, null)
    assert.deepEqual([writes, toggles, selections], [[], [], []])
  }
})

test('时间线在阅读、筛选和普通模式保留原文和按需说明，原件可独立查看，隐藏标题仍有入口', async context => {
  for (const key of ['资料说明与链接', '资料链接']) assert.ok(pathEnglish[key])
  const url = 'https://example.com/path', items = [
    { ...records[0], date:'2026-04-03', text:'独立原文', explanation:'资料主旨' },
    { ...records[1], date:'2026-04-02', url },
  ]
  for (const mode of ['reading', 'filtered', 'normal']) {
    const widget = { id:'w', type:'custom', component:{ kind:'timeline', fields:['title','text','url'] } }
    const { draw, point, writes } = setup(context, { records:items, widget, reading:mode === 'reading',
      graphRecords:mode === 'filtered' ? [...items,records[2]] : items })
    const first = draw()
    if (mode !== 'normal') assert.ok(first.elements.some(p => p.children.includes('独立原文')))
    first.button('资料说明 · 节点 1 · 甲').onClick(point(0,0))
    const shown = draw()
    assert.ok(shown.elements.some(p => p.children.includes('资料主旨')))
    assert.equal(shown.elements.some(p => p.href), false)
    shown.materialInspector.close()
    assert.equal(draw().materialInspector, null)
    draw().button('资料链接 · 节点 2 · 乙').onClick(point(0,0))
    const linked = draw()
    assert.equal(linked.elements.find(p => p.href).href, url)
    assert.equal(linked.elements.some(p => p.children.includes('资料主旨')), false)
    assert.deepEqual(writes, [])
  }
  const widget = { id:'w', type:'path', path:{ ...graph(), labelPosition:'hidden', datePosition:'hidden' } }
  const { draw, down, up, writes, point } = setup(context, { records:items, widget })
  assert.equal(draw().byClass('op-caption'), undefined)
  assert.ok(draw().byClass('op-info-trigger'))
  down('a',point(-10,0))
  await up(point(0,0))
  assert.equal(writes.length, 1)
  assert.equal(writes[0].nodes[0].x, 0)
  assert.equal(draw().materialInspector, null)
})

test('筛选的自动时间线只投影命中资料，清除筛选前不允许把局部结果保存为整张图', async context => {
  const items = records.map((r, i) => ({ ...r, date: `2026-01-0${i + 1}` }))
  for (const widget of [{ type: 'timeline' }, { type: 'custom', component: { kind: 'timeline', fields: ['title', 'url'] } }]) {
    const { draw, props, writes } = setup(context, { widget, graphRecords: items, records: items.slice(1, 3),
      resetFilters() { props.records = items } })
    const filtered = () => {
      const view = draw()
      assert.equal(view.inspector, null)
      assert.equal(view.stage, undefined)
      assert.equal(view.byClass('op-toolbar'), undefined)
      assert.equal(view.byClass('op-path').onDrop, undefined)
      assert.equal(view.tags.filter(tag => tag === 'button').length, 1)
      assert.ok(view.button('清除筛选'))
      return view
    }
    const matches = filtered()
    assert.deepEqual(matches.elements.filter(p => p['data-path-node']).map(p => p['data-path-node']), ['tl-r2', 'tl-r1'])
    assert.ok(matches.elements.some(p => p.children.includes('筛选结果仅供预览。')))
    assert.equal(matches.elements.some(p => p.children.includes('甲') || p.children.includes('丁') || p.children.includes('节点 3')), false)
    props.records = []
    assert.ok(filtered().elements.some(p => p.children.includes('没有匹配的资料')))
    filtered().button('清除筛选').onClick()
    assert.equal(draw().button('清除筛选'), undefined)
    assert.equal(draw().elements.filter(p => p['data-path-node']).length, 4)
    assert.equal(writes.length, 0)
    await draw().button('添加节点').onClick()
    assert.deepEqual(writes[0].nodes.slice(0, 4).map(n => n.recordIds[0]), ['r3', 'r2', 'r1', 'r0'])
  }
})

test('筛选不重排手工时间线，操作保留隐藏资料、节点和路线', async context => {
  const { draw, writes } = setup(context, { widget: { id: 'w', type: 'timeline', path: graph() },
    graphRecords: records, records: records.slice(2), resetFilters: () => assert.fail() })
  assert.equal(draw().button('清除筛选'), undefined)
  assert.deepEqual(draw().byClass('op-anchor').style, { left: -10, top: 0 })
  await draw().button('添加节点').onClick()
  assert.deepEqual(writes[0].nodes.slice(0, 4), graph().nodes)
  assert.deepEqual(writes[0].edges.slice(0, 2), graph().edges)
})

test('布局修改和忙碌状态可探测，三种保存与连线样式只排除当前表单，失败保留草稿', async context => {
  const submitted = [], pending = Promise.withResolvers()
  const { draw, point, props } = setup(context, { mayLeaveField: () => false, onChange(...args) {
    submitted.push(args)
    return submitted.length === 1 ? pending.promise : true
  } })
  const open = () => draw().button('布局与样式').onClick()
  const form = () => draw().byClass('op-layout-form')
  const step = () => draw().elements.find(p => p.type === 'number')
  const submit = value => form().onSubmit(point(0, 0, { currentTarget: form().ref.current, nativeEvent: { submitter: { value } } }))
  open()
  assert.equal(form(), undefined)
  props.mayLeaveField = () => true
  open()
  assert.equal(form()['data-modified'], false)
  const editor = form().ref.current
  const dataTransfer = { types:['application/x-observatory-records'], getData:()=>assert.fail() }
  draw().byClass('op-path').onDrop(point(0, 0, { dataTransfer, target:{closest:s=>s==='.ow-inspector'} }))
  assert.equal(dataTransfer.dropEffect, 'none')
  step().onChange({ target: { value: '145' } })
  draw().byClass('op-path').onKeyDown(point(0, 0, {key:'Escape'}))
  assert.equal(form()['data-modified'], true)
  const caught = submit('save')
  assert.equal(form()['aria-busy'], true)
  assert.equal(draw().inspector.close, null)
  pending.resolve(false)
  await caught
  assert.equal(form()['aria-busy'], false)
  assert.equal(form()['data-modified'], true)
  assert.equal(step().value, 145)
  await draw().button('新连线样式 · 折线').onClick()
  assert.equal(step().value, 145)
  assert.equal(submitted[1][0].lineType, 'polyline')
  for (const action of ['save', 'arrange', 'preset']) {
    if (!form()) open()
    await submit(action)
    assert.equal(form(), undefined)
  }
  assert.equal(submitted.length, 5)
  assert.ok(submitted.every(([, extra, except]) => extra === undefined && except === editor))
  assert.equal(submitted[2][0].step, 145)
})

test('不同图的布局与节点表单互斥，关闭后能换图', context => {
  const nodeEditor = { current: null }
  const a = setup(context, { nodeEditor }), b = setup(context, { nodeEditor })
  const layout = d => d.draw().button('布局与样式').onClick()
  const edit = d => d.draw().pin('a').onDoubleClick(d.point(0, 0))
  layout(a)
  assert.ok(a.draw().byClass('op-layout-form'))
  layout(b)
  assert.equal(b.draw().byClass('op-layout-form'), undefined)
  edit(b)
  assert.equal(b.draw().byClass('op-node-form'), undefined)
  a.draw().button('关闭').onClick()
  assert.equal(a.draw().byClass('op-layout-form'), undefined)
  edit(b)
  assert.ok(b.draw().byClass('op-node-form'))
  layout(a)
  assert.equal(a.draw().byClass('op-layout-form'), undefined)
})

test('首条资料从空自动时间线进入，不写路径；预设和限定来源不承诺自动收录', context => {
  const opened = []
  const { draw, props, writes } = setup(context, { widget: { id: 'w', type: 'timeline' }, project: { records: [] }, records: [], open: mode => opened.push(mode) })
  assert.ok(draw().button('添加起点'))
  draw().button('添加资料').onClick()
  assert.deepEqual(opened, ['record'])
  props.designing = true
  assert.equal(draw().button('添加资料'), undefined)
  props.designing = false
  props.widget = { ...props.widget, recordIds: [] }
  assert.equal(draw().button('添加资料'), undefined)
  assert.deepEqual(writes, [])
})

test('窄矮图框首屏显示起点而非空白边距，再次渲染不重置用户滚动', context => {
  for (const reading of [true, false]) {
    const { draw, props, viewport, writes } = setup(context, { reading })
    viewport.clientHeight = 70
    viewport.clientWidth = 82
    draw()
    const frame = pathFrame(props.widget.path)
    assert.equal(viewport.scrollTop, -frame.top - 35)
    assert.equal(viewport.scrollLeft, -10 - frame.left - 41)
    viewport.scrollTop = 14
    viewport.scrollLeft = 0
    draw()
    assert.equal(viewport.scrollTop, 14)
    assert.equal(viewport.scrollLeft, 0)
    assert.deepEqual(writes, [])
  }
})

test('触摸标签可滚动，触摸编号仍可移动节点，展开手柄后可用键盘分叉', async context => {
  const { draw, point, up, down, click, writes } = setup(context)
  const start = point(-10, 0, { pointerType: 'touch' }), end = point(12, 31, { pointerType: 'touch' })
  draw().byClass('op-label').onPointerDown(start)
  await up(end)
  assert.equal(writes.length, 0)
  down('a', start)
  await up(end)
  assert.deepEqual([writes[0].nodes[0].x, writes[0].nodes[0].y], [12, 31])
  click('a')
  draw().button('延伸或分叉').onClick()
  draw().button('延伸或分叉 →').onClick({ detail: 0 })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(writes.length, 2)
  const tip = writes[1].nodes.at(-1)
  assert.deepEqual([tip.x, tip.y, writes[1].edges.at(-1).from], [208, 31, 'a'])
  assert.deepEqual(draw().active, [tip.id])
  assert.equal(draw().byClass('op-extend'), undefined)
})

test('浏览自动时间线不落盘；选中中间节点时普通添加从末尾继续，不遮挡下一行', async context => {
  const items = records.map((r, i) => ({ ...r, date: `2026-01-0${i + 1}` }))
  const { draw, click, writes } = setup(context, { widget: { id: 'w', type: 'timeline' }, records: items })
  assert.equal(draw().byClass('op-path')['data-rail'], true)
  assert.equal(draw().pin('tl-r2')['aria-label'], '节点 2 · 丙 · 2026-01-03')
  click('tl-r2')
  assert.equal(writes.length, 0)
  await draw().button('添加节点').onClick()
  assert.equal(writes.length, 1)
  assert.deepEqual(writes[0].nodes.map(n => n.y), [0, 68, 136, 204, 272])
  assert.equal(writes[0].edges.at(-1).from, 'tl-r0')
  assert.equal(draw().byClass('op-path')['data-rail'], true)
})

test('时间线的样式示意标明作用范围，重复点选保留手调曲线，切换仅修改选中段', async context => {
  const { draw, writes, point } = setup(context, { widget: { id: 'w', type: 'timeline', path: graph() } })
  const samples = new Set()
  draw().button('布局与样式').onClick()
  for (const name of ['直线', '折线', '曲线']) {
    const choice = draw().button(`新连线样式 · ${name}`)
    const svg = choice.children.find(child => child?.type === 'svg')
    assert.equal(svg.props['aria-hidden'], 'true')
    samples.add(svg.props.children[0].props.d)
    assert.equal(choice.children.find(child => child?.type === 'span').props.children[0], name)
    assert.ok(pathEnglish[name])
  }
  assert.equal(samples.size, 3)
  await draw().button('新连线样式 · 折线').onClick()
  assert.deepEqual(writes[0], { ...graph(), lineType: 'polyline' })
  draw().byClass('op-hit').onClick(point(30, 42))
  assert.equal(draw().button('新连线样式 · 折线'), undefined)
  assert.equal(draw().button('这段连线 · 曲线')['aria-pressed'], true)
  await draw().button('这段连线 · 曲线').onClick()
  assert.equal(writes.length, 1)
  await draw().button('这段连线 · 直线').onClick()
  assert.equal(writes[1].lineType, 'polyline')
  assert.deepEqual(writes[1].edges, [{ id: 'ab', from: 'a', to: 'b', type: 'line' }, graph().edges[1]])
  for (const key of ['这段连线', '新连线样式', '已选节点', '取消选择节点', '选中关联资料']) assert.ok(pathEnglish[key])
})

test('多位编号在路径容量上限仍以完整数字和可访问名称呈现', context => {
  const nodes = Array.from({ length: pathLimits.nodes }, (_, i) => ({ id: `n${i + 1}`, x: i * 100, y: 0 }))
  const { draw } = setup(context, { records: [], widget: { type: 'path', path: { nodes, edges: [], labelPosition: 'hidden' } } })
  const { pin } = draw()
  for (const i of [10, 99, 100, 999, 1000, 2048]) {
    assert.equal(pin(`n${i}`).children[0], i)
    assert.equal(pin(`n${i}`)['aria-label'], `节点 ${i}`)
  }
})

test('长图在全图与原比例间切换，保留原来阅读位置或返回选中节点，导航本身不保存', context => {
  const path = graph()
  path.nodes[3].x = 2010
  const { draw, props, viewport, tray, click, writes, toggles, selections } = setup(context, { widget: { id: 'w', type: 'path', path } })
  viewport.scrollLeft = 625
  draw().button('查看全图').onClick()
  draw()
  assert.notEqual(draw().stage.style.transform, 'scale(1)')
  props.reading=true
  const fit=draw().byClass('op-sheet').style.zoom
  assert.ok(fit<1 && fit>0)
  props.reading=false
  assert.equal(draw().stage.style.transform, `scale(${fit})`)
  viewport.scrollLeft = 0
  draw().button('还原比例').onClick()
  assert.equal(draw().stage.style.transform, 'scale(1)')
  assert.equal(viewport.scrollLeft, 625)
  draw().button('查看全图').onClick()
  draw()
  click('d')
  draw().button('还原比例').onClick()
  assert.deepEqual(draw().active, ['d'])
  assert.equal(viewport.scrollLeft, pathFrame(path).width - viewport.clientWidth)
  tray.scrollTop = 390
  const jump = draw().byClass('op-jump')
  assert.equal(jump['aria-label'], '定位节点')
  assert.ok(jump.children.some(o => o?.props?.children[0] === '1 · 甲'))
  jump.onChange({ target: { value: 'a' } })
  assert.deepEqual(draw().active, ['a'])
  assert.equal(tray.scrollTop, 0)
  assert.equal(viewport.scrollLeft, 0)
  viewport.scrollLeft = 770
  draw().byClass('op-jump').onChange({ target: { value: '*' } })
  assert.equal(viewport.scrollLeft, 0)
  assert.deepEqual([writes, toggles, selections], [[], [], []])
})

test('定位列表兼作连接终点选择器，Esc 保留起点，重复连接不写入，双选可以直接连线', async context => {
  const { draw, click, writes, point, selections, toggles } = setup(context)
  click('b')
  draw().button('连接到已有节点').onClick()
  const picker = draw().byClass('op-jump')
  assert.equal(picker['aria-label'], '选择终点')
  assert.deepEqual(picker.children.filter(o => o?.props?.value).map(o => o.props.value), ['d'])
  click('a')
  assert.equal(writes.length, 0)
  assert.ok(draw().elements.some(p => p.role === 'alert'))
  draw().byClass('op-path').onKeyDown({ ...point(0, 0), key: 'Escape' })
  assert.deepEqual(draw().active, ['b'])
  assert.equal(draw().byClass('op-jump')['aria-label'], '定位节点')
  draw().button('连接到已有节点').onClick()
  await draw().byClass('op-jump').onChange({ target: { value: 'd' } })
  assert.deepEqual(draw().active, ['d'])
  assert.deepEqual([writes[0].edges.at(-1).from, writes[0].edges.at(-1).to], ['b', 'd'])
  click('b', { shiftKey: true })
  assert.equal(draw().button('连接这两个节点'), undefined)
  click('d'); click('a', { ctrlKey: true })
  await draw().button('连接这两个节点').onClick()
  assert.equal(writes.length, 2)
  assert.deepEqual([writes[1].edges.at(-1).from, writes[1].edges.at(-1).to], ['d', 'a'])
  assert.deepEqual([selections, toggles], [[], []])
  click('b')
  assert.equal(draw().button('连接到已有节点').disabled, true)
})

test('同画板两张路径图从空表单开始互斥，双击、F2、工具栏共用检查，保存或取消才可换图', async context => {
  const nodeEditor={current:null}
  const first=setup(context,{nodeEditor}), second=setup(context,{nodeEditor,widget:{id:'other',type:'path',path:graph()}})
  const otherWindow=setup(context,{nodeEditor:{current:null}})
  const form=p=>p.draw().byClass('op-node-form')
  const open=p=>p.draw().pin('a').onDoubleClick(p.point(0,0))
  open(first)
  assert.equal(form(first)['data-modified'],false)
  open(second)
  assert.equal(form(second),undefined)
  assert.ok(second.draw().elements.some(n=>n.role==='alert'&&n.children.includes('请先保存或取消另一张路径图的节点编辑。')))
  open(otherWindow)
  assert.ok(form(otherWindow))
  second.click('a')
  second.draw().button('编辑标签和日期').onClick()
  assert.equal(form(second),undefined)
  first.draw().elements.find(p=>p.placeholder==='默认显示资料标题').onChange({target:{value:'第一份修改'}})
  second.draw().pin('a').onKeyDown(second.point(0,0,{key:'F2'}))
  second.draw().byClass('op-viewport').onKeyDown(second.point(0,0,{key:'F2'}))
  assert.equal(form(second),undefined)
  await form(first).onSubmit(first.point(0,0))
  assert.equal(form(first),undefined)
  assert.equal(first.writes[0].nodes[0].label,'第一份修改')
  second.draw().button('编辑标签和日期').onClick()
  assert.ok(form(second))
  second.draw().button('取消').onClick()
  assert.equal(form(second),undefined)
  first.props.mayLeaveField=()=>false
  open(first)
  assert.equal(form(first),undefined)
  first.props.mayLeaveField=()=>true
  open(first)
  assert.ok(form(first))
  assert.deepEqual(second.writes,[])
})

test('整组节点和连线删除需确认，Esc、输入法、锁定和跨端更新均不会误删', async context => {
  const { draw, click, point, props, writes } = setup(context)
  const press = (key, extra = {}) => draw().byClass('op-viewport').onKeyDown(point(0, 0, { key, ...extra }))
  const confirm = () => draw().button('确认移除')
  click('a'); click('b', { shiftKey: true })
  press('Delete', { nativeEvent: { keyCode: 229 } })
  press('Backspace', { altKey: true })
  assert.equal(confirm(), undefined)
  press('Delete')
  assert.ok(confirm())
  assert.equal(draw().byClass('op-viewport').inert, true)
  draw().byClass('op-path').onKeyDown(point(0, 0, { key: 'Escape' }))
  assert.equal(confirm(), undefined)
  assert.deepEqual(draw().active, ['a', 'b'])
  press('Backspace')
  props.project.revision = 2
  assert.equal(confirm(), undefined)
  props.widget.locked = true
  press('Delete')
  assert.equal(confirm(), undefined)
  assert.equal(writes.length, 0)
  props.widget.locked = false
  draw().button('移除节点和相邻连线，保留资料').onClick()
  await confirm().onClick()
  assert.deepEqual(writes[0].nodes.map(n=>n.id), ['c', 'd'])
  assert.deepEqual(writes[0].edges, [])
  assert.deepEqual(props.project.records, records)
  props.widget.path = graph()
  draw().byClass('op-hit').onClick(point(30, 42))
  draw().button('移除连线').onClick()
  assert.equal(writes.length, 1)
  await confirm().onClick()
  assert.deepEqual(writes[1].edges.map(e=>e.id), ['bc'])
  assert.deepEqual(writes[1].nodes, graph().nodes)
})

test('节点编辑保留未保存内容，Esc 可继续编辑，提交仅排除自身表单，失败和冲突仍可恢复', async context => {
  const saved = []
  const { draw, click, point, down, up, props } = setup(context, { onChange(...args) { saved.push(args); return saved.length > 1 } })
  const event = point(0, 0), form = {}, submit = () => draw().byClass('op-node-form').onSubmit({ ...event, currentTarget: form })
  const field = () => draw().elements.find(p => p.placeholder === '默认显示资料标题')
  click('a')
  draw().pin('a').onKeyDown({ ...event, key: 'F2' })
  assert.equal(draw().byClass('op-node-form')['data-modified'], false)
  for (const name of ['布局与样式', '待安排 · 1', '延伸或分叉']) assert.equal(draw().button(name), undefined)
  field().onChange({ target: { value: '我的草稿' } })
  assert.equal(draw().byClass('op-node-form')['data-modified'], true)
  const submissions = []
  const shortcut = (key, extra) => draw().byClass('op-node-form').onKeyDown({ ...event, key, ...extra,
    currentTarget:{requestSubmit(){submissions.push(key)}} })
  shortcut('Enter', { ctrlKey:true, nativeEvent:{isComposing:true} })
  shortcut('s', { ctrlKey:true, repeat:true })
  shortcut('Enter', { metaKey:true })
  shortcut('s', { ctrlKey:true })
  assert.deepEqual(submissions, ['Enter','s'])
  assert.ok(draw().byClass('op-viewport').inert)
  click('b')
  down(null, event); await up(event)
  assert.deepEqual(draw().active, ['a'])
  const escape = nativeEvent => draw().byClass('op-node-form').onKeyDown({ ...event, key: 'Escape', nativeEvent })
  escape({ isComposing: true })
  assert.equal(draw().button('放弃修改'), undefined)
  escape({})
  draw().button('继续编辑').onClick()
  assert.equal(field().value, '我的草稿')
  await submit()
  assert.equal(field().value, '我的草稿')
  assert.equal(saved[0][0].nodes[0].label, '我的草稿')
  assert.equal(saved[0][1], undefined)
  assert.equal(saved[0][2], form)
  props.widget.path.nodes[0].label = '并发更新'
  await submit()
  assert.equal(saved.length, 1)
  assert.equal(field().value, '我的草稿')
  draw().button('取消').onClick()
  draw().button('放弃修改').onClick()
  assert.equal(draw().byClass('op-node-form'), undefined)
  draw().button('编辑标签和日期').onClick()
  field().onChange({ target: { value: '重写' } })
  await submit()
  assert.equal(saved.length, 2)
  assert.equal(draw().byClass('op-node-form'), undefined)
})

test('图内快捷键从空图开始，选取首尾或全图节点不改变资料选择，锁定时不进入编辑', async context => {
  const { draw, point, props, writes, toggles, selections } = setup(context, { widget: { id: 'w', type: 'path', path: { nodes: [], edges: [] } } })
  const press = (key, extra = {}) => draw().byClass('op-viewport').onKeyDown({ ...point(0, 0), key, ...extra })
  assert.ok(draw().button('添加起点'))
  assert.equal(draw().button('查看全图'), undefined)
  press('Enter', { nativeEvent: { isComposing: true } })
  assert.equal(writes.length, 0)
  press('Enter')
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(writes[0].nodes.length, 1)
  props.widget.path = graph()
  press('End')
  assert.deepEqual(draw().active, ['d'])
  press('Home')
  assert.deepEqual(draw().active, ['a'])
  press('a', { ctrlKey: true })
  assert.deepEqual(draw().active, ['a', 'b', 'c', 'd'])
  props.widget.locked = true
  press('Home'); press('F2')
  assert.equal(draw().byClass('op-node-form'), undefined)
  assert.equal(draw().button('添加节点'), undefined)
  assert.equal(writes.length, 1)
  assert.deepEqual([toggles, selections], [[], []])
})

test('框选后焦点仍在图面时可整组键盘微调，带命令修饰键或在资料控件上不移动', async context => {
  const { draw, point, down, up, writes, selections, toggles } = setup(context)
  down(null, point(-15, -5)); await up(point(90, 30))
  const press = extra => draw().byClass('op-viewport').onKeyDown({ ...point(0, 0), key: 'ArrowDown', ...extra })
  press({ ctrlKey: true })
  press({ target: {} })
  assert.equal(writes.length, 0)
  press({ shiftKey: true })
  assert.deepEqual(writes[0].nodes.map(n => n.y), [10, 30, 10, 30])
  assert.deepEqual(writes[0].edges[0].points.map(p => p.y), [60, 80])
  assert.deepEqual(writes[0].edges[1], graph().edges[1])
  assert.deepEqual(draw().active, ['a', 'b'])
  assert.deepEqual([selections, toggles], [[], []])
})

test('同名资料按来源和日期区分，解除当前关联不会抹去其它节点、跨组件选区和原资料', async context => {
  const items = records.map((r, i) => ({ ...r, title: '同名', channel: `来源${i}`, date: `2026-01-0${i + 1}` }))
  const project = { records: items }, selected = [{ widgetId: 'other', recordId: 'r0', version: 1 }]
  const { draw, click, writes, selections, toggles, props } = setup(context, { project, records: items, selected })
  click('b')
  const picker = draw().byClass('op-add')
  assert.deepEqual(picker.children.slice(1, 3).map(o => o.props.children[0]), ['同名 · 来源0 · 2026-01-01', '同名 · 来源1 · 2026-01-02'])
  await picker.onChange({ target: { value: 'r0' } })
  assert.deepEqual(writes[0].nodes[1].recordIds, ['r0'])
  assert.equal(draw().byClass('op-add').children.some(o => o.props.value === 'r0'), false)
  await draw().button('解除节点关联').onClick()
  assert.deepEqual(writes[1], graph())
  assert.deepEqual(props.selected, selected)
  assert.equal(project.records.length, 4)
  assert.deepEqual([selections, toggles], [[], []])
})
