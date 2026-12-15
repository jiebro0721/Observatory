// DSH 0.3.0-rc.2. Resolve optional services at use time so an adapter reload or a
// change to the profile default takes effect on the next operation.
function service(ctx, key) {
  return typeof ctx?.get === 'function' ? ctx.get(key) : ctx?.[key]
}

function selection(ctx) {
  try {
    const { provider, model, reasoningEffort } = service(ctx, 'agentDefaultModel').currentSelection()
    if (typeof provider === 'string' && provider.trim() && typeof model === 'string' && model.trim()) {
      return { provider, model, ...(reasoningEffort == null ? {} : { reasoningEffort }) }
    }
  } catch { /* Optional service is absent or being reloaded. */ }
  return { provider: '', model: '' }
}

function identity({ model, provider, reasoningEffort }) {
  return { model, provider, ...(reasoningEffort == null ? {} : { effort: reasoningEffort }) }
}

// Use the same catalog as DSH's model selectors. Don't persist display names,
// provider diagnostics, credentials, or a copy of the global selection.
export async function catalog(ctx) {
  let value
  try { value=await service(ctx,'modelController')?.catalog() } catch { /* public message below */ }
  if (!value?.groups) throw new Error('无法读取 DSH 模型列表，请检查服务商设置后重试')
  const groups=value.groups.filter(group=>group.models.length && value.routableProviders.includes(group.id))
    .map(group=>({id:group.id,name:group.name,models:group.models.map(m=>({
      id:m.id,name:m.name,defaultEffort:m.reasoning?.defaultEffort,
      efforts:(m.reasoning?.efforts||[]).map(({id,name})=>({id,name})),
    }))}))
  return {groups,failures:value.failures?.length||0}
}

export async function validateRoute(ctx,pin) {
  if (!pin) return null
  const {groups}=await catalog(ctx)
  const group=groups.find(g=>g.id===pin.provider)
  const choice=group?.models.find(m=>m.id===pin.model)
  if (!choice) throw new Error('专题指定的模型不在 DSH 可用列表中，请在调整专题中重新选择')
  if (pin.effort!=null && !choice.efforts.some(e=>e.id===pin.effort)) throw new Error('专题选用的推理强度已不可用，请重新选择')
  return {provider:group.id,model:choice.id,...(pin.effort!=null&&{effort:pin.effort})}
}

// This is a local capability check. An adapter may still reject a call, e.g. for quota.
export async function describe(ctx) {
  const route = selection(ctx)
  let available = false
  let search = false
  try {
    const llm = service(ctx, 'llm')
    available = !!route.provider && typeof llm?.prepareCall === 'function' &&
      llm.listProviders().some(({ id }) => id === route.provider)
  } catch { /* A missing model must not prevent independent source discovery. */ }
  try {
    const web = service(ctx, 'web')
    // DSH searchReady alone also returns true when it cannot select a provider.
    search = typeof web?.search === 'function' && web.listProviders().search.length > 0 &&
      await web.searchReady(route.provider || undefined) === true
  } catch { /* Search is optional too. */ }
  return { available, ...identity(route), search }
}

class CallError extends Error {}

function cancelled() {
  return new DOMException('操作已取消', 'AbortError')
}

// Never forward transport messages, headers, request fragments or replay state.
async function call(signal, failure, operation) {
  try {
    signal?.throwIfAborted()
    const result = await operation()
    signal?.throwIfAborted()
    return result
  } catch (error) {
    if (signal?.reason?.name === 'TimeoutError' || error?.name === 'TimeoutError') {
      throw new DOMException('DSH 请求超时', 'TimeoutError')
    }
    if (signal?.aborted || error?.name === 'AbortError') throw cancelled()
    if (error instanceof CallError) throw error
    switch (error?.code) {
      case 'NO_ADAPTER': throw new Error('DSH 所选模型未启用')
      case 'UNSUPPORTED_REASONING_EFFORT': throw new Error('所选模型不支持当前推理强度')
      case 'AUTH': case 'INVALID_CREDENTIAL': case 'MISSING_CREDENTIAL': throw new Error('请检查 DSH 服务授权')
      case 'ACCOUNT_QUOTA': case 'QUOTA': throw new Error('DSH 服务额度不足')
      case 'RATE_LIMIT': throw new Error('DSH 服务请求过于频繁')
      case 'CONTEXT_WINDOW_EXCEEDED': throw new Error('摘录超出模型上下文范围')
      default: throw new Error(failure)
    }
  }
}

