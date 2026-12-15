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

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
function canMerge(original,latest,payload){
  if(!latest||latest.id!==original.id||latest.archived)return false
  if(payload.action==='record'){
    const id=payload.item.id
    return !id||same(original.records.find(x=>x.id===id),latest.records.find(x=>x.id===id))
  }
  if(payload.action==='settings')return ['title','group','goal','instructions','limits','allowed'].every(k=>same(original[k],latest[k]))
  return payload.action==='layout'&&same(original.layout,latest.layout)
}

function App({host,sessionId,side,request,t}){
  // DSH can republish the same tab navigation object on a focus change.
  // Only a new destination or navigation nonce should reset unsaved UI state.
  const navigation=JSON.stringify(request)
  const [route,setRoute]=useState(null),[page,setPage]=useState(null),[binding,setBinding]=useState(null)
  const [modal,setModal]=useState(null),[error,setError]=useState(''),[editing,setEditing]=useState(false)
  const [busy,setBusy]=useState(false),[selected,onSelect]=useState(null),[filter,setFilter]=useState(''),[draft,setDraft]=useState('')
  const [legacy,setLegacy]=useState(false), [conflict,setConflict]=useState(null)
  const [noteDrafts,setNoteDrafts]=useState({})
  const seq=useRef(0),scope=useRef(0),scroller=useRef(),pending=useRef(false)
  const project=page?.project,library=page?.library,preview=route?.mode==='preview', readOnly=preview||!!project?.archived
  const drafts=noteDrafts[project?.id]||{}
  const dirty=Object.keys(drafts).some(id=>drafts[id]?.value!==project.layout.widgets.find(x=>x.id===id)?.content)
  const setDraftFor=(id,value)=>setNoteDrafts(old=>{
    const next={...old[project.id]}
    if(value)next[id]=value
    else delete next[id]
    return {...old,[project.id]:next}
  })
  const dismiss=()=>setError('')
  const close=()=>{setModal(null);setConflict(null);dismiss()}
  const update=useCallback((nav)=>{
    ++scope.current;++seq.current
    setPage(null);close();setEditing(!!nav.editing);onSelect(nav.view?.selected||null);setFilter(nav.view?.filter||'')
    setLegacy(false);setRoute(nav)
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
      }catch(e){if(live){update({mode:'list'});setError(e.message)}}
    }
    void follow()
    return ()=>{live=false}
  },[navigation,sessionId,side,update])
  const reload=useCallback(async(initial=false)=>{
    if(!route)return
    const token=++seq.current
    try{
      const data=await call(route.project?{action:'project',project:route.project}:{action:'home'})
      if(token!==seq.current)return
      setPage(prev=>prev&&data.project&&data.project.revision===prev.project?.revision && data.library.revision===prev.library.revision && same(data.sessions,prev.sessions)?prev:data)
      if(initial&&route.dialog)setModal({mode:route.dialog})
    }catch(e){if(token===seq.current)setError(e.message)}
  },[route])
  useEffect(()=>{void reload(true);return ()=>{++seq.current}},[reload])
  useEffect(()=>{
    if(!route||legacy||busy||modal&&!['history','records'].includes(modal.mode))return
    const sync=()=>{if(!document.hidden)void reload()}
    const id=setInterval(sync,project?.runs.some(r=>r.status==='running')?2500:route.project?6500:14000)
    window.addEventListener('focus',sync)
    return ()=>{clearInterval(id);window.removeEventListener('focus',sync)}
  },[route,legacy,busy,modal,project?.runs,reload])
  const refresh=()=>{dismiss();void reload()}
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
    setDraft('');close()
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
    if(dirty&&['undo','archive'].includes(payload.action))throw new Error(t('先保存或取消笔记修改'))
    const base=modal?.base??project,rev=payload.revision??base.revision
    const write=revision=>call({...payload,project:base.id,revision})
    let saved
    try{saved=await write(rev)}catch(e){
      if(!/更新|版本冲突/.test(e.message))throw e
      const latest=await call({action:'project',project:base.id})
      if(latest.project.revision===rev)throw e
      if(rev===base.revision&&canMerge(base,latest.project,payload))saved=await write(latest.project.revision)
      else{
        setPage(prev=>prev?.project?.id===base.id?latest:prev)
        if(['record','settings'].includes(modal?.mode))setConflict(latest.project)
        throw e
      }
    }
    ++seq.current
    setPage(prev=>prev?.project?.id===saved.id&&saved.revision>=prev.project.revision?{...prev,project:saved}:prev)
    if(saved.archived){setEditing(false);if(side)visit(null,'list')}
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
  const change=(item,action)=>once(async()=>{await call({action,project:item.id,revision:item.revision});await reload()})
  const backup=()=>guard(()=>call({action:'backup'}))
  const common={t,side,binding,host,project,preview,readOnly,library,open,close,choose,act,ask,visit,save,busy,selected,onSelect,filter,setFilter,dirty,drafts,setDraftFor}
  if(legacy)return <div className="obv"><style>{css}</style><div className="ob-return"><button className="ob-btn ob-quiet" onClick={()=>setLegacy(false)}><Icon name="back"/>{t('返回工程首页')}</button></div><Legacy t={t}/></div>
  return <div className={'obv'+(side?' ob-side':'')}><style>{css}</style>
    {!modal&&<Alert {...{error,dismiss,refresh,t}}/>}
    <div className="ob-scroll" ref={scroller}>
      {!page?error?<div className="ob-zero"><button className="ob-btn" onClick={()=>visit(null,'list')}>{t('我的工程')}</button>{!side&&<button className="ob-btn" onClick={()=>setLegacy(true)}>{t('旧专题')}</button>}</div>:<progress aria-label={t('读取中')}/>:
        project?<Project {...common} {...{editing,setEditing}}/>:
        <Home {...common} projects={page.projects} initialQuery={route.query} {...{launch,change,draft,setDraft}} legacy={()=>setLegacy(true)}/>}
    </div>
    {modal&&page&&<Dialog key={modal.mode} {...common} {...{modal,error,dismiss,refresh,create,backup,schedule,conflict}} sessions={page.sessions} root={page.root} path={page.path}
      acceptLatest={()=>{setModal({...modal,base:conflict});dismiss();setConflict(null)}}/>}
  </div>
}

export function apply(ctx){
  const en={...legacyEnglish,...hostMessages,...studioEnglish,...canvasEnglish,...formEnglish,...workbenchEnglish}
  const zh=Object.fromEntries(Object.keys(en).map(key=>[key,key]))
  for(const [lang,dict] of Object.entries({zh,en}))ctx.effect(()=>ctx.locale.register('observatory',lang,dict))
  const translate=ctx.locale.bind('observatory')
  const t=key=>Object.hasOwn(en,key)?translate(key):key
  mount(ctx,{App:props=><App {...props} t={t}/>,Icon,call,t})
  wakeLegacy(ctx)
}
