import { Icon } from './icons.jsx'
import { kindOf, sortedRecords, builtInLimits, entryFields, hasExplanation, recordLink } from './record-view.js'
import { widgetRecords,recordIds,selectedRows } from './references.js'
import { PathDiagram } from './path.jsx'
import { StickyNote } from './note.jsx'
import { DesignedCard, EditValue, Explanation } from './design-card.jsx'
import { canEditField } from './design-interaction.js'
import { Overview } from './overview.jsx'
import { MaterialPrompt, RecordActions, Tool, useMarquee, useToolPanel } from './materials.jsx'
import { fieldValue, patchField, recordMime, isInline } from './material-model.js'
import { imageRef } from '../server/attachment-ref.js'
import { isGraph } from '../server/projection.js'
import { Attachment } from './attachments.js'

const labels={title:'标题',explanation:'资料说明',text:'摘要',image:'图片',author:'作者',url:'原件',date:'日期',channel:'渠道'}
const picture=(field,value)=>field==='image'&&(!!recordLink(value)||isInline(value))
const idRef=(w,r)=>({widgetId:w.id,recordId:r.id,version:r.version||1})
const action=(act,operation,items)=>act({action:'materials.batch',operation,ids:items.map(r=>r.id)}).catch(()=>{})

function Value({t,field,label,record:r,project,custom,begin,readOnly,reading,quote,table,quotes}){
  const initial=fieldValue(r,field)
  const [show,setShow]=React.useState('')
  if(!table&&!custom&&!initial)return null
  const value=typeof initial==='boolean'?t(initial?'是':'否'):String(initial??'')
  const image=picture(field,value)
  const visible=image&&(show===value||isInline(value))
  const link=(field==='url'||custom?.type==='url')&&recordLink(initial)
  const selectPart=event=>{
    if(readOnly||!value||event.detail>1||event.button!==0||!['text','title'].includes(field))return
    const selection=window.getSelection()
    if(!selection?.rangeCount||selection.isCollapsed)return
    const range=selection.getRangeAt(0)
    if(range.startContainer!==range.endContainer||range.startContainer!==event.currentTarget.firstChild)return
    quote({field,start:range.startOffset,end:range.endOffset})
  }
  const marked=quotes.some(x=>x.field===field)
  return <div className={'ow-cell ow-'+(custom?'custom':field)} data-marked={marked} onDoubleClick={readOnly||image?undefined:e=>{if(!e.target.closest('a,button')){e.stopPropagation();begin(field,e.currentTarget)}}}>
    {!reading&&field==='title'&&r.unread&&<span className="ob-dot ob-live" role="img" aria-label={t('未读')} title={t('未读')}/>}
    {custom&&!table&&<span className="ob-meta">{label}</span>}
    {image&&imageRef(value)?<Attachment t={t} project={project.id} image={value} reading={reading} alt={r.title}/>:
      visible?<img src={value} referrerPolicy="no-referrer" alt={r.title}/>:
      link?<a href={link} target="_blank" rel="noopener noreferrer">{reading?value:<>{t('查看原件')} <Icon name="external" size={12}/></>}</a>:
      !reading&&image?<button type="button" className="ob-btn ob-quiet" onClick={()=>setShow(value)}><Icon name="image"/>{t('显示图片')}</button>:
      <span className="ow-value" onMouseUp={readOnly?undefined:selectPart}>{value||'—'}</span>}
  </div>
}

// Pick a field in the row menu or double-click it directly; both open the same editor.
function FieldActions({t,columns,record,quotes,quote,begin,run}){
  const [choice,setChoice]=React.useState(quotes[0].field||'title')
  const options=columns.filter(c=>canEditField(c.field))
  if(!options.length)return null
  const {field,label}=options.find(c=>c.field===choice)||options[0]
  const value=fieldValue(record,field)
  return <div className="ob-flex ow-field-actions" role="group" aria-label={t('字段操作')}>
    <select className="ob-field" aria-label={t('字段')} value={field} onChange={e=>setChoice(e.target.value)}>
      {options.map(c=><option key={c.field} value={c.field}>{c.label}</option>)}
    </select>
    <Tool icon="check" label={`${t('选中字段')} · ${label}`} disabled={value==null||value===''}
      aria-pressed={quotes.some(x=>x.field===field&&x.start==null)} onClick={()=>quote({field})}>{t('选中字段')}</Tool>
    {!picture(field,value)&&<Tool icon="edit" label={`${t('编辑字段')} · ${label}`} onClick={run(()=>begin(field))}>{t('编辑字段')}</Tool>}
  </div>
}

