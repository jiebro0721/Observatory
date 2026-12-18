import assert from 'node:assert/strict'
import test from 'node:test'
import {
  arrangeFrames, bindRecords, bounds, changeLayer, duplicateWidgets, expandGroups, fitView, frameView, placeInGap,
  inMarquee, marquee, miniMap, patchFrames, placeWidgets, projectFrames, recordIdsOf, removeFrames, selectFrames,
  inView, revealCamera, toBoard, toScreen, transformFrames, widgetSize, zoomAt, scaleFrames,
} from '../ui/board-math.js'
import { starterLayout } from '../server/board-layout.js'

const layout = { columns: 2, widgets: [
  { id: 'a', type: 'cards' }, { id: 'b', type: 'timeline' }, { id: 'c', type: 'notes', content: 'draft' },
] }
const close = (value, target) => assert.ok(Math.abs(value - target) < 1e-7, `${value} ≠ ${target}`)
const frame = (id, x = 0, y = 0) => ({ id, x, y, width: 200, height: 100, z: x, widget: { id, type: 'cards' } })

test('投影旧布局不修改原件，保留一栏和两栏的顺序及显式零值', () => {
  const original = structuredClone(layout)
  const positions = l => projectFrames(l).map(f => [f.x, f.y, f.width, f.height, f.z])
  assert.deepEqual(positions(layout), [
    [0, 0, 480, 420, 0], [504, 0, 480, 420, 1], [0, 444, 480, 420, 2],
  ])
  assert.deepEqual(positions({ ...layout, columns: 1 })[1], [0, 444, 840, 420, 1])
  const custom = patchFrames(layout, [{ id: 'b', z: 0, x: 0, y: -36, width: 338, board: 'second' }])
  assert.deepEqual(positions(custom)[1], [0, -36, 338, 420, 0])
  assert.equal(custom.widgets[1].board, undefined)
  assert.deepEqual(layout, original)
})

test('旧侧栏位置、隐藏和路径不会覆盖主布局；几何更新不能改写路径或原件', () => {
  const source = { ...layout, sideIndependent: true, boards: [{ id: 'main', title: '首页' }], widgets: [
    { id: 'a', x: 120, group: 'g', hidden: true, path: { x: 1 }, side: { hidden: false, group: '', path: { x: 2 }, y: 35 } },
    { id: 'b', locked: true, x: 200 },
  ] }
  const before = structuredClone(source)
  const [a, b] = projectFrames(source)
  assert.deepEqual([a.x, a.y, a.hidden, a.group], [120, 0, true, 'g'])
  const next = patchFrames(source, [{ ...a, x: 0, content: 'never', path: {} }, { ...b, y: 100 }])
  assert.deepEqual(next.widgets[0].path, { x: 1 })
  assert.equal(next.widgets[0].x, 0)
  for (const key of ['side', 'content', 'widget']) assert.equal(Object.hasOwn(next.widgets[0], key), false)
  assert.deepEqual(next.widgets[1], source.widgets[1])
  assert.equal(next.boards, undefined)
  assert.equal(next.sideIndependent, undefined)
  assert.deepEqual(source, before)
})

test('组件跟随画板几何，缩小视野时正文仍可读，单独内容缩放不影响边框',()=>{
  const f={x:-200,y:40,width:488,height:428,contentScale:1}
  for(const zoom of [.43,.64,1,1.8]){
    const {box,scale,compact}=frameView(f,zoom)
    assert.deepEqual(box,toScreen(f,{x:0,y:0,zoom}))
    assert.equal(scale,Math.max(1,zoom));assert.equal(compact,false)
    assert.deepEqual(frameView({...f,contentScale:1.5},zoom),{box,scale:scale*1.5,compact})
  }
  assert.equal(frameView(f,.24).compact,true)
  assert.equal(frameView({...f,width:120},1).compact,false)
})

