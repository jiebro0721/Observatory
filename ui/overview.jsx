import { Icon } from './icons.jsx'
import { channelOf, matchingRecords } from './record-view.js'

export function overviewData(records, filter) {
  const matches = matchingRecords(records, filter)
  const counts = { all: matches.length, unread: 0, star: 0 }, grouped = new Map()
  for (const row of matches) {
    if (row.unread) counts.unread++
    if (row.star) counts.star++
    const channel = channelOf(row)
    grouped.set(channel, (grouped.get(channel) || 0) + 1)
  }
  const channels = [...grouped].sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  return { counts, channels }
}

const metrics = [['all','全部','stack'],['unread','未读','book'],['star','已收藏','star']]

// Keep the other totals visible when a facet is active, so one click can
// switch between unread, starred and a source without clearing the search.
export function Overview({ t, records, widget, project, reading, readOnly, filter, facet, setFacet, mayLeaveField, patch }) {
  const { counts, channels } = React.useMemo(() => overviewData(records, filter), [records, filter])
  const scoped = widget.recordIds != null || !!widget.excluded?.length
  const interactive = !reading && !scoped && !!counts.all && !!setFacet
  function item(id, label, content, className) {
    if (!interactive) return <div key={id} className={className} data-current={!scoped&&facet!=='all'&&facet===id}>{content}</div>
    return <button key={id} className={className} type="button" title={`${t('筛选画板')} · ${label}`} aria-pressed={facet===id}
      onClick={() => { if (mayLeaveField()) setFacet(facet===id ? 'all' : id) }}>{content}</button>
  }
  return <div className="ov-overview" role="group" aria-label={t('资料概览')}>
    <div className="ov-content">
      <div className="ov-metrics">{metrics.map(([id,key,icon])=>item(id,t(key),<>
        <span><Icon name={icon} size={13}/><span>{t(key)}</span></span><strong>{counts[id]}</strong>
      </>,'ov-metric'))}</div>
      {channels.length ? <div className="ov-channels" aria-label={t('渠道分布')} role="group">
        <div className="ov-strip" aria-hidden="true">{channels.slice(0,4).map(([name,n],i)=>
          <i key={name} data-rank={i} style={{flexGrow:n}}/>)}
          {channels.length>4&&<i style={{flexGrow:channels.slice(4).reduce((sum,[,n])=>sum+n,0)}}/>}</div>
        <div className="ov-legend">{channels.map(([name,n],i)=>{
          const label = name || t('未标注渠道')
          return item('channel:'+name,label,<><i data-rank={i}/><span title={label}>{label}</span><b>{n}</b></>,'ov-source')
        })}</div>
      </div> : <p className="ov-empty">{filter&&records.length?t('没有匹配的资料'):
        reading?t('暂无资料'):project?.goal||t('添加资料后，这里会显示渠道分布。')}</p>}
      {scoped&&<div className="ob-flex ob-meta ov-scope">
        {t('仅统计组件内资料')}
        {!readOnly&&!reading&&!widget.locked&&<button type="button" className="ob-btn ob-quiet ov-all"
          onClick={()=>patch({recordIds:null,excluded:[]},'显示全部资料').catch(()=>{})}>{t('显示全部资料')}</button>}
      </div>}
    </div>
  </div>
}
