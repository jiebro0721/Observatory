import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transform } from 'esbuild'
import { cleanPath, pathLimits, timelineNodeId } from '../server/path.js'
import { appendRecords, arrange, connect, connectedIds, diagramPath, directions, distance, editEdge, editNode, extend, insertNode,
  moreBends, moveNodes, nodeInfo, offset, pathFrame, pathPoint, pathScroll, projectPath, readDrop, references, removeNodes,
  route, snapDirection, unplaced, withinBox } from '../ui/path-model.js'

const records = [
  { id: 'r1', title: '甲', date: '2024-02-01T01:00:00+12:00', version: 3 },
  { id: 'r2', title: '乙', date: '2024-01-31T23:00:00-08:00' },
  { id: 'r3', title: '丙' }, { id: 'r4', title: '丁', date: '2024-02-04' },
]
const ids = records.map(r => r.id)
const empty = () => ({ nodes: [], edges: [] })
function graph() {
  return { nodes: [
    { id: 'nodeA', x: -60, y: 6.25, recordIds: ['r1', 'r2'], label: '节点甲', date: '2024-02-29', labelPosition: 'left' },
    { id: 'nodeB', x: 150, y: 180, recordIds: ['r1'], datePosition: 'hidden' },
  ], edges: [{ id: 'linkAB', from: 'nodeA', to: 'nodeB', type: 'polyline', points: [{ x: 60, y: 6.25 }, { x: 60, y: 180 }] }],
  lineType: 'curve', labelPosition: 'bottom', datePosition: 'top', step: 192, direction: 'ne', spacing: 'equal', order: 'manual' }
}

test('路径图状态可重复清理，模板仅保留布局并稳定重编各层 ID', () => {
  const input = graph()
  const original = structuredClone(input)
  input.nodes[0].preview = { title: '不应导出' }
  input.edges[0].points[0].text = '不应导出'
  input.edges[0].label = '不应导出'
  input.pending = ['r3']; input.content = '不应导出'
  assert.equal(cleanPath(undefined), undefined)
  assert.deepEqual(cleanPath(input), original)
  assert.deepEqual(cleanPath(cleanPath(input)), original)
  const scrubbed = cleanPath(input, true)
  assert.deepEqual(scrubbed, { ...original, nodes: [
    { id: 'n1', x: -60, y: 6.25, labelPosition: 'left' }, { id: 'n2', x: 150, y: 180, datePosition: 'hidden' },
  ], edges: [{ ...original.edges[0], id: 'e1', from: 'n1', to: 'n2' }] })
  assert.deepEqual(cleanPath(scrubbed, true), scrubbed)
  assert.deepEqual(cleanPath(scrubbed), scrubbed)
  assert.equal(input.nodes[0].label, '节点甲')
  input.edges[0].points[0].x = 91
  assert.equal(scrubbed.edges[0].points[0].x, 60)
})

test('拒绝损坏坐标、日期、重复 ID、悬空边、无效控制点及越界设置，模板同样校验', () => {
  for (const value of [null, false, [], {}, { ...empty(), nodes: Array(2) }, { ...empty(), edges: Array(1) },
    { ...empty(), nodes: Array(pathLimits.nodes + 1) }, { ...empty(), edges: Array(pathLimits.edges + 1) }]) {
    assert.throws(() => cleanPath(value))
  }
  const invalid = [
    ...[{ step: 2.5 }, { step: '90' }, { direction: 'top' }, { lineType: 'straight' }, { order: 'secret' }, { spacing: true }]
      .map(patch => ({ ...graph(), ...patch })),
    ...[{ x: Infinity }, { x: '3' }, { x: NaN }, { y: -pathLimits.coordinate - 1 }, { recordIds: 'r1' },
      { recordIds: ['a', 'a'] }, { recordIds: Array(2) }, { recordIds: [null] }, { recordIds: Array(pathLimits.references + 1) },
      { id: 'nodeB' }, { id: '__proto__' }, { id: 'a b' }, { id: 'x'.repeat(129) }, { label: 'a\nb' }, { label: [] },
      { label: 'a\u202eb' }, { label: '\ud800' },
      { date: '2023-02-29' }, { date: '2024-13-32' }, { labelPosition: 'auto' }, { datePosition: 1 }]
      .map(patch => editNode(graph(), 'nodeA', patch)),
    ...[{ type: 'line' }, { type: 'other' }, { type: 'curve', points: [{ x: 1, y: 2 }] }, { points: [] },
      { to: 'nodeA' }, { from: 'missing' }, { points: [{ x: 2, y: NaN }] }, { points: Array(pathLimits.points + 1) }]
      .map(patch => editEdge(graph(), 'linkAB', patch)),
    { ...graph(), edges: [...graph().edges, ...graph().edges] },
    { ...graph(), edges: [...graph().edges, { ...graph().edges[0], from: 'nodeB', to: 'nodeA', id: 'inverse' }] },
  ]
  for (const item of invalid) for (const template of [false, true]) assert.throws(() => cleanPath(item, template))
})

