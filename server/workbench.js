import { join } from 'node:path'
import { lstatSync, mkdirSync } from 'node:fs'
import { Catalog } from './catalog.js'
import { applyRecords, normalizeLimits } from './records.js'
import { uid, builtins, text, check, firstLayout, asTemplate, arrange, reviseLayout, definition, applyTemplate } from './layout.js'
import { exportLibrary, importLibrary } from './library-transfer.js'

const codeOf = id=>id.slice(0,6).toUpperCase()
const identity = ({id,title,code})=>({id,title,code})
function preview(p) {
  const newest=p.records.reduce((latest,next)=>!latest||next.updated>latest.updated?next:latest,null)
  const running=p.runs.find(r=>r.status==='running')
  return {...identity(p),revision:p.revision,updated:p.updated,created:p.created,pinned:p.pinned,archived:p.archived,
    group:p.group,goal:p.goal.slice(0,220),origin:p.origin,count:p.records.length,unread:p.records.filter(x=>x.unread).length,
    latest:newest?.title,channel:newest?.channel,summary:p.runs[0]?.summary?.slice(0,200),status:running?.status??p.runs[0]?.status,
    columns:p.layout.columns,widgetTitles:p.layout.widgets.slice(0,3).map(w=>w.title),
    widgets:p.layout.widgets.slice(0,6).map(x=>x.component?.kind||x.type),scheduled:p.routine?.active,scheduledAt:p.routine?.scheduledAt}
}
const validateSession = s=>check(typeof s==='string' && s.trim() && s.length<=256,'请从 DSH 对话操作')

