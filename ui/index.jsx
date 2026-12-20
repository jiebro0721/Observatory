import { clientInject, mount, hostMessages } from './host.jsx'
import { commandEnglish, mountCommandCandidates } from './command-candidates.js'
import { call } from './transport.js'
import { Home } from './home.jsx'
import { Project } from './project.jsx'
import { Icon } from './icons.jsx'
import { Alert, Dialog } from './dialogs.jsx'
import { studioEnglish } from './studio.jsx'
import { canvasEnglish } from './canvas.jsx'
import { formEnglish } from './forms.jsx'
import { translateError,workbenchEnglish } from './messages.js'
import { sourceEnglish } from './source-english.js'
import { sourceCatalogEnglish } from './source-catalog-english.js'
import { Example,exampleEnglish } from './example.jsx'
import { transferEnglish } from './transfer.jsx'
import { canMerge,changesBetween,draftKey,loadDrafts,storeDrafts,taskAttempt,taskBlock,taskSessions,ordinarySession,organizeDefault } from './view-state.js'
import { noteDirty } from './note-state.js'
import { selectReferences, referenceProblem } from './references.js'
import { rememberBoard, recallBoard } from './view-state.js'
import css from './workbench.css'
import { boardEnglish } from './free-board.jsx'
import { pathEnglish } from './path.jsx'
import { materialsEnglish } from './materials.jsx'
import { noteEnglish,noteCss } from './note.jsx'
import { designEnglish } from './design.jsx'
import boardCss from './free-board.css'
import designCss from './design.css'
import materialsCss from './materials.css'
import projectCss from './project.css'
import entriesCss from './entries.css'
import inspectorCss from './inspector.css'
import overviewCss from './overview.css'
import sourceCss from './sources.css'

export const inject=clientInject
const {useState,useRef,useEffect,useCallback}=React

const defaultHome={query:'',group:'',filter:'all'}
function storage(){try{return window.sessionStorage}catch{return null}}
const guardedFields=':is(.om-quick,.om-field-editor,.od-value,.op-node-form,.op-layout-form):is([data-modified=true],[aria-busy=true])'