function RecordRow({t,table,columns,widget:w,record:r,project,readOnly,reading,act,open,selected,rowIndex,toggle,choose,patch,bring,place,mayLeaveField,hits}){
  const [confirm,setConfirm]=React.useState(false)
  const [editing,setEditing]=React.useState(''),trigger=React.useRef(null)
  const ref=idRef(w,r),picked=rowIndex.picked.has(r.id)
  const quotes=rowIndex.quotes(ref)
  const title=r.title||t('未命名资料'),selectLabel=t(picked?'取消选中':'选中')
  const chatLabel=t(quotes[0].field?'仅带入选中的字段或片段':'带入对话')
  const begin=(field,cell)=>{
    if(readOnly||!canEditField(field)||!mayLeaveField())return
    trigger.current=cell
    setEditing(field)
  }
  const edit=(field,value,editor)=>act({action:'materials.save',item:patchField(r.id,field,typeof value==='string'?value.trim():value)},editor)
  const quote=change=>toggle({...ref,...change})
  const dragIds=()=>picked?recordIds(selected):[r.id]
  const drag=e=>{
    e.stopPropagation();e.dataTransfer.effectAllowed='copy'
    e.dataTransfer.setData(recordMime,JSON.stringify(dragIds()))
  }
  const tools=!reading&&<div className="ow-row-actions">
    <RecordActions {...{t,title}} starred={!!r.star} onStar={!readOnly&&(()=>mayLeaveField()&&action(act,r.star?'unstar':'star',[r]))}
      more={!readOnly&&(run=><>
        <Tool icon="edit" label={t('编辑资料')} onClick={run(()=>open('record',r))}>{t('编辑资料')}</Tool>
        <Tool icon="chat" label={chatLabel} onClick={run(()=>bring(quotes))}>{chatLabel}</Tool>
        <Tool icon="grip" label={t('加入画板')} title={t('拖入画板')} draggable onDragStart={drag} onClick={run(()=>place(dragIds()))}>{t('加入画板')}</Tool>
        {!w.locked&&<Tool icon="detach" label={t('从组件移除')} onClick={run(()=>patch({excluded:[...new Set([...(w.excluded||[]),r.id])]},'从组件移除').catch(()=>{}))}>{t('从组件移除')}</Tool>}
        <Tool icon="trash" className="om-danger" label={t('删除资料')} onClick={run(()=>mayLeaveField()&&setConfirm(true))}>{t('删除资料')}</Tool>
        {!w.component?.design&&columns.length>0&&<FieldActions {...{t,columns,record:r,quotes,quote,begin,run}}/>}
      </>)}>
      <Tool icon="check" className="ow-select" label={selectLabel} aria-label={`${selectLabel} · ${title}`} aria-pressed={picked} onClick={e=>choose(r,e)}>
        <span className="om-action-label">{selectLabel}</span></Tool>
      {quotes[0].field&&<span className="ob-meta ow-quoted">{quotes.length} {t('项引用')}</span>}
      <Tool icon="book" label={t('资料详情')} aria-label={`${t('资料详情')} · ${title}`} onClick={()=>open('detail',r,ref)}>
        <span className="om-action-label">{t('详情')}</span></Tool>
    </RecordActions>
    {!readOnly&&editing&&<EditValue key={editing} {...{t,record:r,fields:project.fields,field:editing,trigger,onEdit:edit}} close={()=>setEditing('')}/>}
    {confirm&&!readOnly&&<MaterialPrompt t={t} prompt={{kind:'delete',label:title}} cancel={()=>setConfirm(false)}
      confirm={()=>{setConfirm(false);if(mayLeaveField())action(act,'delete',[r])}}/>}
  </div>
  const attrs={'data-record-id':r.id,'data-material-id':r.id,'data-picked':picked||!!hits?.has(r.id),'data-unread':!reading&&!!r.unread,className:'ow-record',onClick:reading?undefined:e=>{
    if(!e.target.closest('button,a,input,select,textarea,form,.ow-row-actions')&&(e.ctrlKey||e.metaKey||e.shiftKey))choose(r,e)
  }}
  const fallback=w.component&&!w.component.design&&hasExplanation(r)&&!columns.some(c=>c.field==='explanation')&&
    <Explanation t={t} record={r} collapsed/>
  const values=columns.map(({field,custom,label})=>{
    const content=field==='explanation'?<Explanation t={t} record={r} table={table}/>:
      <Value {...{t,field,label,record:r,project,custom,begin,readOnly,reading,quote,quotes,table}}/>
    return table?<td key={field} role="cell" data-field={field}>
      <span className="ow-column-label ob-meta" aria-hidden="true">{label}</span>{content}{field==='title'&&fallback}
    </td>:<React.Fragment key={field}>{content}</React.Fragment>
  })
  if(table)return <tr {...attrs} role="row">{values}{tools&&<td role="cell" className="ow-tools-cell">{tools}</td>}</tr>
  return <article {...attrs}>
    {w.component?.design?<DesignedCard {...{t,record:r,projectId:project.id,fields:project.fields||[],readOnly,reading,disabled:w.disabled,design:w.component.design,onEdit:edit,quote,mayLeaveField}}
        open={(mode,item)=>open(mode,item,ref)} onAction={type=>act({action:type,record:r.id})}/>:<>
          <div className="ow-fields" data-builtin={!w.component}>{values}</div>{fallback}</>}
    {tools}
  </article>
}

