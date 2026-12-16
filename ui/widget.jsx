import { Icon } from './icons.jsx'
import { kindOf, sortedRecords, builtInLimits } from './record-view.js'
import { widgetRecords,recordIds,rowReferences } from './references.js'
import { PathDiagram } from './path.jsx'
import { StickyNote } from './note.jsx'
import { DesignedCard } from './design.jsx'
import { useMarquee } from './materials.jsx'

const labels={title:'标题',text:'摘要',image:'图片',author:'作者',url:'原件',date:'日期',channel:'渠道'}
const fields={cards:['image','title','text','channel','author','date','url'],table:['title','channel','author','date','text','url']}
const safeLink=url=>/^https?:\/\//i.test(url||'')
const localPicture=url=>/^data:image\/(?:png|jpeg|gif|webp|avif);base64,/i.test(url||'')
const idRef=(w,r)=>({widgetId:w.id,recordId:r.id,version:r.version||1})
const action=(act,operation,items)=>act({action:'materials.batch',operation,ids:items.map(r=>r.id)}).catch(()=>{})
function editField(act,r,field,value){
  const item=field.startsWith('values.')?{id:r.id,values:{[field.slice(7)]:value}}:{id:r.id,[field]:value}
  return act({action:'materials.save',item})
}

function Value({t,field,record:r,custom,edit,mayLeaveField,readOnly,quote,table,quotes}){
  const initial=custom?r.values?.[custom.id]:r[field]
  const [draft,setDraft]=React.useState(null),[show,setShow]=React.useState(false)
  const [saving,setSaving]=React.useState(false)
  const label=custom?.name||t(labels[field])
  const type=custom?.type||(field==='url'?'url':'text')
  const begin=()=>mayLeaveField()&&setDraft({value:String(initial??''),base:initial})
  const save=async e=>{
    e.preventDefault()
    if(saving||initial!==draft.base)return
    const v=draft.value.trim()
    setSaving(true)
    try{await edit(field,custom&&!v?null:type==='number'?Number(v):type==='boolean'?v==='true':v);setDraft(null)}catch{}finally{setSaving(false)}
  }
  if(draft){
    const input={className:'ob-field',value:draft.value,autoFocus:true,disabled:saving,'aria-label':label,onChange:e=>setDraft({...draft,value:e.target.value})}
    return <form className="ob-flex ow-inline" data-modified={draft.value!==String(draft.base??'')} aria-busy={saving} onSubmit={save} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'&&!e.nativeEvent.isComposing&&!saving)setDraft(null)}}>
      {field==='text'?<textarea {...input} rows={4}/>:type==='boolean'?<select {...input}><option value=""/><option value="true">{t('是')}</option><option value="false">{t('否')}</option></select>:<input {...input} type={type} step="any"/>}
      {initial!==draft.base&&<span className="ob-meta">{t('字段已更新，请重新打开编辑。')}</span>}
      <button className="ob-btn" disabled={saving||initial!==draft.base}>{t('保存')}</button><button className="ob-btn ob-quiet" type="button" disabled={saving} onClick={()=>setDraft(null)}>{t('取消')}</button></form>
  }
  if(!table&&!custom&&!initial)return null
  const value=typeof initial==='boolean'?t(initial?'是':'否'):String(initial??'')
  const link=safeLink(value)&&(field==='url'||custom?.type==='url')
  const image=field==='image'&&(safeLink(value)||localPicture(value))
  const selectPart=event=>{
    if(readOnly||!value||event.detail>1||event.button!==0||!['text','title'].includes(field))return
    const selection=window.getSelection()
    if(!selection?.rangeCount||selection.isCollapsed)return
    const range=selection.getRangeAt(0)
    if(range.startContainer!==range.endContainer||range.startContainer!==event.currentTarget.firstChild)return
    quote({field,start:range.startOffset,end:range.endOffset})
  }
  const marked=quotes.some(x=>x.field===field)
  return <div className={'ow-cell ow-'+(custom?'custom':field)} data-marked={marked} onDoubleClick={e=>{if(!readOnly&&!image&&!e.target.closest('a,button')){e.stopPropagation();begin()}}}>
    {custom&&!table&&<span className="ob-meta">{label}</span>}
    {image?show||localPicture(value)?<img src={value} referrerPolicy="no-referrer" alt={r.title}/>:<button type="button" className="ob-btn ob-quiet" onClick={()=>setShow(true)}><Icon name="image"/>{t('显示图片')}</button>:
      link?<a href={value} target="_blank" rel="noopener noreferrer">{t('查看原件')} <Icon name="external" size={12}/></a>:
      <span className="ow-value" onMouseUp={selectPart}>{value||'—'}</span>}
    {!readOnly&&<span className="ow-value-actions">
      {!image&&<button type="button" title={`${t('编辑')} · ${label}`} className="ob-btn ob-quiet" onClick={begin}><Icon name="edit" size={12}/></button>}
      {!!value&&<button type="button" title={`${t('选中字段')} · ${label}`} aria-pressed={quotes.some(x=>x.field===field&&x.start==null)} className="ob-btn ob-quiet" onClick={()=>quote({field})}><Icon name="check" size={12}/></button>}
    </span>}
  </div>
}