test('工具栏新增避让已有组件，首选视野内间隔 16 的空位；指定落点不自动挪动',()=>{
  const point={x:10,y:15},camera={zoom:.64,x:0,y:0},viewport={width:600,height:230}
  const [tile]=placeWidgets('notes',{point,top:2}),first={...tile,locked:true}
  const second=placeInGap(tile,[first],camera,viewport)
  assert.deepEqual(second,{...tile,x:10+336+16})
  const third=placeInGap(tile,[first,second],camera,viewport)
  assert.ok([first,second].every(f=>f.x+f.width+16<=third.x||f.y+f.height+16<=third.y||third.x+third.width+16<=f.x||third.y+third.height+16<=f.y))
  assert.deepEqual(placeInGap(tile,[second],camera,viewport),tile)
  assert.deepEqual({x:tile.x,y:tile.y},point)
})

test('主区和窄栏适配默认面板时保留概览指标，极小尺寸才显示缩略图', () => {
  const frames=projectFrames(starterLayout()),overview=frames.find(f=>f.widget.type==='overview')
  assert.deepEqual(widgetSize('overview'),{width:384,height:224})
  for(const width of [534,350,326]) {
    const view=fitView(bounds(frames),{width,height:520},width<500?12:24)
    assert.equal(frameView(overview,view.zoom).compact,false)
  }
  assert.equal(frameView(overview,.25).compact,true)
  const timeline=frames.find(f=>f.widget.type==='timeline')
  const narrow=fitView(bounds(frames),{width:406,height:520},12)
  const view=frameView(timeline,narrow.zoom)
  assert.ok(view.box.width>=164 && view.box.width<166 && view.box.height>=160 && !view.compact)
  for(const type of ['timeline','path']){
    assert.equal(frameView({...timeline,widget:{type},height:280},.5).compact,true)
    assert.equal(frameView({...timeline,widget:{type},height:320},.5).compact,false)
  }
})

test('删除旧版组件时，其他组件不回流，已锁定的组件不能被移除', () => {
  const before = structuredClone(layout)
  before.widgets[1].locked = true
  before.widgets[2].side = { y: -42 }
  const next = removeFrames(before, ['a', 'b'])
  const boxes = value => projectFrames(value).map(({ id, x, y, z }) => [id, x, y, z])
  assert.deepEqual(boxes(next), boxes(before).slice(1))
  assert.equal(next.widgets[1].content, 'draft')
  assert.equal(before.widgets[1].x, undefined)
})

test('视口转换、缩放锚点和适配在负坐标下互逆，缩略图包括已移出视口的组件', () => {
  const viewport = { width: 330, height: 480 }, box = { x: -680, y: -250, width: 640, height: 400 }
  const view = fitView(box, viewport)
  const screen = toScreen(box, view)
  assert.equal(screen.x, 24)
  assert.equal(screen.x + screen.width, 306)
  const anchor = { x: 30, y: 132 }, next = zoomAt(view, anchor, 1.8)
  close(toBoard(anchor, next).x, toBoard(anchor, view).x)
  close(toBoard(anchor, next).y, toBoard(anchor, view).y)
  const map = miniMap([box], { x: -1000, y: -300, zoom: 1 }, viewport, { width: 152, height: 96 })
  assert.ok(toScreen(box, map.transform).x >= 5.99)
  assert.ok(map.windowBox.x + map.windowBox.width <= 146.01)
  close(toBoard(map.windowBox, map.transform).x, 1000)
  assert.deepEqual(fitView(null, viewport), { x: 24, y: 24, zoom: 1 })
})

test('找回移出视野的组件时只移动相机，不改变缩放和已在视野内的边', () => {
  const view = { x: 10, y: 20, zoom: 1 }, viewport = { width: 300, height: 200 }
  assert.deepEqual(revealCamera(view, { x: 20, y: 30, width: 60, height: 50 }, viewport), {})
  const left = revealCamera(view, { x: -100, y: 30, width: 60, height: 50 }, viewport)
  assert.deepEqual(left, { x: 124, y: 20 })
  const bottom = revealCamera(view, { x: 20, y: 180, width: 60, height: 50 }, viewport)
  assert.deepEqual(bottom, { x: 10, y: -54 })
  assert.deepEqual(view, { x: 10, y: 20, zoom: 1 })
  assert.deepEqual(revealCamera(view, frame('a'), { width: 0, height: 0 }), {})
})