function Settings({t,widget:w,patch,act,library,project}){
  const {button,panel,onKeyDown}=useToolPanel(t,t('组件设置'))
  const versions=w.component?[...library.components,...library.versions??[]].filter(c=>c.id===w.type):[]
  const showAll=()=>{
    // An unbound path starts empty, unlike a timeline. Append the full library
    // in the existing path order, even while a board search hides some rows.
    const recordIds=kindOf(w)==='path'&&!w.path
      ? [...new Set([...(w.recordIds||[]),...project.records.map(r=>r.id)])] : null
    return patch({recordIds,excluded:[]},'显示全部资料').catch(()=>{})
  }
  return <div className="ow-settings" onKeyDown={onKeyDown}>
    <Tool icon="settings" {...button}/>
    {panel(()=><div className="ob-stack ow-options">
      <label><input type="checkbox" checked={w.showRead!==false} onChange={()=>patch({showRead:w.showRead===false},'一键已读').catch(()=>{})}/> {t('显示一键已读')}</label>
      {(w.recordIds||w.excluded?.length>0)&&<button type="button" className="ob-btn" onClick={showAll}>{t('显示全部资料')}</button>}
      {w.component?.design&&<label><input type="checkbox" checked={!!w.disabled} onChange={()=>patch({disabled:!w.disabled},'停用交互').catch(()=>{})}/> {t('停用交互')}</label>}
      {versions.length>0&&<label>{t('组件版本')} <select className="ob-field" value={w.component.version} onChange={e=>act({action:'instance.version',widget:w.id,version:Number(e.target.value)}).catch(()=>{})}>
        {!versions.some(c=>c.version===w.component.version)&&<option value={w.component.version}>v{w.component.version}</option>}
        {versions.map(c=><option key={c.version} value={c.version}>v{c.version} · {c.title}</option>)}</select></label>}
    </div>)}
  </div>
}