test('兼容旧时间线的本地日历顺序和自定义时间线，投影不触发写入或携带资料内容', () => {
  for (const widget of [{ type: 'timeline' }, { type: 'custom', component: { kind: 'timeline' } }]) {
    const projected = projectPath(widget, records)
    assert.equal(widget.path, undefined)
    assert.deepEqual(projected.nodes.map(n => n.id), ['r4', 'r1', 'r2', 'r3'].map(timelineNodeId))
    assert.deepEqual(projected.nodes.map(n => n.y), [0, 92, 184, 276])
    assert.equal(projected.edges.length, 3)
    assert.equal(JSON.stringify(projected).includes('甲'), false)
    assert.doesNotMatch(JSON.stringify(cleanPath(projected, true)), /tl-|r[1-4]|2024/)
    assert.deepEqual(unplaced(projected, records), [])
    const saved = cleanPath(projected)
    assert.equal(projectPath({ ...widget, path: saved }, []), saved)
    assert.deepEqual(projectPath({ ...widget, path: empty() }, records), empty())
  }
  assert.deepEqual(records.map(r => r.id), ids)
  const custom = { type: 'custom', component: { kind: 'timeline', fields: ['title', 'url'] } }
  assert.equal(projectPath(custom, records).datePosition, 'hidden')
})

test('仅未落盘的时间线收紧行距，四个默认节点和后续延伸使用同一坐标系，已保存的位置与折点不变', () => {
  for (const widget of [{ type: 'timeline' }, { type: 'custom', component: { kind: 'timeline', fields: ['title'] } }]) {
    const shared = projectPath(widget, records), preview = diagramPath(widget, records)
    assert.equal(widget.path, undefined)
    assert.equal(preview.datePosition, shared.datePosition)
    assert.deepEqual(preview.edges, shared.edges)
    assert.deepEqual(preview.nodes, shared.nodes.map((n, i) => ({ ...n, y: 68 * i })))
    const frame = pathFrame(preview)
    assert.equal(frame.rail, true)
    assert.ok(frame.height <= 312 && frame.width <= 220)
    assert.equal(extend(preview, preview.nodes.at(-1)).nodes.at(-1).y, 4 * preview.step)
    for (const saved of [shared, graph(), empty(), moveNodes(preview, new Set([preview.nodes[1].id]), 31, -3)]) {
      const before = structuredClone(saved)
      assert.equal(diagramPath({ ...widget, path: saved }, []), saved)
      assert.deepEqual(saved, before)
    }
    const offset = editNode(preview, preview.nodes[1].id, { x: 31 })
    assert.equal(pathFrame(offset).rail, false)
    assert.equal(pathFrame(editNode(preview, preview.nodes[1].id, { y: 38 })).rail, false)
    const bent = editEdge(preview, preview.edges[0].id, { type: 'polyline', points: [{ x: 510, y: 10 }] })
    assert.ok(!pathFrame(bent).rail && pathFrame(bent).width > 510)
  }
  const horizontal = { type: 'path', recordIds: ids }
  assert.deepEqual(diagramPath(horizontal, records), projectPath(horizontal, records))
})