test('区分组件完全离开与局部在视野内，考虑非整倍缩放和负坐标', () => {
  const viewport = { width: 300, height: 220 }, view = { x: 10, y: -10, zoom: .5 }
  assert.equal(inView(frame('a', -220, 60), view, viewport), false)
  assert.equal(inView(frame('a', -219, 60), view, viewport), true)
  assert.equal(inView(frame('a', 580, 60), view, viewport), false)
  assert.equal(inView(frame('a', 0, 460), view, viewport), false)
  assert.equal(inView(frame('a', 0, -80), view, viewport), false)
  assert.equal(inView({ ...frame('a', -200, -90), width: 1024, height: 640 }, view, viewport), true)
})

test('窄侧栏居中放置一批资料时，完整的组件组可见，坐标和相对间距不变', () => {
  const options = { ids: ['r1','r2','r3'], center: { x: -200, y: 100 }, top: 1 }
  const widgets = placeWidgets('individual', options)
  const box = bounds(widgets)
  assert.deepEqual([box.x + box.width / 2, box.y + box.height / 2], [-200, 100])
  const viewport = { width: 298, height: 280 }, camera = { x: -55, y: 8, zoom: 1.5 }
  const moved = revealCamera(camera, box, viewport, 12)
  assert.ok(moved.zoom < camera.zoom)
  const rect = toScreen(box, moved)
  assert.ok(rect.x >= 11.99 && rect.y >= 11.99 && rect.x + rect.width <= 286.01 && rect.y + rect.height <= 268.01)
  assert.equal(widgets[1].x - widgets[0].x, 368)
  assert.equal(widgets[2].y - widgets[0].y, 320)
})

test('反向框选命中交叠区域，按组切换，跳过隐藏实例', () => {
  const frames = ['a', 'b', 'c', 'd'].map((id, i) => ({ ...frame(id, i * 300), group: i < 3 ? 'g' : '', hidden: i === 2 }))
  const box = marquee({ x: 50, y: 80 }, { x: -30, y: -50 })
  assert.deepEqual(inMarquee(frames, box), ['a'])
  assert.deepEqual(expandGroups(frames, ['a']), ['a', 'b'])
  assert.deepEqual(selectFrames(frames, ['d'], ['b'], true), ['d', 'a', 'b'])
  assert.deepEqual(selectFrames(frames, ['a', 'b', 'd'], ['b'], true), ['d'])
  assert.deepEqual(selectFrames(frames, ['a'], ['d'], false), ['d'])
})

for (const edge of ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']) {
  test(`八向缩放 ${edge} 只移动手柄所在的边，保持对侧不动`, () => {
    const before = frame('a', -30, 20)
    const { frames: [after] } = transformFrames([before], { x: 24, y: -20 }, { edge })
    close(after.x, before.x + (edge.includes('w') ? 24 : 0))
    close(after.y, before.y - (edge.includes('n') ? 20 : 0))
    close(after.x + after.width, before.x + before.width + (edge.includes('e') ? 24 : 0))
    close(after.y + after.height, before.y + before.height - (edge.includes('s') ? 20 : 0))
  })
}

test('成组缩放保持成员比例并限制最小值，遇到锁定项拒绝整体移动', () => {
  const source = [frame('a'), frame('b', 220)]
  const { frames } = transformFrames(source, { x: 1000, y: 1000 }, { edge: 'nw' })
  close(frames[0].width, 112)
  close(frames[1].height, 64)
  close(frames[1].x - frames[0].x, 220 * 112 / 200)
  close(frames[1].x + frames[1].width, 420)
  source[0].locked = true
  assert.equal(transformFrames(source, { x: 5, y: 6 }).frames, source)
})

test('智能吸附按屏幕阈值选择最近中心或边，优先于网格，支持关闭', () => {
  const source = [frame('a')], move = { x: 9, y: -10 }
  const others = [frame('b', 212, 400)]
  const smart = transformFrames(source, move, { zoom: 1, others, snap: true, grid: true })
  assert.deepEqual([smart.frames[0].x, smart.frames[0].y, smart.guides.x], [12, -16, 212])
  const far = transformFrames(source, move, { zoom: 3, others, snap: true })
  assert.equal(far.frames[0].x, 9)
  assert.equal(far.guides.x, undefined)
  const resize = transformFrames(source, move, { edge: 'e', others, snap: true })
  close(resize.frames[0].width, 212)
  assert.equal(resize.frames[0].height, 100)
  const center = transformFrames(source, { x: 10, y: 0 }, { others: [frame('b', 112)], snap: true })
  assert.equal(center.guides.x, 112)
  assert.equal(center.frames[0].x, 12)
})