function Controls({t,widget:w,records,readOnly,patch,act,library,project,children,mayLeaveField,paginated}){
  return <div className="ob-flex ow-widget-actions">
    <span className="ob-meta ow-count">{records.length} {t('条资料')}</span>{children}
    {!readOnly&&<>{w.showRead!==false&&!!records.length&&<button type="button" className="ob-btn ob-quiet ow-mark-read" title={`${t(paginated?'包括其他页的匹配资料':'一键已读')} · ${records.length}`} disabled={!records.some(r=>r.unread)} onClick={()=>mayLeaveField()&&action(act,'read',records)}><Icon name="check" size={14}/>{t('一键已读')}<span>· {records.length}</span></button>}
      {!w.locked&&<Settings {...{t,widget:w,patch,act,library,project}}/>}
    </>}
  </div>
}

function FirstRecord({t,open}){
  return <div className="ow-empty ow-first">
    <svg viewBox="0 0 112 72" aria-hidden="true" fill="var(--ob-card)" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <rect x="20" y="12" width="64" height="46" rx="7" transform="rotate(-10 52 35)" fill="var(--ob-tint)" opacity=".55"/>
      <rect x="29" y="16" width="64" height="46" rx="7"/>
      <path d="M40 28h20M40 39h41M40 47h29" strokeWidth="3" opacity=".55"/>
      <circle cx="90" cy="18" r="11" fill="var(--ob-accent)"/>
      <path d="M90 13v10m-5-5h10" stroke="var(--ob-card)" strokeWidth="2"/>
    </svg>
    <strong>{t('添加第一条资料')}</strong>
    <p>{t('写下笔记、粘贴链接或导入文件。')}</p>
    <div className="ob-flex">
      <button type="button" className="ob-btn ob-primary" onClick={()=>open('record')}><Icon name="plus" size={14}/>{t('添加资料')}</button>
      <button type="button" className="ob-btn" onClick={()=>open('menu',{task:'search'})}><Icon name="search" size={14}/>{t('打开搜集菜单')}</button>
    </div>
  </div>
}

