import { clientInject, mount, hostMessages } from './host.jsx'
import { Home } from './home.jsx'
import { Project } from './project.jsx'
import { Icon } from './icons.jsx'
import { Alert, Dialog } from './dialogs.jsx'
import { Legacy, legacyEnglish, wakeLegacy } from './legacy.jsx'
import { studioEnglish } from './studio.jsx'
import { canvasEnglish } from './canvas.jsx'
import { formEnglish } from './forms.jsx'
import { workbenchEnglish } from './messages.js'
import { Example,exampleEnglish } from './example.jsx'
import { transferEnglish } from './transfer.jsx'
import { canMerge,changesBetween,draftKey,loadDrafts,storeDrafts } from './view-state.js'
import css from './workbench.css'

export const inject=clientInject
const {useState,useRef,useEffect,useCallback}=React

async function call(payload){
  let result
  try{
    const response=await fetch('/observatory/project',{method:'POST',credentials:'same-origin',cache:'no-store',
      headers:{'content-type':'application/json','x-observatory':'workbench'},body:JSON.stringify(payload)})
    result=await response.json()
  }catch{throw new Error('暂时无法连接观测站，请检查 DSH 后重试')}
  if(result.error)throw new Error(result.error)
  return result.value
}

const defaultHome={query:'',group:'',filter:'all'}
function storage(){try{return window.sessionStorage}catch{return null}}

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
  const [draft,updateDraft]=useState(()=>{try{return storage()?.getItem(draftKey(sessionId))?.slice(0,16000)||''}catch{return ''}})
  const setDraft=value=>{
    updateDraft(value)
    try{if(value)storage()?.setItem(draftKey(sessionId),value);else storage()?.removeItem(draftKey(sessionId))}catch{setNotice(t('本窗口暂时无法保存草稿，请在离开前保存。'))}
  }
  const [legacy,setLegacy]=useState(false), [conflict,setConflict]=useState(null)
  const noteDrafts=useRef(new Map()),[,rerender]=useState(0)
  const latestToken=useRef(),positions=useRef(new Map())
  const seq=useRef(0),scope=useRef(0),scroller=useRef(),pending=useRef(false)
  const project=page?.project,library=page?.library,preview=route?.mode==='preview', readOnly=sample||preview||!!project?.archived
  const cacheKey=draftKey(sessionId,project?.id)
  if(project&&!noteDrafts.current.has(cacheKey))noteDrafts.current.set(cacheKey,loadDrafts(storage(),cacheKey))
  const drafts=project?noteDrafts.current.get(cacheKey):{}
  const dirty=Object.keys(drafts).some(id=>drafts[id].value!==(project.layout.widgets.find(x=>x.id===id)?.content??''))
  const setDraftFor=(id,value)=>{
    const next={...noteDrafts.current.get(cacheKey)}
    if(value)next[id]=value
    else delete next[id]
    noteDrafts.current.set(cacheKey,next)
    if(!storeDrafts(storage(),cacheKey,next))setNotice(t('本窗口暂时无法保存草稿，请在离开前保存。'))
    rerender(i=>i+1)
  }
  useEffect(()=>{
    if(!notice)return
    const timer=setTimeout(()=>setNotice(''),3100)
    return ()=>clearTimeout(timer)
  },[notice])
  const dismiss=()=>{setError('');setReadError('')}
  const close=()=>{setModal(null);setConflict(null);dismiss()}
  const update=useCallback((nav)=>{
    ++scope.current;++seq.current;latestToken.current=null
    setPage(null);close();setEditing(!!nav.editing);onSelect(nav.view?.selected||null);setFilter(nav.view?.filter||'')
    if(nav.query!==undefined)setHomeView({...defaultHome,query:nav.query})
    setFacet(nav.view?.facet||'all');setLegacy(false);setSample(false);setRoute(nav)
    if(scroller.current)scroller.current.scrollTop=0
  },[])
  useEffect(()=>{
    let live=true
    async function follow(){
      try{
        const request=JSON.parse(navigation)
        const bound=side?await call({action:'binding',sessionId}):null
        if(!live)return
        setBinding(bound)
        const project=side&&request.mode!=='preview'?(request.mode==='list'?null:bound?.id):request.project
        update({...request,project})
      }catch(e){if(live){update({mode:'list'});setReadError(e.message)}}
    }
    void follow()
    return ()=>{live=false}
  },[navigation,sessionId,side,update])
  const reload=useCallback(async(initial=false,force=false)=>{
    if(!route)return
    const token=++seq.current
    try{
      const data=await call({action:'view',project:route.project,sessionId,token:initial||force?null:latestToken.current})
      if(token!==seq.current)return
      setReadError('')
      if(data.unchanged)return
      latestToken.current=data.token
      if(side){
        setBinding(data.binding)
        host.updateBinding(sessionId,data.binding)
        if(route.project&&route.mode!=='preview'&&data.binding?.id!==route.project){
          update({mode:'list'})
          setNotice(t('对话关联已变更，请重新选择'))
          return
        }
      }
      setPage(data)
      if(initial&&route.dialog)setModal({mode:route.dialog})
    }catch(e){if(token===seq.current)setReadError((!route.project&&e.message==='工程 ID 无效')||e.message==='不支持的工程操作'
      ?'观测站正在更新。若此提示持续出现，请重启 DSH。':e.message)}
  },[route,sessionId,side,host,t,update])
  useEffect(()=>{void reload(true);return ()=>{++seq.current}},[reload])
  useEffect(()=>{
    if(page||!readError)return
    const timer=setTimeout(()=>void reload(true),1200)
    return ()=>clearTimeout(timer)
  },[page,readError,reload])
  const positionKey=sample?'sample':route?.project||'home'
  React.useLayoutEffect(()=>{
    const el=scroller.current
    if(!el||!page||legacy)return
    el.scrollTop=positions.current.get(positionKey)||0
    const remember=()=>positions.current.set(positionKey,el.scrollTop)
    el.addEventListener('scroll',remember,{passive:true})
    return ()=>el.removeEventListener('scroll',remember)
  },[positionKey,!!page,legacy])
  useEffect(()=>{
    if(!route||legacy||busy||modal&&!['history','records'].includes(modal.mode))return
    const sync=()=>{if(!document.hidden)void reload()}
    const id=setInterval(sync,project?.runs.some(r=>r.status==='running')?2500:route.project?6500:14000)
    window.addEventListener('focus',sync);document.addEventListener('visibilitychange',sync)
    return ()=>{clearInterval(id);window.removeEventListener('focus',sync);document.removeEventListener('visibilitychange',sync)}
  },[route,legacy,busy,modal,project?.runs,reload])
  const refresh=()=>{dismiss();void reload(false,true)}
  function visit(id,mode='panel',dialog,editing=false){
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
    try{await guard(fn)}catch{}finally{pending.current=false;setBusy(false)}
  }
  async function choose(id,editing=false){
    await once(async()=>{
      const current=await call({action:'bind',sessionId,project:id})
      setBinding(current);close();visit(id,id?'panel':'list',undefined,editing)
    })
  }
  const create=payload=>guard(async()=>{
    const p=await call({action:'create',...payload})
    if(!sample)setDraft('')
    close();setHomeView(defaultHome)
    if(side){await choose(p.id,true);return}
    update({project:p.id,mode:'panel',editing:true})
  })
  const launch=goal=>once(async()=>{
    if(side){await host.ask(sessionId,'/observatory start ');return}
    const p=await call({action:'create',goal,origin:'home'})
    setDraft('')
    try{await host.newSession(p,goal)}catch(e){update({project:p.id,mode:'panel'});setError(t('已保存工程。')+t(e.message))}
  })
  const ask=(item,sid=side?sessionId:null)=>once(async()=>{
    const prompt=item?`${t('请结合这条观测站资料继续整理')}「${item.title}」\n${item.url||''}\n${t('资料编号')} ${item.id}`:project.goal
    if(!sid)await host.newSession(project,prompt)
    else{
      const bound=await call({action:'binding',sessionId:sid})
      if(bound?.id!==project.id)throw new Error(t('对话关联已变更，请重新选择'))
      if(item||sid===sessionId)await host.ask(sid,prompt)
      else host.openSession(sid,project.id)
    }
    close()
  })
  const act=payload=>guard(async()=>{
    dismiss()
    if(dirty&&['undo','archive','template.apply'].includes(payload.action))throw new Error(t('先保存或取消笔记修改'))
    if(sample||preview)throw new Error(t('只读预览'))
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
        setPage(prev=>prev?.project?.id===base.id?latest:prev)
        if(['record','settings'].includes(modal?.mode))setConflict({project:latest.project,fields:changesBetween(base,latest.project,payload)})
        throw e
      }
    }
    if(generation!==scope.current)return saved
    ++seq.current
    setPage(prev=>prev?.project?.id===saved.id&&saved.revision>=prev.project.revision?{...prev,project:saved}:prev)
    if(side&&payload.action==='settings')host.updateBinding(sessionId,{id:saved.id,title:saved.title,code:saved.code})
    if(saved.archived){setEditing(false);if(side)visit(null,'list')}
    const feedback={record:'资料已保存',settings:'工程设置已保存','widget.add':'组件已添加',undo:'已撤销排版','template.apply':'模板已应用，可撤销',archive:saved.archived?'已归档':'已恢复工程'}[payload.action]
    if(feedback)setNotice(t(feedback))
    return saved
  })
  const save=payload=>guard(async()=>{
    dismiss()
    const lib=await call({...payload,libraryRevision:library.revision})
    ++seq.current
    setPage(prev=>prev&&prev.library.revision<lib.revision?{...prev,library:lib}:prev)
    return lib
  })
  const open=(mode,value)=>{
    dismiss();setConflict(null)
    setModal({mode,value,base:['settings','record'].includes(mode)?project:null})
    if(mode==='detail'&&!readOnly&&value.unread)act({action:'read',record:value.id}).catch(()=>{})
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
    await act({action:'template.apply',template,mode,libraryRevision:library.revision})
    close()
  }
  const example=()=>{setSample(true);onSelect(null)}
  const backup=()=>guard(()=>call({action:'backup'}))
  const alert=error||readError
  const common={t,side,binding,host,project,preview,readOnly,library,open,close,choose,act,ask,visit,save,busy,selected,onSelect,filter,setFilter,dirty,drafts,setDraftFor,facet,setFacet}
  if(legacy)return <div className="obv"><style>{css}</style><div className="ob-return"><button className="ob-btn ob-quiet" onClick={()=>setLegacy(false)}><Icon name="back"/>{t('返回工程首页')}</button></div><Legacy t={t}/></div>
  return <div className={'obv'+(side?' ob-side':'')}><style>{css}</style>
    {!modal&&<Alert {...{error:alert,dismiss,refresh,t}}/>}
    <div className="ob-scroll" ref={scroller}>
      {!page?alert?<div className="ob-zero"><button className="ob-btn" onClick={()=>visit(null,'list')}>{t('我的工程')}</button>{!side&&<button className="ob-btn" onClick={()=>setLegacy(true)}>{t('旧专题')}</button>}</div>:<progress aria-label={t('读取中')}/>:
        sample?<Example {...{t,open,selected,onSelect}} back={()=>{setSample(false);onSelect(null)}}/>:
        project?<Project {...common} {...{editing,setEditing}}/>:
        <Home {...common} projects={page.projects} {...{homeView,setHomeView,example,launch,change,draft,setDraft}} legacy={()=>setLegacy(true)}/>}
    </div>
    {!modal&&notice&&<div className="ob-notice" role="status">{notice}</div>}
    {modal&&page&&<Dialog key={modal.mode} {...common} {...{modal,error:alert,dismiss,refresh,create,backup,transfer,applyPreset,schedule,conflict}} sessions={page.sessions} root={page.root} path={page.path}
      acceptLatest={()=>{setModal({...modal,base:conflict.project});dismiss();setConflict(null)}}/>}
  </div>
}

export function apply(ctx){
  const en={...legacyEnglish,...hostMessages,...studioEnglish,...canvasEnglish,...formEnglish,...workbenchEnglish,...exampleEnglish,...transferEnglish}
  const zh=Object.fromEntries(Object.keys(en).map(key=>[key,key]))
  for(const [lang,dict] of Object.entries({zh,en}))ctx.effect(()=>ctx.locale.register('observatory',lang,dict))
  const translate=ctx.locale.bind('observatory')
  const t=key=>Object.hasOwn(en,key)?translate(key):key
  mount(ctx,{App:props=><App {...props} t={t}/>,Icon,call,t})
  wakeLegacy(ctx)
}
