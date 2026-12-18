import { budgetView } from '../server/budget.js'

export const tierNames = { quick:'快速', standard:'标准', deep:'深度', custom:'自定义' }
const metrics = { queries:'查询', fetches:'原文访问', minutes:'搜索时长' }

export function budgetSummary(limits, t) {
  return `${t('查询')} ${limits.queries} · ${t('原文访问')} ${limits.fetches} · ${limits.minutes} ${t('分钟')}`
}

function duration(minutes) {
  const seconds = Math.floor(Math.round(minutes * 60_000) / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function RunBudget({run, t, compact}) {
  const budget = budgetView(run)
  const queued = run?.status === 'running' && run.budget?.activeAt == null
  const ticking = run?.status === 'running' && !queued && budget?.remaining.minutes > 0
  // The host refreshes the project on writes, not on every second of elapsed
  // time. Only mounted, actively counting views need a local display clock.
  const [, tick] = React.useState(0)
  React.useEffect(() => {
    if (!ticking) return
    const timer = setInterval(() => tick(n => n + 1), 1000)
    return () => clearInterval(timer)
  }, [ticking])
  if (!budget) return null
  const {tier, used, limits, exhausted} = budget
  const warning = !!exhausted.length && <span className="ob-badge">{t('已用尽')}: {exhausted.map(key => t(metrics[key])).join(' / ')}</span>
  if (compact) return warning && <> · {warning}</>
  return <div className="ob-flex ob-meta">
    <strong>{t(run.continuedFrom ? '续搜累计预算' : '搜索预算')} · {t(tierNames[tier])}</strong>
    {queued && <span>{t('等待开始')}</span>}
    <span>{t('查询')} {used.queries} / {limits.queries}</span>
    <span>{t('原文访问')} {used.fetches} / {limits.fetches}</span>
    <span>{t('用时（分:秒）')} {duration(used.minutes)} / {duration(limits.minutes)}</span>
    {warning}
  </div>
}