function RecordRow({t,table,columns,widget:w,record:r,project,readOnly,act,open,selected,toggle,choose,patch,bring,mayLeaveField,hits}){
  const [confirm,setConfirm]=React.useState(false)
  const ref=idRef(w,r),picked=selected.some(x=>x.recordId===r.id&&x.widgetId===w.id&&!x.field)
  const quotes=rowReferences(selected,ref)
  const show=()=>open('detail',r,ref)
  const edit=(field,value)=>editField(act,r,field,value)
  const quote=change=>toggle({...ref,...change})
  const drag=e=>{
    e.stopPropagation();e.dataTransfer.effectAllowed='copy'
    e.dataTransfer.setData('application/x-observatory-records',JSON.stringify(picked?recordIds(selected):[r.id]))
  }
  const Button=({name,label,...props})=><button type="button" className="ob-btn ob-quiet" title={t(label)} aria-label={`${t(label)} · ${r.title}`} {...props}><Icon name={name} size={14}/></button>
  const tools=<div className="ob-flex ow-row-actions">
    {!readOnly&&<Button name="grip" label="拖入画板" draggable onDragStart={drag}/>}
    <Button name="check" label={picked?'取消选中':'选中'} aria-pressed={picked} onClick={e=>choose(r,e)}/>
    <Button name="book" label="资料详情" onClick={show}/>
    {!readOnly&&<><Button name="star" label={r.star?'取消收藏':'收藏'} aria-pressed={!!r.star} onClick={()=>mayLeaveField()&&action(act,r.star?'unstar':'star',[r])}/>
      <Button name="edit" label="编辑资料" onClick={()=>open('record',r)}/>
      <Button name="chat" label={quotes[0].field?'仅带入选中的字段或片段':'带入对话'} onClick={()=>bring(quotes)}/>
      {!w.locked&&<Button name="detach" label="从组件移除" onClick={()=>patch({excluded:[...new Set([...(w.excluded||[]),r.id])]},'从组件移除').catch(()=>{})}/>}
      <Button name="trash" label="删除资料" onClick={()=>setConfirm(!confirm)}/>
      {confirm&&<><button className="ob-btn" onClick={()=>mayLeaveField()&&action(act,'delete',[r])}>{t('移到回收站')}</button><button className="ob-btn ob-quiet" onClick={()=>setConfirm(false)}>{t('取消')}</button></>}
    </>}
  </div>
  const attrs={'data-record-id':r.id,'data-material-id':r.id,'data-picked':picked||!!hits?.includes(r.id),'data-unread':!!r.unread,className:'ow-record',onClick:e=>{
    if(!e.target.closest('button,a,input,select,textarea,form')&&(e.ctrlKey||e.metaKey||e.shiftKey))choose(r,e)
  }}
  const values=columns.map(({field,custom})=>{
    const content=<Value {...{t,field,record:r,custom,edit,mayLeaveField,readOnly,quote,quotes,table}}/>
    return table?<td key={field}>{content}</td>:<React.Fragment key={field}>{content}</React.Fragment>
  })
  if(table)return <tr {...attrs}>{values}<td>{tools}</td></tr>
  return <article {...attrs}>
    {w.component?.design?<DesignedCard {...{t,record:r,fields:project.fields||[],readOnly,disabled:w.disabled,design:w.component.design,onEdit:edit,quote,mayLeaveField}}
        open={(mode,item)=>open(mode,item,ref)} onAction={type=>act({action:type,record:r.id})}/>:values}
    {tools}
  </article>
}

