import { homedir } from 'node:os'
import { join } from 'node:path'
import { openObservatory } from './server/service.js'
import { createIntelligence } from './server/intelligence.js'
import { registerTool } from './server/tool.js'

export const inject=['webServer','tools','timer']

export function serve(call) {
  return async (req,res,peer)=>{
    function send(status,data) {
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
      res.end(JSON.stringify(data))
    }
    if (req.method!=='POST' || peer?.principal?.kind!=='owner' || req.headers['x-observatory']!=='workbench'
        || !/^application\/json\b/i.test(req.headers['content-type']||'') || req.headers['sec-fetch-site']==='cross-site') {
      return send(403,{error:'请从已登录的本机 DSH 访问观测站'})
    }
    let input
    try {
      const chunks=[]
      let bytes=0
      for await (const chunk of req) {
        bytes+=chunk.length
        if (bytes>2*1024*1024) return send(413,{error:'请求过大，请拆分后重试'})
        chunks.push(chunk)
      }
      input=JSON.parse(Buffer.concat(chunks).toString('utf8'))
    } catch { return send(400,{error:'请求不完整，请重试'}) }
    try { send(200,{value:await call(input)}) }
    catch (error) { send(400,{error:error.message}) }
  }
}

export function apply(ctx) {
  const profile=(process.env.DSH_PROFILE || 'desktop').replace(/[^a-zA-Z0-9_-]/g,'_')
  const app=openObservatory({file:join(homedir(),'.observatory',profile,'topics.sqlite'),
    intelligence:createIntelligence(ctx),credentials:ctx.get('credentials')})
  ctx.effect(()=>()=>app.close())
  ctx.effect(()=>ctx.webServer.register({kind:'exact',path:'/observatory/action',auth:'required',handler:serve(app.call)}))
  ctx.effect(()=>registerTool(ctx,p=>app.call(p,true)))
  ctx.effect(()=>ctx.timer.interval(()=>{
    try { app.runner.heartbeat(); app.runner.tick() }
    catch { console.warn('[observatory] 暂时无法读写本机任务记录，将在下轮重试') }
  },20_000))
}