test('新组件仅将指定资料排成单线，筛选、更新、追加资料均不改变旧坐标和折点', () => {
  const blank = projectPath({ type: 'path' }, records)
  assert.deepEqual(blank, empty())
  const selected = projectPath({ type: 'path', recordIds: ['r3', 'r1', 'missing'] }, records)
  assert.deepEqual(selected.nodes.map(n => n.recordIds), [['r3'], ['r1']])
  assert.equal(selected.edges[0].type, 'line')
  const path = graph(), copy = structuredClone(path)
  const additional = unplaced(path, records)
  assert.deepEqual(additional.map(r => r.id), ['r3', 'r4'])
  const after = appendRecords(path, additional.map(r => r.id))
  assert.deepEqual(path, copy)
  assert.deepEqual(after.edges[0], copy.edges[0])
  assert.deepEqual(after.nodes.slice(0, 2), copy.nodes)
  assert.deepEqual(unplaced(after, records), [])
  assert.doesNotThrow(() => cleanPath(after))
  const fields = new Map(records.map(r => [r.id, r]))
  assert.equal(nodeInfo(path.nodes[0], fields).label, '节点甲')
  assert.equal(nodeInfo(path.nodes[1], fields).label, '甲')
  fields.set('r1', { ...records[0], title: '新版' })
  assert.equal(nodeInfo(path.nodes[1], fields).label, '新版')
  assert.deepEqual(references('w', path.nodes[0], records.slice(0, 2)), [
    { widgetId: 'w', recordId: 'r1', nodeId: 'nodeA', version: 3 },
    { widgetId: 'w', recordId: 'r2', nodeId: 'nodeA', version: 1 },
  ])
  assert.equal(references('w', path.nodes[1], records)[0].nodeId, 'nodeB')
  assert.equal(Object.hasOwn(references('w', null, records)[0], 'nodeId'), false)
})

test('八向点击等长延伸，拖动吸附不变更长度，节点分叉和汇合保留原有连线', () => {
  const g = graph(), [a, b] = g.nodes
  const positions = Object.keys(directions).map(dir => offset(a, dir, g.step))
  assert.equal(new Set(positions.map(position => JSON.stringify(position))).size, 8)
  for (const position of positions) {
    assert.ok(Math.abs(distance(position, a) - g.step) < 1e-8)
    const next = extend(g, a, position)
    assert.deepEqual(next.edges[0], g.edges[0])
    assert.equal(next.edges[1].type, 'curve')
    assert.equal(next.edges[1].from, a.id)
    const c = next.nodes.at(-1), merged = connect(next, c, b)
    assert.equal(merged.edges.filter(e => e.to === b.id).length, 2)
    assert.equal(connect(merged, b, c), merged)
    assert.equal(connect(merged, c, c), merged)
    assert.equal(cleanPath(merged).edges.length, 3)
    assert.deepEqual(removeNodes(merged, new Set([c.id])), g)
  }
  const p = { x: a.x + 18, y: a.y + 19 }, snap = snapDirection(a, p)
  assert.ok(Math.abs(distance(a, p) - distance(a, snap)) < 1e-8)
  assert.ok(Math.abs((snap.x - a.x) - (snap.y - a.y)) < 1e-8)
})

test('双击任一折线段或转角插入，投影到原路由且不丢失其余折点', () => {
  const g = graph(), edge = g.edges[0]
  for (const [p, x, y, first, last] of [
    [{ x: 22, y: 8 }, 22, 6.25, 0, 2], [{ x: 58, y: 74 }, 60, 74, 1, 1],
    [{ x: 132, y: 178 }, 132, 180, 2, 0], [{ x: 60, y: 180 }, 60, 180, 1, 0],
  ]) {
    const next = cleanPath(insertNode(g, edge, p, ['r3']))
    const middle = next.nodes[1]
    assert.deepEqual([middle.x, middle.y, ...middle.recordIds], [x, y, 'r3'])
    assert.deepEqual(next.edges.map(e => e.points?.length || 0), [first, last])
    assert.equal(next.edges[0].to, middle.id)
    assert.equal(next.edges[1].from, middle.id)
  }
  assert.equal(moreBends(edge, ...g.nodes).points.length, 3)
  const straight = editEdge(g, edge.id, route(...g.nodes, 'line'))
  const split = insertNode(straight, straight.edges[0])
  assert.deepEqual(split.edges.map(e => e.type), ['line', 'line'])
  assert.equal(split.nodes[1].x, 45)
})

