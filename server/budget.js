// Shared by the Host and the workbench. A run snapshots both the selected
// tier and its original size: an extension never compounds earlier extensions.
export const budgetPresets = {
  quick: { queries: 8, fetches: 15, minutes: 3 },
  standard: { queries: 30, fetches: 60, minutes: 10 },
  deep: { queries: 100, fetches: 250, minutes: 45 },
}
export const budgetMax = { queries: 1000, fetches: 5000, minutes: 1440 }
const dimensions = Object.keys(budgetMax)
const labels = { queries: '搜索查询数', fetches: '原文访问数', minutes: '搜索时长（分钟）' }
const minute = 60_000

function amounts(input, min) {
  const result = {}
  for (const key of dimensions) {
    const n = input?.[key]
    if (!Number.isSafeInteger(n) || n < min || n > budgetMax[key]) {
      throw new Error(`${labels[key]}必须是 ${min} 至 ${budgetMax[key]} 的整数`)
    }
    result[key] = n
  }
  return result
}

export function normalizeBudget(value = { tier: 'standard' }) {
  const tier = value?.tier
  if (tier === 'custom') return { tier, ...amounts(value, 1) }
  if (typeof tier !== 'string' || !Object.hasOwn(budgetPresets, tier)) throw new Error('请选择搜索预算档位')
  return { tier, ...budgetPresets[tier] }
}

export function normalizeIncrement(value) {
  if (value === undefined) return
  const delta = amounts(value, 0)
  if (!dimensions.some(key => delta[key])) throw new Error('至少追加一项搜索预算')
  return delta
}

export function newBudget(settings, activeAt = null) {
  const { tier, ...base } = normalizeBudget(settings)
  return { tier, base, limits: { ...base }, used: { queries: 0, fetches: 0 }, elapsedMs: 0, activeAt }
}

// Store only the time already spent in earlier segments. Queued runs have no
// clock, and a completed run's timer stops even if it is reopened days later.
function elapsed(run, now) {
  const { activeAt, elapsedMs, limits } = run.budget
  const current = activeAt == null ? 0 : Math.max(0, (run.ended ?? now) - activeAt)
  return Math.min(limits.minutes * minute, elapsedMs + current)
}

// An interrupted segment ends at its last recorded activity, not at reopen.
// Retain prior segments and reservations; a queued continuation never ticked.
export function freezeBudget(run) {
  if (run.budget?.activeAt == null) return
  run.budget.elapsedMs = elapsed(run, run.ended)
  run.budget.activeAt = null
}

export function budgetView(run, now = Date.now()) {
  if (!run?.budget) return
  const { tier, limits, used } = run.budget
  const ms = elapsed(run, now)
  const remaining = {
    queries: limits.queries - used.queries,
    fetches: limits.fetches - used.fetches,
    minutes: (limits.minutes * minute - ms) / minute,
  }
  return { tier, limits: { ...limits }, used: { ...used, minutes: ms / minute }, remaining,
    exhausted: dimensions.filter(key => remaining[key] === 0) }
}

export function extendSearchBudget(run, increment, now) {
  const budget = run.budget
  const delta = normalizeIncrement(increment) ?? budget.base
  const limits = {}
  for (const key of dimensions) {
    limits[key] = budget.limits[key] + delta[key]
    if (!Number.isSafeInteger(limits[key])) throw new Error('累计搜索预算过大')
  }
  return { ...budget, limits, used: { ...budget.used }, elapsedMs: elapsed(run, now),
    activeAt: run.status === 'running' ? now : null }
}

// Admit the entire call or none. Reserve before dispatch, not on completion:
// parallel calls, network errors and timeouts cannot reuse the same capacity.
export function spendBudget(run, name, args, now) {
  if (run.budget?.activeAt == null) throw new Error('本轮搜索预算尚未启用')
  const { remaining } = budgetView(run, now)
  if (!(remaining.minutes > 0)) throw new Error('搜索时长已用尽，请整理已有结果')
  if (name === 'web_search') {
    const queries = args?.queries
    if (!Array.isArray(queries) || !queries.length || !queries.every(q => typeof q === 'string' && q.trim())) {
      throw new Error('请提供有效的搜索查询列表')
    }
    const count = new Set(queries).size // DSH collapses exact duplicates within each call.
    if (count > remaining.queries) {
      throw new Error(remaining.queries ? `搜索查询预算仅余 ${remaining.queries} 次，本批未执行` : '搜索查询预算已用尽，请整理已有结果')
    }
    run.budget.used.queries += count
  } else if (name === 'web_fetch') {
    if (typeof args?.url !== 'string' || !args.url.trim()) throw new Error('请提供有效的原文网址')
    if (!(remaining.fetches >= 1)) throw new Error('原文访问预算已用尽，请整理已有结果')
    run.budget.used.fetches++
  } else throw new Error('不支持的搜索操作')
  return budgetView(run, now)
}