export class Workbench {
  constructor(root, now=Date.now) {
    this.catalog=new Catalog(root)
    this.now=now
    this.notices=new Map()
  }
  close(){this.notices.clear();this.catalog.close()}
  workspace(){
    const path=join(this.catalog.root,'观测站')
    mkdirSync(path,{recursive:true,mode:0o700})
    const s=lstatSync(path)
    check(s.isDirectory() && !s.isSymbolicLink(),'观测站工作区路径不可用')
    return {path}
  }
  get(id){
    const p=this.catalog.get(id)
    check(p,'找不到工程，请重新选择')
    return p
  }
  resolve(selector){
    const q=text(selector,240,true).toLowerCase()
    const all=this.catalog.list().filter(x=>!x.archived)
    const matches=all.filter(x=>x.id===q||x.code.toLowerCase()===q||x.title.toLowerCase()===q)
    check(matches.length===1, matches.length?'有多个同名工程，请用短编号选择':'找不到这个工程，请在列表中选择')
    return matches[0]
  }
  current(sid){
    validateSession(sid)
    const id=this.catalog.bound(sid)
    return id?this.get(id):null
  }
  bind(sid,id){
    validateSession(sid)
    const prev=this.current(sid)
    if(prev?.routine?.sessionId===sid)check(id===prev.id,'这是专用定时对话，请另开普通对话')
    if (id!==null) check(!this.get(id).archived,'请先恢复归档工程')
    this.catalog.bind(sid,id)
    return id?identity(this.get(id)):null
  }
  setRoutine(id,routine){
    const p=this.get(id)
    const old=p.routine?.sessionId, sid=routine?.sessionId
    if(sid) {
      validateSession(sid)
      const binding=this.catalog.bound(sid)
      check(!binding || binding===id,'定时对话已经关联其他工程')
    }
    const saved=this.save({...p,routine:routine??null})
    if(old && old!==sid && this.catalog.bound(old)===id)this.catalog.bind(old,null)
    if(sid)this.catalog.bind(sid,id)
    return saved
  }
  intent(sid,notice){
    validateSession(sid)
    if(notice){
      if(this.notices.size>=200)this.notices.delete(this.notices.keys().next().value)
      this.notices.set(sid,{...notice,nonce:uid(),at:this.now()})
      return
    }
    const value=this.notices.get(sid)
    return value && this.now()-value.at<60000?value:null
  }
  save(p){return this.catalog.save({...p,updated:this.now()},p.revision)}
  create({goal='',title='',template,origin='manual',limits}={}){
    goal=text(goal,16000)
    title=text(title,120)||Array.from(goal.split(/\r?\n/)[0]).slice(0,42).join('')
    check(title,'请填写工程名称或目标')
    const library=this.catalog.library(), now=this.now()
    let id=uid()
    const codes=new Set(this.catalog.list().map(p=>p.code))
    while(codes.has(codeOf(id)))id=uid()
    return this.catalog.create({schema:1,id,code:codeOf(id),title,goal:goal||title,created:now,updated:now,
      revision:1,origin,group:'',instructions:'',archived:false,pinned:false,limits:normalizeLimits(limits),
      layout:firstLayout(template,library),allowed:Object.keys(builtins),records:[],history:[],runs:[],routine:null})
  }
  start(id,sid,prompt,limits){
    const p=this.get(id)
    check(!p.archived && this.catalog.bound(sid)===id,'请先在当前对话选择这个工程')
    const run={id:uid(),sessionId:sid,started:this.now(),status:'running',counts:{},added:0,updated:0,
      prompt:text(prompt||p.goal,18000,true),limits:normalizeLimits(limits??p.limits)}
    if(p.routine?.sessionId===sid)run.routine=p.routine.id
    p.runs.unshift(run)
    p.runs=p.runs.filter((r,i)=>i<100||r.status==='running')
    this.save(p)
    return run
  }
  fail(project,runId,message){
    const p=this.get(project), r=p.runs.find(x=>x.id===runId)
    if(r?.status==='running') {
      Object.assign(r,{status:'failed',ended:this.now(),summary:String(message).slice(0,500)})
      this.save(p)
    }
  }
  overview(){
    const projects=this.catalog.list().map(preview).sort((a,b)=>+b.pinned-+a.pinned || b.updated-a.updated)
    return {projects,library:this.catalog.library(),root:this.catalog.root}
  }
  details(id){
    const project=this.get(id)
    const sessions=this.catalog.sessions(id).filter(x=>x!==project.routine?.sessionId)
    return {project,sessions,library:this.catalog.library(),path:join(this.catalog.root,'projects',id)}
  }
  // Read the token *before* the payload so a concurrent commit can at most
  // cause another refresh. A cache hit never loads the large JSON documents.
  readView({project,sessionId,token}){
    const current=JSON.stringify([this.catalog.syncToken(),project||null,sessionId||null])
    if(current===token)return {token:current,unchanged:true}
    const view=project?this.details(project):this.overview()
    if(sessionId){
      const bound=this.current(sessionId)
      view.binding=bound?identity(bound):null
    }
    return {...view,token:current}
  }
  transfer(input){
    const lib=this.catalog.library()
    if(input.operation==='export'){
      const include=input.include
      if(include===undefined)return exportLibrary(lib)
      check(typeof include?.templates==='boolean'&&typeof include?.components==='boolean'&&
        (include.templates||include.components),'请选择导出内容')
      return exportLibrary({components:include.components?lib.components:[],templates:include.templates?lib.templates:[]})
    }
    check(input.operation==='review'||input.operation==='import','不支持的个人库操作')
    check(lib.revision===input.libraryRevision,'个人库已更新，请刷新再保存')
    const {library,report}=importLibrary(lib,input.bundle)
    if(input.operation==='review')return report
    const saved=report.added?this.catalog.saveLibrary(library,lib.revision):lib
    return {report,library:saved}
  }
  libraryChange(p){
    const lib=this.catalog.library()
    check(lib.revision===p.libraryRevision,'个人库已更新，请刷新再保存')
    if(p.action==='component.save') {
      const prev=p.component?.id && lib.components.find(x=>x.id===p.component.id)
      check(!p.component?.id||prev,'原组件已移除，请另存为新组件')
      if(prev && p.component.version!==undefined)check(prev.version===p.component.version,'组件已被其他窗口修改，请另存为新组件')
      const result=definition(p.component,prev,this.now())
      if(prev)lib.components[lib.components.indexOf(prev)]=result
      else lib.components.push(result)
    } else if(p.action==='template.save') {
      const project=this.get(p.project)
      check(project.revision===p.revision,'请确认最新排版后再保存模板')
      lib.templates.push({id:uid(),title:text(p.title,48,true),layout:asTemplate(project.layout),updated:this.now()})
    } else if(p.action==='library.remove') {
      check(['component','template'].includes(p.kind),'请选择组件或模板')
      const name=p.kind+'s'
      lib[name]=lib[name].filter(x=>x.id!==p.id)
    } else if(p.action==='preferences') {
      check(['grid','list'].includes(p.view))
      lib.preferences={...lib.preferences,view:p.view}
    } else throw new Error('不支持的个人库操作')
    return this.catalog.saveLibrary(lib,p.libraryRevision)
  }
  // Only for the local owner's UI. The model is given a much smaller capability set.
  action(input){
    const {action,project,sessionId}=input
    switch(action){
      case 'view':return this.readView(input)
      case 'library.transfer':return this.transfer(input)
      case 'home':return this.overview()
      case 'project':return this.details(project)
      case 'workspace':return this.workspace()
      case 'binding':{const cur=this.current(sessionId);return cur?identity(cur):null}
      case 'bind':return this.bind(sessionId,project)
      case 'intent':return this.intent(sessionId)
      case 'create':return this.create({...input,origin:input.origin==='home'?'home':'manual'})
      case 'backup':return {path:this.catalog.backup()}
      case 'template.save':case 'component.save':case 'library.remove':case 'preferences':return this.libraryChange(input)
    }
    const p=this.get(project), now=this.now()
    check(input.revision===p.revision,'工程已更新，已保留你的输入。请先查看最新版本。')
    check(!p.archived || action==='archive','请先恢复归档工程')
    switch(action){
      case 'settings':{
        for(const [key,max] of [['title',120],['goal',16000],['group',60],['instructions',4000]]){
          if(input[key]!==undefined)p[key]=text(input[key],max,key==='title'||key==='goal')
        }
        if(input.limits!==undefined)p.limits=normalizeLimits(input.limits)
        if(input.allowed!==undefined){
          const all=new Set([...Object.keys(builtins),...this.catalog.library().components.map(x=>x.id),...p.layout.widgets.map(x=>x.type)])
          check(Array.isArray(input.allowed)&&input.allowed.every(x=>all.has(x)),'组件已发生变化')
          p.allowed=[...new Set(input.allowed)]
        }
        break
      }
      case 'pin':p.pinned=!p.pinned;break
      case 'archive':{
        check(!p.routine,'先移除关联的自动化任务，再归档工程。原有资料会保留。')
        p.archived=!p.archived
        if(p.archived)for(const run of p.runs)if(run.status==='running')Object.assign(run,{status:'cancelled',ended:now})
        break
      }
      case 'record':{
        const report=applyRecords(p,{items:[input.item],manual:true,now})
        check(!report.skipped,'这条原件已在工程中，或内容未发生变化')
        break
      }
      case 'read':for(const r of p.records)if(!input.record||r.id===input.record)r.unread=false;break
      case 'star':{
        const r=p.records.find(x=>x.id===input.record);check(r,'找不到资料');r.star=!r.star;break
      }
      case 'template.apply':{
        const lib=this.catalog.library()
        check(lib.revision===input.libraryRevision,'个人库已更新，请刷新再保存')
        const template=lib.templates.find(x=>x.id===input.template)
        check(template,'模板不存在，请重新选择')
        check(['append','replace'].includes(input.mode),'请选择应用方式')
        const next=applyTemplate(p,template,input.mode)
        reviseLayout(p,next,`${input.mode==='append'?'追加':'应用'}模板「${template.title}」`,'user',now)
        break
      }
      case 'widget.add':case 'layout':{
        let next=input.layout
        if(action==='widget.add'){
          next=structuredClone(p.layout)
          const i=next.widgets.findIndex(w=>w.id===input.before)
          next.widgets.splice(i===-1?next.widgets.length:i,0,{type:input.type})
        }
        const validated=arrange(p,next,this.catalog.library())
        reviseLayout(p,validated,input.reason||(action==='widget.add'?'添加组件':'调整面板'),'user',now)
        break
      }
      case 'undo':{
        check(p.history.length,'没有可以撤销的排版')
        const latest=new Map(p.layout.widgets.map(w=>[w.id,w]))
        const previous=p.history.shift().layout
        // Moving a widget back must not silently discard its newer handwritten text.
        if(input.layoutOnly!==false){
          for(const w of previous.widgets){
            if(w.type==='notes' && latest.has(w.id))w.content=latest.get(w.id).content
            latest.delete(w.id)
          }
          for(const w of latest.values())if(w.type==='notes'&&w.content)previous.widgets.push(w)
          check(previous.widgets.length<=32,'撤销会超出组件上限，请先保存笔记并移出其他组件')
        }
        p.layout=previous;break
      }
      case 'run.stop':{
        const run=p.runs.find(x=>x.id===input.runId && x.status==='running')
        check(run,'轮次已结束'); Object.assign(run,{status:'cancelled',ended:now});break
      }
      default:throw new Error('不支持的工程操作')
    }
    return this.save(p)
  }
}