function Controls({t,widget:w,records,readOnly,patch,act,library,children,mayLeaveField}){
  const versions=w.component?[...library.components,...library.versions??[]].filter(c=>c.id===w.type):[]
  return <div className="ob-flex ow-widget-actions">
    <span className="ob-meta ob-grow">{records.length} {t('条资料')}</span>{children}
    {!readOnly&&<>{w.showRead!==false&&<button className="ob-btn ob-quiet" title={t('包括其他页的匹配资料')} disabled={!records.some(r=>r.unread)} onClick={()=>mayLeaveField()&&action(act,'read',records)}><Icon name="check" size={14}/>{t('一键已读')} · {records.length}</button>}
      {!w.locked&&<details className="ow-settings"><summary title={t('组件设置')} aria-label={t('组件设置')}><Icon name="settings" size={14}/></summary>
        <div className="ob-stack"><label><input type="checkbox" checked={w.showRead!==false} onChange={()=>patch({showRead:w.showRead===false},'一键已读').catch(()=>{})}/> {t('显示一键已读')}</label>
          {(w.recordIds||w.excluded?.length>0)&&<button className="ob-btn" onClick={()=>patch({recordIds:null,excluded:[]},'显示全部资料').catch(()=>{})}>{t('显示全部资料')}</button>}
          {w.component?.design&&<label><input type="checkbox" checked={!!w.disabled} onChange={()=>patch({disabled:!w.disabled},'停用交互').catch(()=>{})}/> {t('停用交互')}</label>}
          {versions.length>0&&<label>{t('组件版本')} <select value={w.component.version} onChange={e=>act({action:'instance.version',widget:w.id,version:Number(e.target.value)}).catch(()=>{})}>
            {!versions.some(c=>c.version===w.component.version)&&<option value={w.component.version}>v{w.component.version}</option>}
            {versions.map(c=><option key={c.version} value={c.version}>v{c.version} · {c.title}</option>)}</select></label>}
        </div>
      </details>}
    </>}
  </div>
}