test('对齐与等间隙分布以组为单位，组内位置保持不变', () => {
  const group = [{ ...frame('a'), group: 'g' }, { ...frame('b', 80, 60), group: 'g' }]
  const source = [...group, frame('c', 330, 170), frame('d', 800, 500)]
  const centered = arrangeFrames(source, 'center')
  assert.equal(centered[1].x - centered[0].x, 80)
  assert.equal(centered[0].x + bounds(group).width / 2, centered[2].x + centered[2].width / 2)
  const horizontal = arrangeFrames(source, 'spaceX')
  assert.equal(horizontal[2].x - 280, 800 - horizontal[2].x - horizontal[2].width)
  const vertical = arrangeFrames(source, 'spaceY')
  assert.equal(vertical[2].y - 160, 500 - vertical[2].y - vertical[2].height)
  assert.equal(arrangeFrames(group, 'spaceX'), group)
})

test('层级调整仅修改选中组件的 z，保留锁定项和原始阅读顺序', () => {
  const frames = ['a', 'b', 'c', 'd'].map((id, i) => ({ ...frame(id), z: i, locked: id === 'b' }))
  const order = action => {
    const [change] = changeLayer(frames, ['a'], action)
    return frames.map(f => f.id === change?.id ? change : f).sort((a, b) => a.z - b.z).map(f => f.id).join('')
  }
  assert.equal(order('up'), 'bacd')
  assert.equal(order('front'), 'bcda')
  assert.equal(order('back'), 'abcd')
  assert.deepEqual(changeLayer(frames, ['b'], 'front'), [])
  assert.deepEqual(frames.map(f => f.z), [0, 1, 2, 3])
})

test('层级相同或已到数值上限时，重排相邻未锁定层，避免无意义的历史记录', () => {
  const frames = ['a', 'b', 'c', 'd'].map(id => ({ ...frame(id), z: 1_000_000, locked: id === 'a' }))
  const first = changeLayer(frames, ['b'], 'front')
  assert.deepEqual(first, []) // A locked layer at the maximum already pins the order above it.
  frames[0].z = 999_990
  const changes = changeLayer(frames, ['b'], 'up')
  assert.ok(!changes.some(f => f.id === 'a'))
  const after = frames.map(f => changes.find(p => p.id === f.id) || f)
  assert.deepEqual(after.sort((a, b) => a.z - b.z).map(f => f.id), ['a', 'c', 'b', 'd'])
  assert.deepEqual(changeLayer(frames, ['d'], 'front'), [])
})

test('拖放资料过滤异工程、无效和重复 id，恢复移除项并保留全部资料订阅', () => {
  const records = [{ id: 'one', version: 3 }, { id: 'two' }]
  assert.deepEqual(recordIdsOf('not JSON', records), [])
  assert.deepEqual(recordIdsOf('{}', records), [])
  const ids = recordIdsOf('["one",{},"foreign","one"]', records)
  assert.deepEqual(ids, ['one'])
  assert.deepEqual(bindRecords({ excluded: ['one', 'two'] }, ids, records), { excluded: ['two'] })
  assert.deepEqual(bindRecords({ recordIds: ['two'] }, ids, records).recordIds, ['two', 'one'])
  assert.deepEqual(bindRecords({ recordIds: [] }, ids, records).recordIds, ['one'])
  const locked = { locked: true, recordIds: [] }
  assert.equal(bindRecords(locked, ids, records), locked)
  const note = bindRecords({ type: 'notes', noteStyle: { color: 'paper' } }, ids, records)
  assert.deepEqual(bindRecords(note, ids, records).noteStyle, {
    color: 'paper', references: [{ widgetId: 'library', recordId: 'one', version: 3 }],
  })
})

