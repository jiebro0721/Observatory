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
const modules = { './path.css': uri('export default ""') }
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
  let index, effects, captured
  const previous = globalThis.React
  context.after(() => { if (previous) globalThis.React = previous; else delete globalThis.React })
  globalThis.React = {
    createElement: (type, props, ...children) => ({ type, props: { ...props, children: children.flat(Infinity) } }),
    Fragment: 'fragment',
    useState(initial) {
      const i = index++
      if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial
      return [slots[i], next => { slots[i] = typeof next === 'function' ? next(slots[i]) : next }]
    },
    useRef: initial => slots[index++] ??= { current: initial },
    useMemo: fn => fn(),
    useLayoutEffect(fn, deps) {
      const i = index++
      if (deps.some((v, j) => v !== slots[i]?.[j])) effects.push(fn)
      slots[i] = deps
    },
  }
  const viewport = { focus() {}, clientWidth: 300, clientHeight: 200, scrollLeft: 0, scrollTop: 0 }
  const tray = { scrollTop: 0 }
  const scene = { offsetWidth: 600, getBoundingClientRect: () => ({ left: 17, top: -20, width: 600 * ratio }),
    setPointerCapture: id => { captured = id }, hasPointerCapture: id => id === captured, releasePointerCapture: () => { captured = null } }
  function draw() {
    index = 0
    effects = []
    const elements = []
    function visit(el) {
      if (!el?.type) return
      if (typeof el.type === 'function') return visit(el.type(el.props))
      elements.push(el.props)
      el.props.children.forEach(visit)
    }
    visit(PathDiagram(props))
    // Child editors mounted at the end of this tree lose their local state
    // when closed. A new edit must take its base from the latest node.
    slots.length = index
    const byClass = name => elements.find(p => p.className?.split(' ').includes(name))
    const stage = byClass('op-scene')
    stage.ref.current = scene
    byClass('op-viewport').ref.current = viewport
    byClass('op-tray').ref.current = tray
    effects.forEach(run => run())
    return { stage, elements, byClass, pin: id => elements.find(p => p['data-path-node'] === id),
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

test('点选与 Shift 增减节点独立于资料勾选，显式选择关联资料才追加节点、版本和侧栏引用', context => {
  const { draw, click, toggles, selections, writes } = setup(context, { side: true })
  click('a')
  assert.deepEqual(draw().active, ['a'])
  click('c', { shiftKey: true })
  assert.deepEqual(draw().active, ['a', 'c'])
  assert.equal(draw().byClass('op-extend'), undefined)
  const ref = (i, nodeId) => ({ recordId: `r${i}`, widgetId: 'w', side: true, version: i + 1, ...(nodeId && { nodeId }) })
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

test('时间线的样式示意标明作用范围，重复点选保留手调曲线，切换仅修改选中段', async context => {
  const { draw, writes, point } = setup(context, { widget: { id: 'w', type: 'timeline', path: graph() } })
  const samples = new Set()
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
  const { draw, viewport, tray, click, writes, toggles, selections } = setup(context, { widget: { id: 'w', type: 'path', path } })
  viewport.scrollLeft = 625
  draw().button('查看全图').onClick()
  draw()
  assert.notEqual(draw().stage.style.transform, 'scale(1)')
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

test('节点编辑保留未保存内容，Esc 可继续编辑，提交仅排除自身表单，失败和冲突仍可恢复', async context => {
  const saved = []
  const { draw, click, point, down, up, props } = setup(context, { onChange(...args) { saved.push(args); return saved.length > 1 } })
  const event = point(0, 0), form = {}, submit = () => draw().byClass('op-node-form').onSubmit({ ...event, currentTarget: form })
  const field = () => draw().elements.find(p => p.placeholder === '默认显示资料标题')
  click('a')
  draw().pin('a').onKeyDown({ ...event, key: 'F2' })
  assert.equal(draw().byClass('op-node-form')['data-modified'], false)
  field().onChange({ target: { value: '我的草稿' } })
  assert.equal(draw().byClass('op-node-form')['data-modified'], true)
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