function App({host,sessionId,side,request,t}){
  // DSH can republish the same tab navigation object on a focus change.
  // Only a new destination or navigation nonce should reset unsaved UI state.
  const navigation=JSON.stringify(request)
  const [route,setRoute]=useState(null),[page,setPage]=useState(null),[binding,setBinding]=useState(null)
  const [modal,setModal]=useState(null),[error,setError]=useState(''),[editing,setEditing]=useState(false)
  const [readError,setReadError]=useState('')
  const [busy,setBusy]=useState(false),[selected,onSelect]=useState(null),[filter,setFilter]=useState('')
  const [homeView,setHomeView]=useState(defaultHome),[facet,setFacet]=useState('all')
  const [sample,setSample]=useState(false),[notice,setNotice]=useState('')
  const [refs,setRefs]=useState([]),[view,setView]=useState({}),[placing,setPlacing]=useState([])
  const [recentSession,setRecentSession]=useState(null),attempts=useRef(new Map()),openOnLoad=useRef(null)
  const [draft,updateDraft]=useState(()=>{try{return storage()?.getItem(draftKey(sessionId))?.slice(0,16000)||''}catch{return ''}})
  const setDraft=value=>{
    updateDraft(value)
    try{if(value)storage()?.setItem(draftKey(sessionId),value);else storage()?.removeItem(draftKey(sessionId))}catch{setNotice(t('本窗口暂时无法保存草稿，请在离开前保存。'))}
  }
  const [conflict,setConflict]=useState(null)
  const noteDrafts=useRef(new Map()),[,rerender]=useState(0)
  const latestToken=useRef(),positions=useRef(new Map())
  const destination=useRef()
  const seq=useRef(0),scope=useRef(0),scroller=useRef(),pending=useRef(false)
  const project=page?.project,library=page?.library,preview=route?.mode==='preview'
  const reading=!!view.reading,readOnly=reading||sample||preview||!!project?.archived
  const cacheKey=draftKey(sessionId,project?.id)
  React.useLayoutEffect(()=>{
    if(project&&!reading)rememberBoard(storage(),cacheKey,view,refs)
  },[project,cacheKey,view,refs])
  if(project&&!noteDrafts.current.has(cacheKey))noteDrafts.current.set(cacheKey,loadDrafts(storage(),cacheKey))
  const drafts=project?noteDrafts.current.get(cacheKey):{}
  const dirty=Object.keys(drafts).some(id=>noteDirty(project.layout.widgets.find(x=>x.id===id),drafts[id]))
  const setDraftFor=(id,value)=>{
    const next={...noteDrafts.current.get(cacheKey)}
    if(value)next[id]=value
    else delete next[id]
    noteDrafts.current.set(cacheKey,next)
    if(!storeDrafts(storage(),cacheKey,next))setNotice(t('本窗口暂时无法保存草稿，请在离开前保存。'))
    rerender(i=>i+1)
  }
  const [holdNotice,setHoldNotice]=useState(false)
  useEffect(()=>{
    if(!notice||modal||holdNotice)return
    const timer=setTimeout(()=>setNotice(''),notice.action?10000:3100)
    return ()=>clearTimeout(timer)
  },[notice,modal,holdNotice])
  useEffect(()=>{setHoldNotice(false)},[notice])
  const dismiss=()=>{setError('');setReadError('')}
  const close=()=>{setModal(null);setConflict(null);dismiss()}
  const update=useCallback((nav)=>{
    ++scope.current;++seq.current;latestToken.current=null;openOnLoad.current=nav.dialog||null;setNotice('')
    setPage(null);close();setEditing(!!nav.editing);onSelect(nav.view?.selected||null);setFilter(nav.view?.filter||'')
    const restored={...(nav.project?recallBoard(storage(),draftKey(sessionId,nav.project),nav.project):{}),...nav.view}
    setView({...restored,reading:false,...(nav.editing?{tab:'board'}:{})});setRefs(restored.refs||[]);setPlacing([]);setRecentSession(null)
    if(nav.query!==undefined)setHomeView({...defaultHome,query:nav.query})
    setFacet(nav.view?.facet||'all');setSample(false);setRoute(nav)
    if(scroller.current)scroller.current.scrollTop=0
  },[sessionId])
  useEffect(()=>{
    let live=true
    async function follow(){
      try{
        const request=JSON.parse(navigation)
        const bound=side?await call({action:'binding',sessionId}):null
        if(!live)return
        const project=side&&request.mode!=='preview'?(request.mode==='list'?null:bound?.id):request.project
        destination.current({...request,project,...(request.mode==='menu'?{dialog:'menu'}:{})},bound)
      }catch(e){if(live){if(!route)update({mode:'list'});setReadError(e.message)}}
    }
    void follow()
    return ()=>{live=false}
  },[navigation,sessionId,side,update])
  const reload=useCallback(async(initial=false,force=false,keepTaskForm=false)=>{
    if(!route)return
    const token=++seq.current
    try{
      const data=await call({action:'view',project:route.project,sessionId,token:initial||force?null:latestToken.current})
      if(token!==seq.current)return
      setReadError('')
      if(data.unchanged)return
      // Polling or a slow response must not unmount an inline edit when a new
      // record changes the page order. Do not consume its sync token either.
      if(!initial&&!force&&scroller.current?.querySelector(guardedFields))return
      if(side){
        setBinding(data.binding)
        host.updateBinding(sessionId,data.binding)
        if(route.project&&route.mode!=='preview'&&data.binding?.id!==route.project){
          if(keepTaskForm){
            // The requested project and the session binding are independent.
            // Refresh the original editor's layers, never switch its target.
            if(data.project?.id===route.project)setPage(data)
            latestToken.current=null
            setReadError(t('对话关联已变更，请重新选择'));return
          }
          update({mode:'list'})
          setNotice(t('对话关联已变更，请重新选择'))
          return
        }
      }
      latestToken.current=data.token
      setPage(data)
      setRecentSession(id=>id&&data.sessions?.includes(id)?id:null)
      if(openOnLoad.current){setModal({mode:openOnLoad.current});openOnLoad.current=null}
    }catch(e){if(token===seq.current)setReadError((!route.project&&e.message==='工程 ID 无效')||e.message==='不支持的工程操作'
      ?'观测站正在更新。若此提示持续出现，请重启 DSH。':e.message)}
  },[route,sessionId,side,host,t,update])
  useEffect(()=>{void reload(true);return ()=>{++seq.current}},[reload])
  useEffect(()=>{
    if(page||!readError)return
    const timer=setTimeout(()=>void reload(true),1200)
    return ()=>clearTimeout(timer)
  },[page,readError,reload])
  const positionKey=sample?'sample':route?.project?`${route.project}:${view.tab==='materials'?'materials':'canvas'}`:'home'
  React.useLayoutEffect(()=>{
    const el=scroller.current
    if(!el||!page||reading)return
    el.scrollTop=positions.current.get(positionKey)||0
    const remember=()=>positions.current.set(positionKey,el.scrollTop)
    el.addEventListener('scroll',remember,{passive:true})
    return ()=>el.removeEventListener('scroll',remember)
  },[positionKey,!!page,reading])
  useEffect(()=>{
    if(!route||busy||modal&&!['history','records'].includes(modal.mode))return
    const sync=()=>{if(!document.hidden&&!scroller.current?.querySelector(guardedFields))void reload()}
    const id=setInterval(sync,project?.runs.some(r=>r.status==='running')?2500:route.project?6500:14000)
    window.addEventListener('focus',sync);document.addEventListener('visibilitychange',sync)
    return ()=>{clearInterval(id);window.removeEventListener('focus',sync);document.removeEventListener('visibilitychange',sync)}
  },[route,busy,modal,project?.runs,reload])
  const refresh=()=>{if(!mayLeaveField())return;dismiss();void reload(false,true,['menu','sources'].includes(modal?.mode))}
  // Quick edits live in their row. Keep the row mounted until the user saves
  // or cancels. Editors inside a dialog have their own discard confirmation.
  function mayLeaveField(except){
    const field=Array.from(scroller.current?.querySelectorAll(guardedFields)??[]).find(el=>el!==except)
    if(!field)return true
    field.scrollIntoView({block:'nearest',inline:'nearest'})
    field.querySelector('textarea,input,select')?.focus({preventScroll:true})
    setNotice(t('请先保存或取消当前编辑。'))
    return false
  }
  // Header clicks and native command receipts carry fresh nonces. Resolve
  // against the editor that is mounted *after* the binding request returns.
  destination.current=(nav,bound)=>{
    setBinding(bound)
    if(route&&page&&nav.project&&route.project===nav.project&&preview===(nav.mode==='preview')&&
        !nav.editing&&!nav.view&&(!nav.dialog||modal?.mode===nav.dialog)){
      if(!modal&&!busy)void reload()
      return
    }
    if(modal||pending.current){setReadError(t('请先保存或取消当前编辑。'));return}
    if(mayLeaveField())update(nav)
  }
  function visit(id,mode='panel',dialog,editing=false){
    if(!mayLeaveField())return
    if(side&&host.openPanel(sessionId,id||undefined,mode,editing))return
    update({project:id,mode,dialog,editing})
  }
  async function guard(fn){
    const generation=scope.current
    try{return await fn()}catch(e){if(generation===scope.current)setError(e.message);throw e}
  }
  async function once(fn){
    if(pending.current)return
    pending.current=true;setBusy(true);dismiss()
    try{return await guard(fn)}catch{}finally{pending.current=false;setBusy(false)}
  }
  async function choose(id,editing=false,menu=false,confirmed=false){
    if(!mayLeaveField())return
    if(binding?.id&&binding.id!==id&&!confirmed){
      const next=page?.projects?.find(x=>x.id===id)??(project?.id===id?project:null)
      if(id&&!next){setError(t('找不到工程，请重新选择'));return}
      open('rebind',{next,editing,menu,previous:binding})
      return
    }
    await once(async()=>{
      const current=await call({action:'bind',sessionId,project:id,expectedBinding:modal?.mode==='rebind'?modal.value.previous.id:binding?.id??null})
      setBinding(current);close();visit(id,menu?'menu':id?'panel':'list',menu?'menu':undefined,editing)
    })
  }
  const create=payload=>guard(async()=>{
    const p=await call({action:'create',...payload})
    if(!sample)setDraft('')
    close();setHomeView(defaultHome)
    if(side){await choose(p.id,true,!!modal?.fromMenu,true);return}
    update({project:p.id,mode:'panel',editing:true})
  })
  const launch=(goal,template,menu)=>once(async()=>{
    const p=await call({action:'create',goal,template,origin:menu?'home':'manual'})
    setDraft('');setHomeView(defaultHome)
    update({project:p.id,mode:'panel',editing:true,dialog:menu?'menu':undefined})
  })
  const ask=(items,sid=side?sessionId:null)=>once(async()=>{
    if(readOnly||!mayLeaveField())return
    if(side&&sid===sessionId&&!items?.length){open('menu');return}
    await host.introduce(project,sid,items)
    if(side)close()
  })
  const submitTask=({task,sid,body='',selection,onSession})=>once(async()=>{
    if(readOnly||!project)return
    const switching=task==='on'||task==='off'
    if(!sid&&task!=='on')throw new Error(t('请先在所选对话发送 /ob on，再单独提交任务。'))
    if(sid&&!ordinarySession(project,sid))throw new Error(t('这是专用定时对话，请在普通对话中提交任务。'))
    const block=taskBlock(task,body,project.allowAgentComponents,selection)
    if(block)throw new Error(t(block))
    if(task==='organize'&&selection?.length&&!body.trim())body=t(organizeDefault)
    host.taskService()
    const generation=scope.current
    const target=await host.prepareSession(project,sid)
    if(generation!==scope.current)return
    if(!sid){setRecentSession(target);onSession?.(target)}
    if(!switching){
      // A menu can outlive a disable or a rebind in another window. Check
      // again before assigning a request ID; the Host still owns admission.
      const state=await host.access(target)
      if(generation!==scope.current)return
      if(typeof state?.on!=='boolean')throw new Error(t('暂时无法核对对话状态'))
      if(state.project!==project.id)throw new Error(t('对话关联已变更，请重新选择'))
      if(state.opening)throw new Error(t('开启说明正在排队，请等待送达后再单独提交任务。'))
      if(!state.on)throw new Error(t('当前对话尚未开启观测站。请先发送 /ob on，本次未执行任务。'))
    }
    const pending=taskAttempt(attempts.current,project.id,task,target,body,selection)
    try{
      await host.runTask(target,project.id,task,pending.requestId,body,selection)
    }catch(error){
      if(error.rejected)pending.clear()
      // Reloading a detached sidebar would close the form and discard its
      // instructions. The menu rechecks access without leaving the project.
      throw error
    }
    pending.clear()
    if(generation!==scope.current)return
    setRecentSession(target)
    if(switching)return target
    close()
    setNotice(t(pending.retry?'已确认提交，请查看运行记录':'任务已排队'))
    await reload(false,true)
    if(generation===scope.current)return target
  })
  const toggle=ref=>setRefs(prev=>selectReferences(project,prev,[ref],{append:true,toggle:true}))
  const selectMany=(items,append=false)=>setRefs(prev=>selectReferences(project,prev,items,{append}))
  const bring=items=>{
    if(!mayLeaveField())return
    const problem=referenceProblem(project,items)
    if(problem){setError(problem);return}
    const choices=selectReferences(project,[],items)
    if(!choices.length||readOnly)return
    if(side&&ordinarySession(project,sessionId))ask(choices,sessionId)
    else open('chat',choices)
  }
  const place=ids=>{
    if(!mayLeaveField())return
    if(filter||facet!=='all'){
      setFilter('');setFacet('all');setNotice(t('已清除画板筛选，方便查看放入的资料。'))
    }
    setPlacing(ids);setView(v=>({...v,tab:'board'}));close()
  }
  const act=(payload,editor)=>guard(async()=>{
    dismiss()
    const checkEditor=editor&&payload.action==='materials.save'||['layout','undo','redo','instance.version','materials.batch','archive','template.apply','materials.field'].includes(payload.action)
    if(checkEditor&&!mayLeaveField(editor))throw new Error(t('请先保存或取消当前编辑。'))
    if(dirty&&['undo','redo','archive','template.apply'].includes(payload.action))throw new Error(t('先保存或取消笔记修改'))
    if(sample||preview||reading)throw new Error(t('只读预览'))
    const generation=scope.current
    const base=modal?.base??project,rev=payload.revision??base.revision
    const write=revision=>call({...payload,project:base.id,revision})
    let saved
    try{saved=await write(rev)}catch(e){
      if(!/更新|版本冲突/.test(e.message))throw e
      const latest=await call({action:'project',project:base.id})
      if(latest.project.revision===rev)throw e
      if(generation!==scope.current)throw e
      if(rev===base.revision&&canMerge(base,latest.project,payload))saved=await write(latest.project.revision)
      else{
        // A card or node may have disappeared in another window. Updating
        // the page would unmount its editor along with the unsaved text.
        if(!modal&&scroller.current?.querySelector(guardedFields)){
          throw new Error(t('其他窗口已修改工程。请复制需要保留的输入，取消编辑后重新读取。'))
        }
        setPage(prev=>prev?.project?.id===base.id?latest:prev)
        if(['record','settings'].includes(modal?.mode))setConflict({project:latest.project,fields:changesBetween(base,latest.project,payload)})
        throw e
      }
    }
    if(generation!==scope.current)return saved
    ++seq.current
    setPage(prev=>prev?.project?.id===saved.id&&saved.revision>=prev.project.revision?{...prev,project:saved}:prev)
    if(payload.action==='materials.batch'&&payload.operation==='delete')setRefs(prev=>prev.filter(r=>!payload.ids.includes(r.recordId)))
    if(side&&payload.action==='settings'&&!payload.sourcePolicy)host.updateBinding(sessionId,{id:saved.id,title:saved.title,code:saved.code})
    if(saved.archived){setEditing(false);if(side)visit(null,'list')}
    const feedback={record:'资料已保存','materials.save':'资料已保存',settings:'工程设置已保存','widget.add':'组件已添加',undo:'已撤销排版',redo:'已重做排版','template.apply':'模板已应用，可撤销',archive:saved.archived?'已归档':'已恢复工程'}[payload.action]
    if(payload.action==='materials.batch'&&payload.operation==='delete'){
      const ids=[...new Set(payload.ids)]
      setNotice({text:`${t('已移至回收站')} · ${ids.length}`,action:'restore',ids,project:saved.id})
    }else if(payload.action==='materials.save'&&!payload.item.id&&view.tab!=='materials'){
      setNotice({text:t('资料已保存'),action:'place',ids:[saved.records.at(-1).id],project:saved.id})
    }else if(payload.sourcePolicy){
      if(!modal?.fromSettings&&!modal?.fromMenu)setNotice(t('工程信源已保存'))
    }else if(feedback)setNotice(t(feedback))
    return saved
  })
  const save=payload=>guard(async()=>{
    dismiss()
    const lib=await call({...payload,libraryRevision:library.revision})
    ++seq.current
    setPage(prev=>prev&&prev.library.revision<lib.revision?{...prev,library:lib}:prev)
    if(payload.action==='sources.save')setNotice(t('全局信源已保存'))
    return lib
  })
  const saveSources=payload=>once(async()=>{
    try{return await (payload.action==='settings'?act(payload):save(payload))}
    catch(error){
      // Preserve this modal even if a sidebar was rebound. The draft can then
      // compare its original two layers with the current, jointly read view.
      if(/已更新|版本冲突|归档工程/.test(error.message))await reload(false,true,true)
      throw error
    }
  })
  const open=(mode,value,citation,savedProject)=>{
    if(reading||!mayLeaveField())return
    dismiss();setConflict(null)
    if(mode==='records'){close();setPlacing([]);setView(v=>({...v,tab:'materials'}));return}
    if(mode==='jump'){
      close();setView(v=>({...v,tab:'board',canvas:{...v.canvas,jump:value}}));return
    }
    // Discard any pending poll from before the sources dialog was opened.
    if(mode==='sources')++seq.current
    // A sources detour must also retain a task draft reached via Settings.
    const fromSettings=mode==='sources'&&modal?.mode==='settings'
    const fromMenu=modal?.mode==='menu'||!!(modal?.fromMenu&&(fromSettings||mode==='settings'&&modal.fromSettings))
    setModal({mode,value,citation,fromMenu,fromSettings,sourcesSaved:!!savedProject,base:['settings','record'].includes(mode)?savedProject??project:null})
    if(mode==='detail'&&!readOnly&&value.deletedAt==null&&value.unread)act({action:'read',record:value.id}).catch(()=>{})
  }
  const schedule=payload=>guard(async()=>{
    dismiss()
    const result=await call({...payload,project:project.id,action:'routine'})
    await reload();return result
  })
  const change=(item,action)=>once(async()=>{
    await call({action,project:item.id,revision:item.revision})
    if(action==='archive'){setHomeView(defaultHome);setNotice(t('已恢复工程'))}
    await reload()
  })
  const transfer=async(operation,bundle,include)=>{
    const data=await call({action:'library.transfer',operation,bundle,include,libraryRevision:library.revision}).catch(async e=>{
      if(/个人库已更新|版本冲突/.test(e.message))await reload(false,true)
      throw e
    })
    if(operation!=='import')return data
    ++seq.current
    setPage(prev=>prev&&prev.library.revision<data.library.revision?{...prev,library:data.library}:prev)
    return data.report
  }
  const applyPreset=async(template,mode)=>{
    const saved=await act({action:'template.apply',template,mode,libraryRevision:library.revision})
    const existing=new Set(project.layout.widgets.map(w=>w.id))
    const widgetIds=saved.layout.widgets.filter(w=>!w.hidden&&!existing.has(w.id)).map(w=>w.id)
    if(widgetIds.length)setView(v=>({...v,tab:'board',canvas:{...v.canvas,jump:{widgetIds}}}))
    close()
  }
  const example=()=>{setSample(true);onSelect(null)}
  const backup=()=>guard(()=>call({action:'backup'}))
  const alert=error||readError
  const sessionChoices=taskSessions(page?.sessions,project?.runs,recentSession)
  const [noticeBusy,setNoticeBusy]=useState(false)
  async function noticeAction(){
    if(noticeBusy||readOnly||notice.project!==project?.id||!mayLeaveField())return
    const {action,ids}=notice
    if(action==='place'){
      if(!ids.every(id=>project.records.some(r=>r.id===id)))return setNotice(t('资料已变更，请重新选择'))
      setNotice('');place(ids);return
    }
    setNoticeBusy(true)
    try{
      await act({action:'materials.batch',operation:'restore',ids})
      setNotice(old=>old===notice?t('已恢复资料'):old)
    }catch{}finally{setNoticeBusy(false)}
  }
  const common={t,side,binding,host,project,preview,readOnly,library,open,close,choose,act,ask,visit,save,busy,selected,onSelect,filter,setFilter,dirty,drafts,setDraftFor,facet,setFacet,
    refs,toggle,selectMany,bring,place,placing,setPlacing,view,setView,mayLeaveField,sessionId,submitTask,recentSession,projects:page?.projects,sessions:sessionChoices}
  return <div className={'obv'+(side?' ob-side':'')}><style>{css+projectCss+entriesCss+boardCss+materialsCss+noteCss+designCss+inspectorCss+overviewCss+sourceCss}</style>
    {!reading&&!modal&&<Alert {...{error:alert,dismiss,refresh,t}}/>}
    <div className="ob-scroll" ref={scroller}>
      {!page?alert?<div className="ob-zero"><button className="ob-btn" onClick={()=>visit(null,'list')}>{t('我的工程')}</button></div>:<progress aria-label={t('读取中')}/>:
        sample?<Example {...{t,open,selected,onSelect}} back={()=>{setSample(false);onSelect(null)}}/>:
        project?<Project key={project.id} {...common} {...{editing,setEditing}}/>:
        <Home {...common} projects={page.projects} {...{homeView,setHomeView,example,launch,change,draft,setDraft}}/>}
    </div>
    {!reading&&!modal&&notice&&(notice.action?<div className="ob-notice ob-notice-action ob-flex" onMouseEnter={()=>setHoldNotice(true)} onMouseLeave={()=>setHoldNotice(false)} onFocus={()=>setHoldNotice(true)} onBlur={()=>setHoldNotice(false)}>
      <span role="status">{notice.text}</span><button className="ob-btn" disabled={noticeBusy||readOnly} onClick={noticeAction}>{t(notice.action==='place'?'放入画板':'撤销删除')}</button>
      <button className="ob-btn" aria-label={t('关闭提示')} onClick={()=>setNotice('')}><Icon name="close" size={14}/></button></div>:<div className="ob-notice" role="status">{notice}</div>)}
    {modal&&page&&<Dialog key={modal.mode} {...common} {...{modal,error:alert,dismiss,refresh,create,backup,transfer,applyPreset,schedule,conflict,saveSources}} root={page.root} path={page.path}
      acceptLatest={()=>{setModal({...modal,base:conflict.project});dismiss();setConflict(null)}}/>}
  </div>
}

export function apply(ctx){
  const en={...hostMessages,...commandEnglish,...studioEnglish,...canvasEnglish,...formEnglish,...workbenchEnglish,...exampleEnglish,...transferEnglish,
    ...boardEnglish,...pathEnglish,...materialsEnglish,...designEnglish,...noteEnglish,...sourceEnglish,...sourceCatalogEnglish}
  const zh=Object.fromEntries(Object.keys(en).map(key=>[key,key]))
  for(const [lang,dict] of Object.entries({zh,en}))ctx.effect(()=>ctx.locale.register('observatory',lang,dict))
  const translate=ctx.locale.bind('observatory')
  const t=(key,options)=>Object.hasOwn(en,key)?translate(key):options?.error?translateError(key,translate):key
  mountCommandCandidates(ctx,t)
  mount(ctx,{App:props=><App {...props} t={t}/>,Icon,call,t})
}
