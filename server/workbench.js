import { join } from 'node:path'
import { lstatSync, mkdirSync } from 'node:fs'
import { Catalog } from './catalog.js'
import { RunLifecycle } from './run-lifecycle.js'
import { projectedPosition, sharedLayout, starterLayout } from './board-layout.js'
import { applyRecords, normalizeLimits } from './records.js'
import { effectiveSourcePolicy, normalizeSourcePolicy, normalizeSources, sealSources, sourcesChanged } from './sources.js'
import { budgetView, extendSearchBudget, newBudget, normalizeBudget, spendBudget } from './budget.js'
import { uid, builtins, text, check, firstLayout, asTemplate, arrange, reviseLayout, definition, applyTemplate, restoreLayout, designTemplate } from './layout.js'
import { applyMaterials } from './materials.js'
import { currentLibrary, exportLibrary, importLibrary } from './library-transfer.js'
import { issueCitations, revokeCitations, revokeDeleted, validateCitations } from './citations.js'

const codeOf = id=>id.slice(0,6).toUpperCase()
const identity = ({id,title,code})=>({id,title,code})
function preview(p) {
  const layout=sharedLayout(p.layout)
  const newest=p.records.reduce((latest,next)=>!latest||next.updated>latest.updated?next:latest,null)
  const running=p.runs.find(r=>r.status==='running')
  return {...identity(p),revision:p.revision,updated:p.updated,created:p.created,pinned:p.pinned,archived:p.archived,
    group:p.group,goal:p.goal.slice(0,220),origin:p.origin,count:p.records.length,unread:p.records.filter(x=>x.unread).length,
    ...(p.runs[0]?.interrupted && {interrupted:true}),
    ...(p.runs[0]?.systemSummary && {systemSummary:true}),
    latest:newest?.title,channel:newest?.channel,summary:p.runs[0]?.summary?.slice(0,200),status:running?.status??p.runs[0]?.status,task:(running??p.runs[0])?.task,
    columns:layout.columns,widgetTitles:layout.widgets.slice(0,3).map(w=>w.title),
    widgets:layout.widgets.slice(0,6).map(x=>x.component?.kind||x.type),scheduled:p.routine?.active,scheduledAt:p.routine?.scheduledAt}
}
const validateSession = s=>check(typeof s==='string' && s.trim() && s.length<=256,'请从 DSH 对话操作')

function projectData({legacyLayout,...p}){
  p.layout=sharedLayout(p.layout)
  for(const key of ['history','redo'])if(p[key]){
    p[key]=p[key].map(entry=>({...entry,layout:sharedLayout(entry.layout)}))
  }
  return p
}
function projectView(p){
  if(p.budget===undefined)p.budget=normalizeBudget()
  return projectData(p)
}

function addRun(p,sid,now,prompt,limits){
  const run={id:uid(),sessionId:sid,started:now,status:'running',counts:{},added:0,updated:0,
    prompt:text(prompt||p.goal,18000,true),limits:normalizeLimits(limits??p.limits)}
  p.runs.unshift(run)
  p.runs=p.runs.filter((r,i)=>i<100||r.status==='running')
  return run
}

