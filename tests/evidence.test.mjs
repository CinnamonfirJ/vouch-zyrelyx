import test from 'node:test'
import assert from 'node:assert/strict'
import {identity,sign} from '../lib/log.mjs'
import {publicPoint,appendSigned,verifyJourney,evaluateJourney} from '../lib/evidence.mjs'
import {readFileSync} from 'node:fs'
import {verifyEntry} from '../lib/cloud.mjs'
import {forecast,freezePattern,anomalyScore} from '../lib/analytics.mjs'
const {instance:{exports:{judge}}}=await WebAssembly.instantiate(readFileSync('public/rules.wasm'))
test('Browser and server verify the exact shared log, detect edit and shipment replay',async()=>{
 const key=await identity(),point=await publicPoint(key),rows=await sign(key,'abc-trip',[4,4.2,4.4,4.5])
 assert.ok(rows.every(row=>verifyEntry(point,row)))
 assert.ok((await verifyJourney(rows,point,'abc-trip',4)).valid)
 assert.equal((await evaluateJourney(judge,rows,point,'abc-trip',4,100,true)).mask,0)
 assert.ok((await evaluateJourney(judge,rows,point,'abc-trip',4,100,false)).mask&256)
 rows[1].value=7
 assert.equal((await verifyJourney(rows,point,'abc-trip',4)).valid,false)
 assert.equal((await verifyJourney(rows,point,'other',4)).valid,false)
})
test('Gap and freeze both survive evaluation',async()=>{
 const key=await identity(),point=await publicPoint(key),rows=[]
 for(const [i,t] of [4,-1,5].entries())rows.push(await appendSigned(key,rows.at(-1),{device_id:'box',shipment:'trip',boot_id:1,time:i*180,time_trust:'synced',type:'reading',value:t,source:'measured',detail:''}))
 const result=await evaluateJourney(judge,rows,point,'trip',3)
 assert.ok(result.mask&1)
 assert.ok(result.mask&64)
})
test('Forecast warming and supplementary freeze pattern',()=>{
 const rows=Array.from({length:8},(_,i)=>({seq:i+1,type:'reading',time:i*60,value:30-26*Math.exp(-.04*i)}))
 const f=forecast(rows)
 assert.ok(f.available)
 assert.ok(f.minutesTo8>=0)
 assert.equal(f.minutesTo30,null)
 assert.equal(freezePattern([-1,-2,-.2,-.19,-.2,-.2].map((value,i)=>({seq:i,type:'reading',value}))).detected,false)
 const model=JSON.parse(readFileSync('public/models/tamper.json'))
 assert.ok(anomalyScore(model,[4,0,0,0,30])<model.threshold)
 assert.ok(anomalyScore(model,[-3,4,20,1,300])>model.threshold)
})

