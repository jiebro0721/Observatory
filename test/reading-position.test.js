import assert from 'node:assert/strict'
import test from 'node:test'
import { capturePositions,restorePositions } from '../ui/reading-position.js'

// Every coordinate here is a measured screen pixel, scrolls are in content units.
function view(scale, top, left=0) {
  return { scrollTop:top, scrollLeft:left, offsetWidth:300, items:[],
    getBoundingClientRect:()=>({left:50,top:60,right:50+300*scale,bottom:60+200*scale,width:300*scale,height:200*scale}),
    querySelectorAll(){return this.items},
    querySelector(selector){return selector === '.op-viewport'?this.path:this.nested},
    add(id,y,x=0){
      this.items.push({dataset:{[this.diagram?'pathNode':'recordId']:id},getBoundingClientRect:()=>{
        const top=60+(y-this.scrollTop)*scale,left=50+(x-this.scrollLeft)*scale
        return {top,left,bottom:top+40*scale,right:left+30*scale}
      }})
    },
  }
}
const root=entries=>({querySelectorAll:()=>Object.entries(entries).map(([id,body])=>({dataset:{widgetId:id},querySelector:()=>body}))})

test('连续卡片展开全文后按资料 ID 保持局部偏移，退出恢复卡片、分页表格和概览位置',()=>{
  const cards=view(1.5,672), table=view(.75,0), overview=view(1,0)
  cards.add('p1',20); cards.add('p5',620); cards.add('p6',665); cards.add('p7',810)
  table.add('p9',42); table.nested=view(.75,0,180); overview.nested=view(1,95)
  const board=root({cards,table,overview}), saved=capturePositions(board)
  assert.equal(saved.get('cards').anchor.id,'p6')
  cards.items=[]; cards.add('p1',0); cards.add('p6',1280)
  table.items=[]; table.add('p1',34); table.add('p9',730)
  restorePositions(board,saved,true)
  assert.equal(cards.scrollTop,1287); assert.equal(table.scrollTop,730)
  cards.scrollTop=5200; table.nested.scrollLeft=0; overview.nested.scrollTop=8
  restorePositions(board,saved,false)
  assert.deepEqual([cards.scrollTop,table.scrollTop,table.nested.scrollLeft,overview.nested.scrollTop],[672,0,180,95])
})

test('第一行上方的表头保持可见，缩略组件进入阅读时沿用自身初始定位',()=>{
  const table=view(1,0),hidden=view(1,0)
  table.add('p1',60); hidden.offsetWidth=0
  const board=root({table,hidden}), saved=capturePositions(board)
  hidden.offsetWidth=300; hidden.scrollTop=240
  restorePositions(board,saved,true)
  assert.equal(table.scrollTop,0); assert.equal(hidden.scrollTop,240)
})

test('长图和时间线切换后按相同节点定位，两轴都可恢复；已移除或新增组件互不串位',()=>{
  const body=view(1,0),path=body.path=view(2,340,1700)
  path.diagram=true; path.add('first',360,40); path.add('last',380,1840)
  const saved=capturePositions(root({path:body,removed:view(1,55)}))
  assert.deepEqual(saved.get('path').anchor,{id:'last',x:140,y:40})
  const reading=view(1,0),timeline=reading.path=view(2,0),extra=view(1,4)
  timeline.diagram=true; timeline.add('first',50); timeline.add('last',1150,144)
  restorePositions(root({path:reading,extra}),saved,true)
  assert.deepEqual([timeline.scrollTop,timeline.scrollLeft,extra.scrollTop],[1110,4,4])
  body.path=view(1,0)
  restorePositions(root({path:body}),saved,false)
  assert.deepEqual([body.path.scrollTop,body.path.scrollLeft],[340,1700])
})