export class Workbench {
  #runs
  constructor(root, now=Date.now) {
    this.catalog=new Catalog(root)
    this.now=now
    this.notices=new Map()
    try {this.#runs=new RunLifecycle(this.catalog)}
    catch(error){this.catalog.close();throw error}
  }
  close(){
    this.notices.clear()
    try {this.#runs.close()} finally {this.catalog.close()}
  }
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
    return projectView(p)
  }
  resolve(selector){
    const q=text(selector,240,true).toLowerCase()
    const all=this.catalog.list().filter(x=>!x.archived)
    const matches=all.filter(x=>x.id===q||x.code.toLowerCase()===q||x.title.toLowerCase()===q)
    check(matches.length===1, matches.length?'有多个同名工程，请用短编号选择':'找不到这个工程，请在列表中选择')
    return projectView(matches[0])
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
    if((prev?.id??null)!==id){revokeCitations(this,sid);this.onBindingChange?.(sid)}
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
    if(old!==sid || p.routine?.id!==routine?.id)for(const key of new Set([old,sid]))if(key){
      revokeCitations(this,key);this.onBindingChange?.(key)
    }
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
  save(p,run,libraryRevision){
    const updated=this.now()
    if(run?.status==='running')run.lastActivityAt=updated
    for(const entry of p.runs)if(entry.status!=='running')sealSources(entry)
    const saved=this.catalog.save({...projectData(p),updated},p.revision,libraryRevision)
    this.#runs.committed(saved)
    return saved
  }
  library(){return currentLibrary(this.catalog.library())}
  create({goal='',title='',template,origin='manual',limits,budget}={}){
    goal=text(goal,16000)
    title=text(title,120)||Array.from(goal.split(/\r?\n/)[0]).slice(0,42).join('')
    check(title,'请填写工程名称或目标')
    const library=this.library(), now=this.now()
    let id=uid()
    const codes=new Set(this.catalog.codes())
    while(codes.has(codeOf(id)))id=uid()
    return this.catalog.create({schema:1,id,code:codeOf(id),title,goal:goal||title,created:now,updated:now,
      revision:1,origin,group:'',instructions:'',archived:false,pinned:false,limits:normalizeLimits(limits),budget:normalizeBudget(budget),
      layout:firstLayout(template,library),allowed:Object.keys(builtins),allowAgentComponents:false,records:[],history:[],runs:[],routine:null})
  }
  start(id,sid,prompt,limits,meta={}){
    const p=this.get(id)
    check(!p.archived && this.catalog.bound(sid)===id,'请先在当前对话选择这个工程')
    const run=addRun(p,sid,this.now(),prompt,limits)
    if(p.routine?.sessionId===sid)run.routine=p.routine.id
    if(meta.task)run.task=text(meta.task,32,true)
    if(meta.selection){
      const versions=new Map(p.records.map(r=>[r.id,r.version??1]))
      check(run.task==='organize' && meta.selection.every(({id,version})=>versions.get(id)===version),
        '所选资料已变化，请重新选择资料')
      run.selection=meta.selection
    }
    if(meta.requestId)run.requestId=text(meta.requestId,128,true)
    if(meta.deliveryId&&run.routine)run.deliveryId=text(meta.deliveryId,256,true)
    let library
    if(meta.search!==false&&['new','search','update'].includes(run.task)){
      library=this.catalog.library()
      const policy=effectiveSourcePolicy(library,p)
      if(policy)run.sourcePolicy=policy
      run.budget=newBudget(p.budget,meta.active?run.started:null)
    }
    return this.#runs.start(run,()=>this.save(p,undefined,library?.revision))
  }
  budgetRun(id,sid,runId){
    const p=this.current(sid)
    check(p&&p.id===id&&!p.archived,'对话关联已变化，不能使用搜索预算')
    const run=p.runs.find(r=>r.id===runId&&r.sessionId===sid)
    const routine=p.routine?.sessionId===sid?p.routine.id:undefined
    check(run?.status==='running'&&run.routine===routine&&run.budget,'本轮没有可用的搜索预算')
    return {p,run}
  }
  checkQueuedSources(p,run){
    const library=this.catalog.library()
    effectiveSourcePolicy(library,p,run)
    return library.revision
  }
  activateBudget(id,sid,runId){
    const {p,run}=this.budgetRun(id,sid,runId), now=this.now()
    if(run.budget.activeAt==null){
      // Recheck at commit, guarding both revisions. Later edits belong to the next run.
      const revision=this.checkQueuedSources(p,run)
      run.budget.activeAt=now
      this.save(p,undefined,revision)
    }
    return budgetView(run,now)
  }
  chargeBudget(id,sid,runId,name,args){
    const {p,run}=this.budgetRun(id,sid,runId)
    const key=name==='web_search'?'queries':'fetches', before=run.budget.used[key]
    const view=spendBudget(run,name,args,this.now())
    // The catalog compares revisions under its writer lock. A concurrent edit
    // must reject this dispatch rather than accepting a stale reservation.
    this.save(p,run)
    return {...view,reservation:{project:id,runId,key,amount:view.used[key]-before}}
  }
  refundBudget({project,runId,key,amount}){
    const p=this.get(project),run=p.runs.find(r=>r.id===runId),used=run?.budget?.used
    check(used&&Number.isSafeInteger(amount)&&amount>0&&used[key]>=amount,'找不到本次搜索预留额度')
    used[key]-=amount
    this.save(p,run)
  }
  extendBudget(id,sid,increment,activeRunId){
    if(activeRunId!=null){
      const {p,run}=this.budgetRun(id,sid,activeRunId)
      check(!run.routine&&run.budget.activeAt!=null,'只能为普通对话中已启动的搜索追加预算')
      run.budget=extendSearchBudget(run,increment,this.now())
      this.save(p)
      return run
    }
    const p=this.current(sid)
    check(p&&p.id===id&&!p.archived&&p.routine?.sessionId!==sid,'请在原工程的普通对话中追加搜索预算')
    const runs=p.runs.filter(r=>r.sessionId===sid)
    check(!runs.some(r=>r.status==='running'),'本对话仍有任务未结束，不能另开续搜轮次')
    const prior=runs.find(r=>r.budget)
    check(prior?.status==='completed'&&!prior.routine&&prior.ended!=null&&prior.budget.activeAt!=null,'本对话没有已完成且可继续的搜索')
    const library=this.catalog.library(),policy=effectiveSourcePolicy(library,p,prior)
    const now=this.now(),run=addRun(p,sid,now,prior.prompt,prior.limits)
    if(policy)run.sourcePolicy=policy
    // Continue collecting only; a finished new/update must not regrant its
    // initialization, design or layout privileges.
    Object.assign(run,{task:'search',continuedFrom:prior.id,counts:{...prior.counts},budget:extendSearchBudget(prior,increment,now)})
    return this.#runs.start(run,()=>this.save(p,undefined,library.revision))
  }
  fail(project,runId,message){
    const p=this.get(project), r=p.runs.find(x=>x.id===runId)
    if(r?.status==='running') {
      Object.assign(r,{status:'failed',ended:this.now(),summary:String(message).slice(0,500)})
      if(message===sourcesChanged)r.systemSummary=true
      this.save(p)
    }
  }
  overview(){
    const projects=this.catalog.previews(preview).sort((a,b)=>+b.pinned-+a.pinned || b.updated-a.updated)
    return {projects,library:this.library(),root:this.catalog.root}
  }
  details(id){
    const project=this.get(id)
    const sessions=this.catalog.sessions(id).filter(x=>x!==project.routine?.sessionId)
    return {project,sessions,library:this.library(),path:join(this.catalog.root,'projects',id)}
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
    const saved=report.added?this.catalog.saveLibrary(library,lib.revision):library
    return {report,library:saved}
  }
  // Only the scoped tool calls this entry. A proposal cannot supply an existing
  // component ID, a target project binding, other instances or extra permissions.
  design(id,revision,component,runId){
    const p=this.get(id),lib=this.library(),now=this.now()
    check(!p.archived&&p.allowAgentComponents===true,'工程未允许 Agent 创建新组件')
    check(p.revision===revision,'工程已更新，请重新读取后再保存')
    check(component&&typeof component==='object'&&!component.id,'请为新组件提供独立设计')
    const result=definition({kind:'cards',fields:['title','text','url'],density:'comfortable',accent:false,limit:8,...component},null,now)
    lib.components.push(result)
    const positions=p.layout.widgets.map((w,i)=>projectedPosition(p.layout,w,i))
    const bottom=Math.max(0,...positions.map(f=>f.y+f.height))
    const addition={type:result.id,x:24,y:Math.min(1_000_000,bottom+24),z:Math.min(1_000_000,Math.max(0,...positions.map(f=>f.z))+1)}
    if(result.design)Object.assign(addition,{width:Math.max(300,result.design.width+32),height:Math.max(180,result.design.height+112)})
    const next=arrange(p,{...p.layout,widgets:[...p.layout.widgets.map(({id})=>({id})),addition]},lib)
    reviseLayout(p,next,`创建组件「${result.title}」`,'agent',now)
    p.updated=now
    const run=runId&&p.runs.find(r=>r.id===runId)
    if(run?.status==='running')run.lastActivityAt=now
    return this.catalog.saveDesign(p,lib).layout.widgets.at(-1)
  }
  libraryChange(p){
    const lib=this.library()
    check(lib.revision===p.libraryRevision,'个人库已更新，请刷新再保存')
    if(p.action==='component.save') {
      const prev=p.component?.id && lib.components.find(x=>x.id===p.component.id)
      check(!p.component?.id||prev,'原组件已移除，请另存为新组件')
      if(prev && p.component.version!==undefined)check(prev.version===p.component.version,'组件已被其他窗口修改，请另存为新组件')
      const result=definition(p.component,prev,this.now())
      if(prev){
        const versions=lib.versions??=[]
        lib.versions=[prev,...versions.filter(c=>c.id===prev.id).slice(0,29),...versions.filter(c=>c.id!==prev.id)]
        lib.components[lib.components.indexOf(prev)]=result
      }
      else lib.components.push(result)
    } else if(p.action==='template.design') {
      const layout=designTemplate(p.layout,lib,p.sourceId)
      lib.templates.push({id:uid(),title:text(p.title,48,true),layout,updated:this.now()})
    } else if(p.action==='template.save') {
      const project=this.get(p.project)
      check(project.revision===p.revision,'请确认最新排版后再保存模板')
      lib.templates.push({id:uid(),title:text(p.title,48,true),layout:asTemplate(project.layout),updated:this.now()})
    } else if(p.action==='library.remove') {
      check(['component','template'].includes(p.kind),'请选择组件或模板')
      const name=p.kind+'s'
      lib[name]=lib[name].filter(x=>x.id!==p.id)
      if(p.kind==='component'&&lib.versions)lib.versions=lib.versions.filter(x=>x.id!==p.id)
    } else if(p.action==='sources.save') {
      lib.sources=normalizeSources(p.sources)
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
      case 'attachment':return this.catalog.attachment(project,input.blob)
      case 'workspace':return this.workspace()
      case 'binding':{const cur=this.current(sessionId);return cur?identity(cur):null}
      case 'bind':{
        if (Object.hasOwn(input,'expectedBinding')) check((this.current(sessionId)?.id??null)===input.expectedBinding,'对话关联已变更，请重新选择')
        return this.bind(sessionId,project)
      }
      case 'intent':return this.intent(sessionId)
      case 'citations':return issueCitations(this,input)
      case 'citations.check':validateCitations(this.get(project),input.refs);return true
      case 'create':return this.create({...input,origin:input.origin==='home'?'home':'manual'})
      case 'backup':return {path:this.catalog.backup()}
      case 'template.design':case 'template.save':case 'component.save':case 'library.remove':case 'preferences':case 'sources.save':return this.libraryChange(input)
    }
    const p=this.get(project), now=this.now()
    check(input.revision===p.revision,'工程已更新，已保留你的输入。请先查看最新版本。')
    check(!p.archived || action==='archive','请先恢复归档工程')
    if(typeof action==='string'&&action.startsWith('materials.')){
      applyMaterials(p,input,now)
      const saved=this.save(p)
      if(action==='materials.batch'&&input.operation==='delete')revokeDeleted(this,p.id,input.ids)
      return saved
    }
    switch(action){
      case 'settings':{
        for(const [key,max] of [['title',120],['goal',16000],['group',60],['instructions',4000]]){
          if(input[key]!==undefined)p[key]=text(input[key],max,key==='title'||key==='goal')
        }
        if(input.limits!==undefined)p.limits=normalizeLimits(input.limits)
        if(input.budget!==undefined)p.budget=normalizeBudget(input.budget)
        if(input.sourcePolicy!==undefined){
          const library=this.catalog.library()
          check(input.libraryRevision===library.revision,'个人库已更新，请刷新再保存')
          p.sourcePolicy=normalizeSourcePolicy(input.sourcePolicy,library)
        }
        if(input.allowAgentComponents!==undefined){check(typeof input.allowAgentComponents==='boolean');p.allowAgentComponents=input.allowAgentComponents}
        if(input.allowed!==undefined){
          const all=new Set([...Object.keys(builtins),...this.catalog.library().components.map(x=>x.id),...p.layout.widgets.map(x=>x.type)])
          check(Array.isArray(input.allowed)&&input.allowed.every(x=>all.has(x)),'组件已发生变化')
          p.allowed=[...new Set(input.allowed)]
        }
        return this.save(p,undefined,input.sourcePolicy!==undefined?input.libraryRevision:undefined)
      }
      case 'pin':p.pinned=!p.pinned;break
      case 'archive':{
        check(!p.routine,'先移除关联的自动化任务，再归档工程。原有资料会保留。')
        p.archived=!p.archived
        if(p.archived){
          for(const run of p.runs)if(run.status==='running')Object.assign(run,{status:'cancelled',ended:now})
          const sessions=this.catalog.sessions(p.id),saved=this.save(p)
          for(const sid of sessions){revokeCitations(this,sid);this.onBindingChange?.(sid)}
          return saved
        }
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
        let template
        if(input.template==='default')template={id:'default',title:'默认面板',layout:starterLayout()}
        else {
          const lib=this.library()
          check(lib.revision===input.libraryRevision,'个人库已更新，请刷新再保存')
          template=lib.templates.find(x=>x.id===input.template)
        }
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
      case 'instance.version':{
        const next=structuredClone(p.layout),w=next.widgets.find(w=>w.id===input.widget)
        check(w?.component&&!w.locked,'请选择未锁定的个人组件')
        const lib=this.catalog.library()
        const version=[...lib.components,...lib.versions??[]].find(d=>d.id===w.type&&d.version===input.version)
        check(version,'未找到组件版本')
        if(w.title===w.component.title)w.title=version.title
        w.component=structuredClone(version)
        reviseLayout(p,next,`切换组件版本 v${version.version}`,'user',now)
        break
      }
      case 'undo':case 'redo':restoreLayout(p,action==='redo',input.layoutOnly,now);break
      case 'run.stop':{
        const run=p.runs.find(x=>x.id===input.runId && x.status==='running')
        check(run,'轮次已结束'); Object.assign(run,{status:'cancelled',ended:now});break
      }
      default:throw new Error('不支持的工程操作')
    }
    return this.save(p)
  }
}