test('曲线分割前后在同一参数处重合，拖动节点不会移动手工控制点', () => {
  const g = graph(), edge = g.edges[0]
  const curved = editEdge(g, edge.id, route(...g.nodes, 'curve'))
  function at(path, i, t) {
    const [a, b, c, d] = [path.nodes[i], ...path.edges[i].points, path.nodes[i + 1]], u = 1 - t
    const coord = k => u ** 3 * a[k] + 3 * u ** 2 * t * b[k] + 3 * u * t ** 2 * c[k] + t ** 3 * d[k]
    return { x: coord('x'), y: coord('y') }
  }
  for (const t of [0.13, 0.5, 0.85]) {
    const split = cleanPath(insertNode(curved, curved.edges[0], at(curved, 0, t)))
    for (const x of [0, 0.25, 0.5, 0.75, 1]) {
      assert.ok(distance(at(split, 0, x), at(curved, 0, x * t)) < 1e-4)
      assert.ok(distance(at(split, 1, x), at(curved, 0, t + x * (1 - t))) < 1e-4)
    }
  }
  const moved = editNode(curved, 'nodeA', { x: 42, y: -23 })
  assert.deepEqual(moved.edges, curved.edges)
})

test('成组平移仅移动组内折点和曲线控制点，保留跨组选线、孤立节点和资料', () => {
  const g = graph()
  g.nodes.push({ id: 'c', x: 95, y: 20 }, { id: 'd', x: -230, y: 40 }, { id: 'e', x: 0, y: 0 })
  g.edges.push({ id: 'cb', from: 'c', to: 'nodeB', type: 'curve', points: [{ x: -120, y: 80 }, { x: 92, y: -11 }] },
    { id: 'ac', from: 'nodeA', to: 'c', type: 'line' },
    { id: 'da', from: 'd', to: 'nodeA', type: 'polyline', points: [{ x: 36, y: 4 }] })
  const before = structuredClone(g), group = new Set(['nodeB', 'nodeA', 'c', 'e'])
  const moved = moveNodes(g, group, 7.5, -17)
  assert.deepEqual(moved.nodes.map(n => [n.x, n.y]), [[-52.5, -10.75], [157.5, 163], [102.5, 3], [-230, 40], [7.5, -17]])
  assert.deepEqual(moved.edges[0].points, [{ x: 67.5, y: -10.75 }, { x: 67.5, y: 163 }])
  assert.deepEqual(moved.edges[1].points, [{ x: -112.5, y: 63 }, { x: 99.5, y: -28 }])
  assert.deepEqual(moved.edges.slice(2), before.edges.slice(2))
  assert.deepEqual(cleanPath(moveNodes(moved, group, -7.5, 17)), before)
  assert.equal(moveNodes(g, group, 0, 0), g)
  assert.equal(moveNodes(g, new Set(), 1, 1), g)
  assert.deepEqual(moveNodes(g, new Set(['nodeA']), 8, 4), editNode(g, 'nodeA', { x: -52, y: 10.25 }))
  assert.deepEqual(g, before)
})

test('按日期排序与时间比例布置独立，未知日期在末尾，显式重排不改分支拓扑', () => {
  const g = appendRecords(empty(), ids)
  const settings = { direction: 's', order: 'asc', step: 104, spacing: 'equal' }
  const equal = arrange(g, records, settings)
  assert.deepEqual(equal.nodes.map(n => n.recordIds[0]), ['r2', 'r1', 'r4', 'r3'])
  assert.deepEqual(equal.nodes.map(n => n.y), [0, 104, 208, 312])
  equal.edges.forEach((e, i) => assert.deepEqual([e.from, e.to], [equal.nodes[i].id, equal.nodes[i + 1].id]))
  const timed = arrange(g, records, { ...settings, spacing: 'time' })
  assert.deepEqual(timed.nodes.map(n => n.y), [0, 104, 416, 520])
  const branch = connect(g, g.nodes[0], g.nodes[2])
  const rearranged = arrange(branch, records, { ...settings, order: 'desc' })
  assert.deepEqual(rearranged.edges, branch.edges)
  const preset = arrange(empty(), records, {}, true)
  assert.deepEqual(preset.nodes.map(n => n.recordIds[0]), ['r4', 'r1', 'r2', 'r3'])
  assert.doesNotThrow(() => cleanPath(preset))
})

test('同日、未知日期和千年跨度的时间间隔重排保持坐标有效且不覆盖节点', () => {
  const dates = ['0001-01-01', '0001-01-02', '0001-01-02', '9999-12-31', '']
  const entries = dates.map((date, i) => ({ date, id: `day${i}` }))
  const before = appendRecords(empty(), entries.map(r => r.id))
  const timed = cleanPath(arrange(before, entries, { direction: 'w', step: 300, spacing: 'time', order: 'asc' }))
  assert.deepEqual(timed.nodes.slice(0, 3).map(n => n.x), [0, -300, -600])
  assert.ok(timed.nodes[3].x < -100_000)
  assert.equal(timed.nodes[3].x - timed.nodes[4].x, 300)
})