function Entries(props){
  const {t,widget:w,project,records,readOnly,open,toggle,selectMany,mayLeaveField}=props
  const [page,setPage]=React.useState(0),[order,setOrder]=React.useState('created'),anchor=React.useRef(null)
  const table=kindOf(w)==='table'&&!w.component?.design
  const limit=w.component?.limit||builtInLimits[kindOf(w)]||8
  const columns=(w.component?.fields||fields[kindOf(w)]||fields.cards).map(field=>({field,label:t(labels[field])}))
  if(!w.component)for(const custom of project.fields||[])columns.push({field:'values.'+custom.id,label:custom.name,custom})
  const rows=React.useMemo(()=>sortedRecords(records,{by:order,desc:order!=='title'}),[records,order])
  const filtered=!rows.length&&(props.filter||props.facet!=='all')&&widgetRecords(w,project.records).length>0
  const pages=Math.ceil(rows.length/limit),num=Math.min(page,Math.max(0,pages-1))
  const choose=(r,e)=>{
    const start=rows.findIndex(x=>x.id===anchor.current),end=rows.indexOf(r)
    if(e.shiftKey&&start!==-1)selectMany(rows.slice(Math.min(start,end),Math.max(start,end)+1).flatMap(x=>rowReferences(props.selected,idRef(w,x))),true)
    else {anchor.current=r.id;toggle(idRef(w,r),e)}
  }
  const [boxMode,setBoxMode]=React.useState(false)
  const {box,events}=useMarquee(boxMode,(ids,append)=>{
    const hits=new Set(ids)
    selectMany(rows.filter(r=>hits.has(r.id)).flatMap(r=>rowReferences(props.selected,idRef(w,r))),append)
    anchor.current=ids.at(-1);setBoxMode(false)
  })
  const content=rows.slice(num*limit,(num+1)*limit).map(record=><RecordRow key={record.id} {...props} {...{record,choose,table,columns}} hits={box?.hits}/>)
  return <div className={`ow-entries ${w.component?.density==='compact'?'ow-compact':''}${w.component?.accent?' ow-accent':''}`}>
    <Controls {...props}>{!!rows.length&&<button type="button" className="ob-btn ob-quiet" aria-pressed={boxMode} title={t('拖动框选资料，按住 Shift 增选。')} onClick={()=>mayLeaveField()&&setBoxMode(!boxMode)}><Icon name="expand" size={13}/>{t('框选')}</button>}
      {records.length>1&&<select className="ow-sort" aria-label={t('排序')} value={order} onChange={e=>{if(!mayLeaveField())return;setPage(0);setOrder(e.target.value)}}>
      {[['created','收录时间'],['date','发布日期'],['updated','更新时间'],['title','标题']].map(([k,v])=><option key={k} value={k}>{t(v)}</option>)}</select>}</Controls>
    {!rows.length?<div className="ob-zero"><span>{t(filtered?'没有匹配的资料':'这里还没有资料')}</span>{filtered?<button className="ob-btn" onClick={props.resetFilters}>{t('清除筛选')}</button>:!readOnly&&<button className="ob-btn" onClick={()=>open(project.records.length?'records':'record')}>{t(project.records.length?'从资料库添加':'添加资料')}</button>}</div>:
      <div className={table?'ow-items ow-table':'ow-items'} data-box={boxMode} {...(boxMode?events:{})}>
        {table?<table><thead><tr>{columns.map(c=><th key={c.field}>{c.label}</th>)}<th>{t('操作')}</th></tr></thead><tbody>{content}</tbody></table>:content}
        {boxMode&&box&&<div aria-hidden="true" className="om-marquee" style={box.style}/>}
      </div>}
    {pages>1&&<div className="ob-flex ow-pages"><button className="ob-btn ob-quiet" disabled={!num} onClick={()=>mayLeaveField()&&setPage(num-1)}>{t('上一页')}</button>
      {num+1} / {pages}<button className="ob-btn ob-quiet" disabled={num+1===pages} onClick={()=>mayLeaveField()&&setPage(num+1)}>{t('下一页')}</button></div>}
  </div>
}

export function WidgetBody(props){
  const {t,project,widget:w,independent,rows,act,refs,open,readOnly,canvas,reading}=props
  const records=React.useMemo(()=>widgetRecords(w,rows),[w,rows])
  const path=['timeline','path'].includes(kindOf(w))&&!w.component?.design
  const graphRecords=React.useMemo(()=>path?widgetRecords(w,project.records):null,[path,w,project.records])
  const patch=(change,reason,editor)=>act({action:'layout',layout:{...project.layout,widgets:project.layout.widgets.map(x=>x.id===w.id?{...x,...change}:x)},reason:t(reason)},editor)
  const target=independent&&w.side?.path?{...w,path:w.side.path}:w
  const shared={...props,widget:target,selected:refs,side:independent,records,patch}
  if(w.type==='notes')return <StickyNote {...shared} onChange={change=>patch(change,'编辑便签')}/>
  if(path){
    const update=(path,extra=[],editor)=>{
      const change=independent?{side:{...w.side,path}}:{path}
      if(extra.length){
        if(w.recordIds)change.recordIds=[...new Set([...w.recordIds,...extra])]
        if(w.excluded)change.excluded=w.excluded.filter(id=>!extra.includes(id))
      }
      return patch(change,'编辑路径图',editor)
    }
    return <><Controls {...shared}/><PathDiagram {...shared} graphRecords={graphRecords} scale={reading?1:canvas?.zoom||1} onChange={update}
      open={(mode,item,ref)=>open(mode,item,ref||idRef(w,item))}/></>
  }
  return <Entries {...shared} readOnly={readOnly}/>
}
