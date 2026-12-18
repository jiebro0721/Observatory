import assert from 'node:assert/strict'
import test from 'node:test'
import { inspectorBox, useInspector } from '../ui/inspector.js'

const rect = (left, top, right, bottom) => ({ left, top, right, bottom })

test('组件浮层优先使用画板两侧或上下空白，窄栏贴边并限制高度，不以组件尺寸为上限', () => {
  const area = rect(100, 60, 1120, 780)
  const box = anchor => inspectorBox(area, anchor, 350, 480)
  assert.deepEqual(box(rect(114, 80, 254, 186)), { left:262, top:80, width:350, maxHeight:704 })
  assert.equal(box(rect(745, 70, 1110, 260)).left, 387)
  assert.equal(box(rect(150, 70, 1090, 218)).top, 226)
  assert.equal(box(rect(140, 650, 1050, 762)).top, 162)
  const narrow = rect(40, 80, 330, 680)
  const panel = inspectorBox(narrow, narrow, 350, 900)
  assert.equal(panel.left, 48); assert.equal(panel.width, 274)
  assert.ok(panel.maxHeight < 400 && panel.maxHeight > 300)
  for (const w of [170, 290, 354, 660, 992]) for (const h of [100, 275, 600]) {
    for (const x of [-800, -6, 110, 225, 790, 1720]) for (const y of [-700, 0, 450, 870]) {
      const b = inspectorBox(rect(0,0,w,h), rect(x,y,x+280,y+100), 350, 400)
      assert.ok(b.left >= 8 && b.left+b.width <= w-8 && b.width > 0)
      assert.ok(b.top >= 8 && b.top+Math.min(b.maxHeight,400) <= h-8 && b.maxHeight > 0)
    }
  }
})

test('浮层挂载时先定宽再测高，跟随画板、主区裁剪和隐藏恢复，外部点击及 Esc 尊重草稿保护', ctx => {
  const listeners = new Map(), watched = []
  const events = {
    addEventListener: (key, fn) => listeners.set(key, fn),
    removeEventListener: (key, fn) => { assert.equal(listeners.get(key), fn); listeners.delete(key) },
  }
  class Observer {
    constructor(fn) { this.run = fn; this.elements = []; watched.push(this) }
    observe(el) { this.elements.push(el) }
    disconnect() { this.elements.length = 0 }
  }
  const win = { ...events, innerWidth:970, innerHeight:790, ResizeObserver:Observer, MutationObserver:Observer }
  const element = (box) => ({ box, contains(el) { return el === this }, getBoundingClientRect() { return this.box } })
  const clip = element(rect(110,140,1000,720)), board = element(rect(100,80,1080,780))
  const frame = element(rect(150,100,470,350)), world = {}, trigger = element(), boundary = element()
  const elements = { '.fb-viewport':board, '.ob-modal-scroll,.ob-scroll':clip, '.fb-world':world, '.fb-frame':frame }
  let closed=0, focused=0, prevented=0, opened=false, cleanup, closeRef
  trigger.focus = () => focused++
  const panel = { ...element(), ownerDocument:{ ...events, defaultView:win }, style:{}, closest:selector=>elements[selector],
    showPopover() { opened=true }, hidePopover() { opened=false }, matches() { return opened },
    get scrollHeight() { assert.ok(opened && this.style.width); return 460 } }
  const previous = globalThis.React
  ctx.after(()=>{ if (previous) globalThis.React=previous; else delete globalThis.React })
  globalThis.React = { useRef:initial => closeRef ??= {current:initial}, useLayoutEffect(fn,deps) {
    if (!deps) fn(); else cleanup ??= fn()
  } }
  const mount = close => useInspector({current:panel}, true, close, { width:350, trigger:{current:trigger}, boundary:{current:boundary} })
  const dismiss = () => closed++
  mount(dismiss)
  assert.equal(opened, true)
  assert.deepEqual(watched[0].elements,[board,clip,frame,panel])
  assert.deepEqual(watched[1].elements,[frame,world])
  assert.deepEqual(panel.style,{visibility:'',width:'350px',left:'478px',top:'148px',maxHeight:'564px'})
  frame.box = rect(650,150,990,450)
  watched[1].run(); assert.equal(panel.style.left,'292px')
  clip.box = rect(0,0,0,0)
  watched[0].run(); assert.equal(panel.style.visibility,'hidden')
  clip.box = rect(520,90,1000,730)
  listeners.get('scroll')({target:clip}); assert.equal(panel.style.visibility,'')
  win.innerWidth=820; listeners.get('resize')(); assert.equal(panel.style.width,'284px')
  const click = target => listeners.get('pointerdown')({target})
  const esc = extras => listeners.get('keydown')({target:panel,key:'Escape',preventDefault:()=>prevented++,...extras})
  for (const target of [panel,trigger,boundary]) click(target)
  for (const extras of [{isComposing:true},{keyCode:229},{defaultPrevented:true},{target:board}]) esc(extras)
  mount(null); click(board); esc()
  assert.equal(closed,0); assert.equal(focused,0)
  mount(dismiss); click(board); esc()
  assert.equal(closed,2); assert.equal(focused,1); assert.equal(prevented,1)
  cleanup()
  assert.equal(opened,false); assert.equal(listeners.size,0)
  assert.ok(watched.every(w=>!w.elements.length))
})