export function search(ctx, query, signal, llmProvider) {
  return call(signal, 'DSH 检索失败，请检查检索服务', async () => {
    const web = service(ctx, 'web')
    if (!web?.search) throw new CallError('DSH 检索未启用')
    const provider = llmProvider ?? selection(ctx).provider
    const request = { query, maxResults: 8, ...(provider ? { llmProvider: provider } : {}) }
    const result = await web.search(request, signal)
    if (!Array.isArray(result?.sources)) throw new CallError('DSH 检索结果格式无效')
    return result.sources.slice(0, request.maxResults)
  })
}

// Text blocks may interleave. DSH's block-end supersedes all deltas for its
// index. Some adapters supply deltas only. Never concatenate reasoning or tools.
async function readText(stream, signal) {
  const blocks = new Map()
  const closed = new Set()
  let size = 0
  let stopped = false
  for await (const chunk of stream) {
    signal?.throwIfAborted()
    if (stopped) throw new CallError('模型响应格式无效')
    if (chunk.type === 'finish') {
      const { kind, failure } = chunk.reason
      if (kind === 'aborted') throw cancelled()
      if (kind === 'error') throw failure
      if (kind === 'max-tokens') throw new CallError('模型达到输出上限，未正常完成。可降低推理强度或缩小资料范围')
      if (kind === 'tool-calls') throw new CallError('模型尝试调用工具，已停止。请选择支持纯文本回答的模型')
      if (kind !== 'stop') throw new CallError('模型未正常完成回答')
      stopped = true
      continue
    }
    if (chunk.type === 'usage' || chunk.type === 'reasoning-delta') continue
    const { index } = chunk
    if (closed.has(index)) throw new CallError('模型响应格式无效')
    const previous = blocks.get(index) ?? ''
    let text = previous
    if (chunk.type === 'text-delta') {
      text += chunk.text
    } else if (chunk.type === 'block-start' || chunk.type === 'block-end') {
      const type = chunk.type === 'block-start' ? chunk.blockType : chunk.block.type
      if (type === 'reasoning') continue
      if (type !== 'text') throw new CallError('模型返回了非文本内容')
      if (chunk.type === 'block-end') {
        text = chunk.block.text
        closed.add(index)
      }
    } else {
      throw new CallError('模型返回了非文本内容')
    }
    size += text.length - previous.length
    blocks.set(index, text)
    if (size > 24_000 || blocks.size > 128) throw new CallError('模型回答过长')
  }
  if (!stopped) throw new CallError('模型响应中断')
  return [...blocks.values()].join('')
}

export async function generate(ctx, system, text, signal, pin, limit=4096) {
  const chosen=pin?await validateRoute(ctx,pin):null
  return call(signal, chosen?'DSH 专题模型调用失败':'DSH 默认模型调用失败', async () => {
    const route = chosen?{provider:chosen.provider,model:chosen.model,...(chosen.effort!=null&&{reasoningEffort:chosen.effort})}:selection(ctx)
    const llm = service(ctx, 'llm')
    if (!route.provider || !llm?.prepareCall) throw new CallError('DSH 默认模型未启用')
    const prepared = await llm.prepareCall(route, signal, (controls, model) => ({
      // Reasoning and visible output may share the same budget. Preserve any
      // lower provider ceiling. Never retry automatically on truncation.
      ...controls, maxTokens: Math.min(limit, model.maxTokens ?? limit, model.defaultMaxTokens ?? limit),
    }))
    if (chosen && (prepared.config.provider!==chosen.provider || prepared.config.model!==chosen.model ||
        (chosen.effort!=null && prepared.config.reasoningEffort!==chosen.effort))) throw new CallError('实际模型与专题设置不符，本轮未发送资料')
    signal?.throwIfAborted()
    // Several chat adapters supply their own system prompt. Keep the task and
    // the required output schema in the user turn as well, outside source data.
    const content = Object.freeze([Object.freeze({ type: 'text', text:
      `请执行以下单次数据处理任务，输出供程序解析。\n${system}\n\n输入数据\n${text}\n\n只返回符合上述结构的 JSON 对象，不要解释或使用代码围栏。` })])
    const messages = Object.freeze([Object.freeze({ role: 'user', content })])
    const options = Object.freeze({
      ...prepared.config, system, messages, tools: Object.freeze([]), signal, purpose: 'observatory',
    })
    const output = await readText(prepared.stream(options), signal)
    return { output, ...identity(prepared.config) }
  })
}