test('缩放画板内拖入坐标换算、反向框选、跨工程和损坏的拖放数据', () => {
  const g = graph(), frame = pathFrame(g), origin = { left: 42, top: -76 }
  for (const scale of [0.25, 1, 1.5, 4]) for (const p of g.nodes) {
    const client = { clientX: origin.left + (p.x - frame.left) * scale, clientY: origin.top + (p.y - frame.top) * scale }
    assert.deepEqual(pathPoint(frame, origin, scale, client), { x: p.x, y: p.y })
  }
  assert.deepEqual(withinBox(g.nodes, g.nodes[1], g.nodes[0]), g.nodes)
  assert.deepEqual(withinBox(g.nodes, { x: -90, y: 0 }, { x: 0, y: 100 }), [g.nodes[0]])
  assert.deepEqual(readDrop('["r1","r2","r2","unknown"]', records), ['r1', 'r2'])
  for (const data of ['', '{bad', 'null', '{}', '["unknown"]', '[null]']) assert.deepEqual(readDrop(data, records), [])
})

test('路径组件及局部主题样式可通过分发转换', async () => {
  for (const name of ['path.jsx', 'path-tools.jsx', 'path.css']) {
    const text = await readFile(new URL(`../ui/${name}`, import.meta.url), 'utf8')
    const loader = name.endsWith('jsx') ? 'jsx' : 'css'
    const { warnings, code } = await transform(text, { loader, target: 'es2022' })
    assert.deepEqual(warnings, [])
    if (loader === 'css') {
      assert.doesNotMatch(text, /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?)\(|:root\b|\b(?:html|body)\s*\{/i)
      assert.doesNotMatch(text, /radial-gradient\(/)
      for (const rule of code.matchAll(/^([^@{}\s].*?)\s*\{/gm)) assert.match(rule[1], /^\.obv\b/)
      const pin = text.match(/\.op-path \.op-pin\s*\{([^}]+)\}/)?.[1]
      for (const css of ['width: max-content', 'max-width: none', 'white-space: nowrap', 'justify-content: center', 'align-items: center']) {
        assert.ok(pin?.includes(css), css)
      }
    }
  }
})

test('长图定位在可见范围内居中，保留负原点，跨屏选区优先显示最后选择的节点', () => {
  const frame = { left: -150, top: -75, width: 2200, height: 800 }
  const view = { clientWidth: 300, clientHeight: 160 }
  const a = { x: 710, y: 220 }, b = { x: 860, y: 240 }
  assert.deepEqual(pathScroll(frame, view, [a, b]), { scrollLeft: 785, scrollTop: 225 })
  assert.deepEqual(pathScroll(frame, view, [a, { x: 1520, y: 240 }]), { scrollLeft: 1520, scrollTop: 225 })
  assert.deepEqual(pathScroll(frame, view, [{ x: 2000, y: 690 }]), { scrollLeft: 1900, scrollTop: 640 })
  assert.deepEqual(pathScroll(frame, view, [{ x: -145, y: -68 }]), { scrollLeft: 0, scrollTop: 0 })
  assert.deepEqual(pathScroll(frame, view, [], { scrollLeft: 970, scrollTop: 700 }), { scrollLeft: 970, scrollTop: 640 })
  assert.deepEqual(pathScroll({ ...frame, width: 180, height: 40 }, view, [a]), { scrollLeft: 0, scrollTop: 0 })
})

test('选择终点排除自身、入边和出边，未关联节点仍可直接连接', () => {
  const g = graph(), a = g.nodes[0], b = g.nodes[1], c = { id: 'nodeC', x: 15, y: 260 }, d = { id: 'nodeD', x: 0, y: 0 }
  const next = connect({ ...g, nodes: [...g.nodes, c, d] }, b, c)
  assert.deepEqual(connectedIds(next, b), new Set([a.id, b.id, c.id]))
  assert.deepEqual(connectedIds(next, c), new Set([c.id, b.id]))
  assert.deepEqual(connectedIds(next, d), new Set([d.id]))
  assert.equal(cleanPath(connect(next, b, d)).edges.length, 3)
})
