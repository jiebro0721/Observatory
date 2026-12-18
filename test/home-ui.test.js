import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { transformSync } from 'esbuild'
import { workbenchEnglish } from '../ui/messages.js'

// Load only the source modules, without bundling the client, rendering a DOM
// or opening the user's workbench. Remove the JSX loader after the import.
const ui=new URL('../ui/',import.meta.url)
const hooks=registerHooks({load(url,context,next){
  if(!url.startsWith(ui.href)||!(/\.(jsx|css)$/.test(url)))return next(url,context)
  const text=readFileSync(new URL(url),'utf8')
  if(url.endsWith('.css'))return {format:'module',source:`export default ${JSON.stringify(text)}`,shortCircuit:true}
  const {code,warnings}=transformSync(text,{loader:'jsx',format:'esm',target:'es2022'})
  assert.deepEqual(warnings,[])
  return {format:'module',source:code,shortCircuit:true}
}})
const {homeProjects,projectPreview,homeEnter}=await import('../ui/home.jsx').finally(()=>hooks.deregister())
const project={id:'a',title:'月相记录',goal:'月相记录\n每晚速写',code:'AB12CD',group:'天文',latest:'第九晚',
  channel:'手记',pinned:true,unread:2,widgets:['cards','timeline','notes'],widgetTitles:['资料卡','观测日期','随笔']}
const current={id:'b',code:'345678',title:'绘画',goal:'每晚练习',group:'课堂'}
const archive={...project,id:'c',code:'012345',title:'旧记录',archived:true}
const projects=Object.freeze([project,current,archive])

test('筛选后才把当前对话关联的工程移到首位，主区排序、计数和原数据不变',()=>{
  assert.deepEqual(homeProjects(projects,{},false,'b').shown,[project,current])
  const side=homeProjects(projects,{},true,'b')
  assert.deepEqual(side.shown,[current,project])
  assert.equal(side.activeCount,2)
  for(const scope of [{filter:'unread'},{filter:'pinned'},{group:'天文'},{query:'月相 天文'}]){
    assert.deepEqual(homeProjects(projects,scope,true,'b').shown,[project])
  }
  assert.deepEqual(projects,[project,current,archive])
})

test('只为非空搜索的唯一结果提供回车入口，侧栏只打开已关联工程或只读预览',()=>{
  const find=(view,side=true)=>homeProjects(projects,view,side,'b').shortcut
  for(const scope of [{query:'每晚'},{query:'   ',filter:'pinned'},{filter:'unread'},{query:'无匹配'}])assert.equal(find(scope),null)
  assert.deepEqual(find({query:'每晚',group:'天文'}),{id:'a',mode:'preview'})
  assert.deepEqual(find({query:'345678'}),{id:'b',mode:'panel'})
  assert.deepEqual(find({query:'ab12cd'},false),{id:'a',mode:'panel'})
  const query='旧记录'
  assert.equal(homeProjects(projects,{query}).archiveMatches,1)
  assert.deepEqual(find({query,filter:'archived'},false),{id:'c',mode:'panel'})
})

test('新建和搜索共用回车保护，换行、长按和输入法确认不触发打开',()=>{
  const enter={key:'Enter',nativeEvent:{}}
  assert.equal(homeEnter(enter),true)
  for(const extra of [{key:'Tab'},{shiftKey:true},{repeat:true},{nativeEvent:{isComposing:true}},{nativeEvent:{keyCode:229}},{keyCode:229}]){
    assert.equal(homeEnter({...enter,...extra}),false)
  }
})

test('缩览按真实标题和渠道呈现，去掉目标首行及重复摘要，保留用户组件名',()=>{
  const translate=key=>`en:${key}`
  assert.deepEqual(projectPreview({...project,summary:'  第九晚 '},translate),{
    latest:'第九晚',channel:'手记',snippet:'每晚速写',widgets:[{icon:'card',title:'en:资料卡'},{icon:'clock',title:'观测日期'}],
  })
  const sameTitle=projectPreview({...project,latest:project.title,summary:'整理了两晚的记录'},translate)
  assert.equal(sameTitle.latest,'');assert.equal(sameTitle.channel,'');assert.equal(sameTitle.snippet,'整理了两晚的记录')
  const blank=projectPreview({...current,goal:current.title},translate)
  assert.deepEqual(blank,{latest:'',channel:'',snippet:undefined,widgets:[]})
  const title='🌕'.repeat(42)
  const long=projectPreview({title,goal:title+' 后半段',widgets:['cards','cards','notes']},translate)
  assert.equal(long.snippet,'… 后半段')
  assert.deepEqual(long.widgets.map(w=>w.icon),['card','note'])
})

test('首页控件有英译，列表与小屏样式不覆盖其他页面的同名控件',()=>{
  for(const text of ['工程筛选','工程视图','名称或目标…','最近资料','回车打开','回车预览','回车创建，Shift + Enter 换行','创建后只打开菜单，不会执行任务。']){
    assert.ok(workbenchEnglish[text],text)
  }
  const css=readFileSync(new URL('workbench.css',ui),'utf8')
  const {code,warnings}=transformSync(css,{loader:'css',target:'es2022'})
  assert.deepEqual(warnings,[])
  for(const [,selector] of code.matchAll(/^\s*(\.obv[^{}]+?)\s*\{/gm)){
    if(/\.ob-(?:compose|top|tools|find|grid|list|tiles?|tabs|visit|mini|thumb|switcher)\b/.test(selector))assert.match(selector,/\.ob-home\b/)
  }
  assert.doesNotMatch(css,/#[\da-f]{3,8}\b|\b(?:rgba?|hsla?)\(/i)
})
