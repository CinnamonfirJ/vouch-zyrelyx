import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {cloud,digest,token} from '../lib/cloud.mjs'
import {identity} from '../lib/log.mjs'
import {publicPoint,appendSigned,hex,bytes} from '../lib/evidence.mjs'
const base=process.env.VOUCH_TEST_URL||'http://127.0.0.1:3211'
async function post(path,data,auth){
 const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+auth}:{})},body:JSON.stringify(data)})
 return {status:r.status,data:await r.json().catch(()=>null)}
}
const uid=token(),key=await identity(),point=await publicPoint(key)
const rows=[]
for(let i=0;i<3;i++)rows.push(await appendSigned(key,rows.at(-1),{device_id:'phone_'+point.slice(-12),shipment:uid,boot_id:1,time:Math.floor(Date.now()/1000)+i*30,time_trust:'phone',type:'heartbeat',value:null,source:'reported',detail:''}))
const first=await post('/api/sync',{point,device_id:rows[0].device_id,shipment:uid,entries:rows.slice(0,1)})
assert.equal(first.status,200)
const sync=await post('/api/sync',{point,device_id:rows[0].device_id,shipment:uid,entries:rows.slice(1)},first.data.token)
assert.equal(sync.status,200);assert.equal(sync.data.total,3)
const replay=await post('/api/sync',{point,device_id:rows[0].device_id,shipment:uid,entries:rows},first.data.token)
assert.equal(replay.status,200);assert.equal(replay.data.total,3)
const altered=structuredClone(rows);altered[2].value=99
assert.equal((await post('/api/sync',{point,device_id:rows[0].device_id,shipment:uid,entries:altered},first.data.token)).status,400)
const report=await post('/api/reports',{action:'create',payload:{text:'Integration test fixture',grade:'reported',result:'HOLD',images:[]}})
assert.equal(report.status,200)
assert.equal((await post('/api/reports',{action:'read',read:report.data.read})).status,200)
assert.equal((await post('/api/reports',{action:'revoke',read:report.data.read,manage:token()})).status,403)
assert.equal((await post('/api/reports',{action:'revoke',read:report.data.read,manage:report.data.manage})).status,200)
assert.equal((await post('/api/reports',{action:'read',read:report.data.read})).status,404)
const closed=await post('/api/reports',{action:'create',payload:{text:'Expired fixture'}})
await cloud('reports?id=eq.'+closed.data.id,{method:'PATCH',body:JSON.stringify({expires_at:new Date(Date.now()-1000).toISOString()})})
assert.equal((await post('/api/reports',{action:'read',read:closed.data.read})).status,404)
const usedBefore=await cloud('api_budget?id=eq.integration-budget')
await cloud('api_budget?id=eq.integration-budget',{method:'DELETE'})
assert.equal(await cloud('rpc/reserve_vouch_budget',{method:'POST',body:JSON.stringify({bucket:'integration-budget',delta:9,limit_micro:10})}),true)
assert.equal(await cloud('rpc/reserve_vouch_budget',{method:'POST',body:JSON.stringify({bucket:'integration-budget',delta:2,limit_micro:10})}),false)
await cloud('api_budget?id=eq.integration-budget',{method:'DELETE'})
await cloud('device_entries?device_id=eq.'+rows[0].device_id,{method:'DELETE'})
await cloud('devices?device_id=eq.'+rows[0].device_id,{method:'DELETE'})
for(const r of [report,closed])await cloud('reports?id=eq.'+r.data.id,{method:'DELETE'})
console.log('Database integration passed: signed ordered sync, edit rejection, idempotence, private links, revocation, expiry and atomic budget.')