test('放置资料时独立卡逐条绑定，组合、表格、路径及个人组件一次绑定全部', () => {
  const components = [{ id: 'mine', design: { width: 800, height: 200 } }]
  const options = { components, point: { x: -12, y: 80 }, ids: ['one', 'two', 'three'], top: 7, board: 'other' }
  const separate = placeWidgets('individual', options)
  assert.deepEqual(separate.map(w => w.recordIds), [['one'], ['two'], ['three']])
  assert.equal(separate[0].type, 'cards')
  assert.ok(separate[1].x >= separate[0].x + separate[0].width)
  assert.ok(separate[2].y >= separate[0].y + separate[0].height)
  for (const type of ['cards', 'table', 'path', 'mine']) {
    const [w] = placeWidgets(type, { ...options, independent: true })
    assert.deepEqual(w, { type, ...options.point, ...widgetSize(type, components), z: 8, recordIds: options.ids })
  }
  assert.deepEqual(widgetSize('mine', components), { width: 832, height: 312 })
  assert.equal(Object.hasOwn(placeWidgets('table', { ...options, ids: undefined })[0], 'recordIds'), false)
})

test('复制粘贴使用原实例 id 和新组，保留相对位置但不会重建其他画板', () => {
  const frames = [{ ...frame('a', 12), group: 'old' }, { ...frame('b', 24), group: 'old' }]
  const copies = duplicateWidgets(frames, { board: 'other', top: 9, offset: { x: 10, y: -5 }, newId: () => 'new' })
  assert.deepEqual(copies.map(w => [w.id, w.copyOf, w.group, w.x, w.y, w.z, w.board]), [
    [undefined, 'a', 'new', 22, -5, 10, undefined], [undefined, 'b', 'new', 34, -5, 11, undefined],
  ])
  assert.equal(copies[0].component, undefined)
})

test('角点等比缩放以对角为锚，选中组件共用比例，文字缩放有上下限',()=>{
  const pair=[{...frame('a'),contentScale:1.25},{...frame('b',300,150),contentScale:.75}]
  for(const edge of ['nw','ne','sw','se']){
    const x=edge.includes('w')?-250:250,y=edge.includes('n')?-125:125
    const out=scaleFrames(pair,{x,y},edge)
    assert.deepEqual(bounds(out),{x:Math.min(x,0),y:Math.min(y,0),width:750,height:375})
    assert.equal(out[0].contentScale,1.875)
    assert.equal(out[1].contentScale,1.125)
    assert.equal(out[1].x-out[0].x,450)
    assert.equal(out[1].y-out[0].y,225)
  }
  const enlarged=scaleFrames(pair,{x:5000,y:2500},'se')
  assert.equal(enlarged[0].contentScale,3)
  assert.equal(enlarged[1].width,480)
  assert.deepEqual(scaleFrames(pair,{x:0,y:50},'s'),pair)
  const locked=[...pair,{...frame('l'),locked:true}]
  assert.equal(scaleFrames(locked,{x:30,y:30},'se'),locked)
  const min=scaleFrames([{...frame('c'),contentScale:.3}],{x:-180,y:-90},'se')
  assert.equal(min[0].contentScale,.25)
})

test('移动旧组件不补写缩放，内容缩放与边框尺寸互不覆盖，主区和侧栏共享比例',()=>{
  const initial=projectFrames(layout)
  assert.equal(initial[0].contentScale,1)
  const moved=patchFrames(layout,transformFrames(initial.slice(0,1),{x:18,y:19}).frames)
  assert.equal(Object.hasOwn(moved.widgets[0],'contentScale'),false)
  const scaled=patchFrames(moved,[{id:'a',contentScale:1.25}])
  assert.deepEqual(bounds(projectFrames(moved)),bounds(projectFrames(scaled)))
  assert.equal(projectFrames(scaled)[0].contentScale,1.25)
  const restored=patchFrames(scaled,[{id:'a',contentScale:1}])
  assert.equal(projectFrames(restored)[0].contentScale,1)
  assert.equal(restored.widgets[0].side,undefined)
  assert.equal(scaled.widgets[0].contentScale,1.25)
})