function Entries(props){
  const {t,widget:w,project,records,readOnly,reading,open,toggle,selectMany,mayLeaveField}=props
  const [page,setPage]=React.useState(0),[order,setOrder]=React.useState('created'),anchor=React.useRef(null)
  const table=kindOf(w)==='table'&&!w.component?.design
  const limit=table&&!reading ? w.component?.limit||builtInLimits.table : 0
  const fields=w.component?.design?[]:w.component?.fields||(table?entryFields.table:entryFields.cards)
  const columns=fields.filter(field=>field!=='explanation'||records.some(hasExplanation)).map(field=>({field,label:t(labels[field])}))
  if(!w.component)for(const custom of project.fields||[])columns.push({field:'values.'+custom.id,label:custom.name,custom})
  const rows=React.useMemo(()=>sortedRecords(records,{by:order,desc:order!=='title'}),[records,order])
  const rowIndex=React.useMemo(()=>selectedRows(props.selected,w.id),[props.selected,w.id])
  const quotesFor=record=>rowIndex.quotes(idRef(w,record))
  const filtered=!rows.length&&(props.filter||props.facet!=='all')&&widgetRecords(w,project.records).length>0
  const first=!readOnly&&!reading&&w.type==='cards'&&!project.records.length&&w.recordIds==null
  const pages=limit?Math.ceil(rows.length/limit):1,num=Math.min(page,Math.max(0,pages-1))
  const choose=(r,e)=>{
    const start=rows.findIndex(x=>x.id===anchor.current),end=rows.indexOf(r)
    if(e.shiftKey&&start!==-1)selectMany(rows.slice(Math.min(start,end),Math.max(start,end)+1).flatMap(quotesFor),true)
    else {anchor.current=r.id;toggle(idRef(w,r),e)}
  }
  const {box,events,scope,button,hint,boxMode}=useMarquee(t,(ids,append)=>{
    const hits=new Set(ids)
    selectMany(rows.filter(r=>hits.has(r.id)).flatMap(quotesFor),append)
    anchor.current=ids.at(-1)
  },{available:!reading&&!!rows.length,mayStart:mayLeaveField})
  const visible=limit?rows.slice(num*limit,(num+1)*limit):rows
  const hits=boxMode&&box?new Set(box.hits):null
  const content=visible.map(record=><RecordRow key={record.id} {...props} {...{record,choose,table,columns,rowIndex,hits}}/>)
  return <div className={`ow-entries ${w.component?.density==='compact'?'ow-compact':''}${w.component?.accent?' ow-accent':''}`} data-reading={reading} {...(!reading&&scope)}>
    {!reading&&<Controls {...props} paginated={pages>1}>{!!rows.length&&button}
      {records.length>1&&<select className="ow-sort" aria-label={t('排序')} value={order} onChange={e=>{if(!mayLeaveField())return;setPage(0);setOrder(e.target.value)}}>
      {[['created','收录时间'],['date','发布日期'],['updated','更新时间'],['title','标题']].map(([k,v])=><option key={k} value={k}>{t(v)}</option>)}</select>}</Controls>}
    {hint}
    {first?<FirstRecord {...{t,open}}/>:!rows.length?<div className="ow-empty">
      {!reading&&<Icon name={filtered?'search':table?'table':'stack'} size={22}/>}
      <span>{t(filtered?'没有匹配的资料':'这里还没有资料')}</span>
      {!reading&&(filtered?<button type="button" className="ob-btn" onClick={props.resetFilters}>{t('清除筛选')}</button>:!readOnly&&
        <button type="button" className="ob-btn" onClick={()=>open(project.records.length?'records':'record')}><Icon name="plus" size={14}/>{t(project.records.length?'从资料库添加':'添加资料')}</button>)}
    </div>:
      <div className={table?'ow-items ow-table':'ow-items'} data-box={boxMode} {...(boxMode?events:{})}
        {...(table?{role:'region','aria-label':t('对照表'),tabIndex:0}:{})}>
        {table?<table role="table"><thead role="rowgroup"><tr role="row">{columns.map(c=><th key={c.field} scope="col" role="columnheader">{c.label}</th>)}{!reading&&<th scope="col" role="columnheader">{t('操作')}</th>}</tr></thead><tbody role="rowgroup">{content}</tbody></table>:content}
        {boxMode&&box&&<div aria-hidden="true" className="om-marquee" style={box.style}/>}
      </div>}
    {pages>1&&<div className="ob-flex ow-pages"><button className="ob-btn ob-quiet" disabled={!num} onClick={()=>mayLeaveField()&&setPage(num-1)}>{t('上一页')}</button>
      {num+1} / {pages}<button className="ob-btn ob-quiet" disabled={num+1===pages} onClick={()=>mayLeaveField()&&setPage(num+1)}>{t('下一页')}</button></div>}
  </div>
}

export function WidgetBody(props){
  const {t,project,widget:w,rows,act,refs,open,reading=false,scale=1}=props
  const source=w.type==='overview'?project.records:rows
  const records=React.useMemo(()=>widgetRecords(w,source),[w,source])
  const path=isGraph(w)
  const graphRecords=React.useMemo(()=>path?widgetRecords(w,project.records):null,[path,w,project.records])
  const patch=(change,reason,editor)=>act({action:'layout',layout:{...project.layout,widgets:project.layout.widgets.map(x=>x.id===w.id?{...x,...change}:x)},reason:t(reason)},editor)
  const shared={...props,reading,readOnly:reading||props.readOnly,selected:reading?[]:refs,records,patch}
  if(w.type==='overview')return <Overview {...shared}/>
  if(w.type==='notes')return <StickyNote {...shared} onChange={change=>patch(change,'编辑便签')}/>
  if(path){
    const update=(path,extra=[],editor)=>{
      const change={path}
      if(extra.length){
        if(w.recordIds)change.recordIds=[...new Set([...w.recordIds,...extra])]
        if(w.excluded)change.excluded=w.excluded.filter(id=>!extra.includes(id))
      }
      return patch(change,'编辑路径图',editor)
    }
    return <>{!reading&&<Controls {...shared}/>}<PathDiagram {...shared} graphRecords={graphRecords} scale={scale} onChange={update}
      open={(mode,item,ref)=>open(mode,item,ref||(item&&idRef(w,item)))}/></>
  }
  return <Entries {...shared}/>
}
