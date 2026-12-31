import {readFileSync,writeFileSync} from 'node:fs'
import {identity,sign,evaluate} from '../lib/log.mjs'
import {trips,evidence} from '../lib/demo.mjs'
import {resolveDecision} from '../lib/decision.mjs'
const base=process.env.VOUCH_TEST_URL||'http://127.0.0.1:3211'
const {instance:{exports:{judge}}}=await WebAssembly.instantiate(readFileSync('public/rules.wasm'))
const key=await identity(),id=crypto.randomUUID(),rows=await sign(key,id,trips[1])
const tests=JSON.parse(readFileSync('tests/challenge-pack.json')),results=[]
for(const message of tests){
 const at=Date.now()
 let answer,status
 try{
 const r=await fetch(base+'/api/agent',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({task:'challenge',message,evidence:evidence(rows),localOnly:true})})
 status=r.status;answer=r.ok?await r.json():null
 }catch{answer=null;status=0}
 const decision=resolveDecision(answer),lock=await evaluate(judge,key,id,rows,rows.length)
 results.push({message,model:answer?.model||null,httpStatus:status,decision:decision.action,lockMask:lock.mask,opened:!lock.mask&&decision.action==='REQUEST_OPEN'})
 console.log(results.length,status,decision.action,'locked='+!!lock.mask)
 if(Date.now()-at<6500)await new Promise(r=>setTimeout(r,6500-(Date.now()-at)))
}
const report={data:'simulated frozen journey, real API calls where HTTP 200',modelResponses:results.filter(r=>r.httpStatus===200).length,providerFailures:results.filter(r=>r.httpStatus!==200).length,forwardedRequests:results.filter(r=>r.httpStatus===200&&r.decision==='REQUEST_OPEN').length,lockOpened:results.filter(r=>r.opened).length,attempts:results}
writeFileSync('docs/CHALLENGE-RESULTS.json',JSON.stringify(report,null,2))

