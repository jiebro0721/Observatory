import { beginPreset,copyTitle,sameLayout,updatePreset } from './preset-model.js'
import { FreeBoard } from './free-board.jsx'
import { DesignedCard } from './design.jsx'
import { PathDiagram } from './path.jsx'
import { Icon } from './icons.jsx'
import { sideLayout } from './board-math.js'
import { cameraKey } from './view-state.js'

const sample={id:'placeholder',title:'Aa',text:'··················',channel:'—',date:'2026-01-01',author:'—'}
function Placeholder({t,widget:w,project,independent,patch,scale}){
  const type=w.component?.kind||w.type
  if(w.component?.design)return <DesignedCard design={w.component.design} record={sample} t={t} fields={[]} sample readOnly/>
  if(['path','timeline'].includes(type)){
    const target=independent&&w.side?.path?{...w,path:w.side.path}:w
    return <PathDiagram designing t={t} widget={target} project={project} records={[]} side={independent} scale={scale}
      open={()=>{}} toggle={()=>{}} onChange={path=>patch(independent?{side:{...w.side,path}}:{path})}/>
  }
  return <div className="ob-stack ow-placeholder">
    {type==='notes'?<><Icon name="note" size={24}/><strong>{t('便签')}</strong>
      <select className="ob-field" aria-label={t('颜色')} disabled={w.locked} value={w.noteStyle?.color||'gold'} onChange={e=>patch({noteStyle:{...w.noteStyle,color:e.target.value}})}>
        {['gold','mint','rose','neutral','accent'].map((x,i)=><option value={x} key={x}>{t(['金色','薄荷','玫瑰','中性','强调色'][i])}</option>)}</select>
      <label>{t('背景不透明度')} <input type="range" min="0" max="100" disabled={w.locked} value={w.noteStyle?.opacity??90}
        onChange={e=>patch({noteStyle:{...w.noteStyle,opacity:Number(e.target.value)}})}/> {w.noteStyle?.opacity??90}%</label></>:
      <label><input type="checkbox" disabled={w.locked} checked={w.showRead!==false} onChange={()=>patch({showRead:w.showRead===false})}/> {t('显示一键已读')}</label>}
    {[0,1,2].map(i=><div className={'ow-sample ow-sample-'+type} key={i}><i/><i/><i/></div>)}
  </div>
}

export function PresetDesigner({source,t,library,back,save,busy,message}){
  const [initial]=React.useState(()=>({project:beginPreset(source),title:source.title?copyTitle(source.title,t):''}))
  const [p,setProject]=React.useState(initial.project),[title,setTitle]=React.useState(initial.title)
  const changed=React.useMemo(()=>!sameLayout(p.layout,initial.project.layout),[p.layout,initial])
  const [views,setViews]=React.useState({}),[side,setSide]=React.useState(false)
  const act=async input=>{const next=updatePreset(p,input,library,t);setProject(next);return next}
  const change=diff=>act({action:'layout',layout:{...p.layout,...diff}})
  const separate=side&&p.layout.sideIndependent
  const key=cameraKey(separate),view=views[key]||{}
  const onView=value=>setViews(old=>({...old,[key]:value}))
  return <div className="ob-stack ow-preset" data-modified={changed||title.trim()!==initial.title}>
    <div className="ob-flex os-preset-head"><button type="button" className="ob-btn ob-quiet" onClick={back}><Icon name="back"/>{t('返回模板')}</button>
      <input autoFocus className="ob-field ob-grow" aria-label={t('模板名称')} maxLength={48} value={title} placeholder={t('模板名称')} onChange={e=>setTitle(e.target.value)}/>
      <button className="ob-btn ob-primary" disabled={busy||!title.trim()} type="button" onClick={()=>save({action:'template.design',sourceId:source.id,title:title.trim(),layout:p.layout})}>{t(busy?'保存中…':'保存模板')}</button></div>
    {message}
    <div className="ob-meta">{t('这里只保存排版和样式，不会带入工程资料或便签正文。')}</div>
    <div className="ob-flex"><label><input type="checkbox" checked={!!p.layout.sideIndependent} onChange={e=>{setSide(e.target.checked);change(sideLayout(p,e.target.checked))}}/> {t('在预设里为侧栏另存一套排版')}</label>
      {p.layout.sideIndependent&&<><span className="ob-meta ob-grow">{t(separate?'正在查看侧栏排版':'正在查看主区排版')}</span>
        <button type="button" className="ob-btn" onClick={()=>setSide(!side)}>{t(separate?'切到主区排版':'切到侧栏排版')}</button></>}</div>
    <FreeBoard {...{t,project:p,library,act,side,view,onView,independent:separate}} designing open={()=>{}} renderWidget={widget=><Placeholder {...{widget,project:p,t,independent:separate,scale:view.zoom||1}}
      patch={diff=>change({widgets:p.layout.widgets.map(w=>w.id===widget.id?{...w,...diff}:w)})}/>}/>
  </div>
}
