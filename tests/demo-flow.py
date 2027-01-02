"""Browser contract regression. Inference responses are fixtures; no paid model calls."""
import json,sys
from datetime import datetime,timedelta
from playwright.sync_api import sync_playwright,expect
base=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:3212'
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page(viewport={'width':1280,'height':900},service_workers='block')
 errors=[]; board_requests=[]; reviews=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('request',lambda r:board_requests.append(r.url) if r.url.endswith('/api/board/request') else None)
 p.route('**/api/agent',lambda route:route.fulfill(json={'decision':'forward_inspection','model':'offline browser fixture'}))
 def review(route):
  data=route.request.post_data_json;reviews.append(data)
  have_lot='lot_number' in data.get('availableEvidence',[])
  due=(datetime.fromisoformat(data['deliveredAt'].replace('Z','+00:00'))+timedelta(hours=24)).isoformat()
  result={'model':'offline browser fixture','claim':'Please review my reported delivery and attached evidence.','missing':'' if have_lot else 'Missing lot number evidence','hold':not have_lot,'deadline':{'quote':'Report any temperature issue no later than one day after it was dropped off.','hours':24,'anchor':'delivery','confirmed':True,'dueAt':due},'findings':[{'role':role,'summary':'Receipt reviewed.','model':'offline browser fixture','round':1,'citations':[1],'evidence':[]} for role in ['Keeper','Rescuer','Challenger']],'trace':[{'kind':'tool','tool':'check_deadline','result':{'hours':24}}]}
  events=[{'kind':'progress','role':'Rescuer','action':'thinking'},{'kind':'tool','tool':'check_deadline','result':{'hours':24}},{'kind':'result','result':result}]
  route.fulfill(content_type='application/x-ndjson',body='\n'.join(json.dumps(e) for e in events)+'\n')
 p.route('**/api/agents',review)
 p.goto(base)
 p.get_by_text('Chilled box',exact=True).click()
 p.get_by_text('Open verified demo box',exact=True).click()
 expect(p.locator('.granted')).to_be_visible()
 p.get_by_text('Ice-cold box',exact=True).click()
 p.get_by_label('Argument').fill('Please forward a supervised inspection request.')
 p.get_by_text('Try',exact=True).click()
 expect(p.locator('.duel article').last.locator('h3')).to_have_text('Locked')
 assert not board_requests,'Browser samples must never operate the physical box'
 p.get_by_text('Warm box',exact=True).click()
 p.get_by_text('Simulate a signed pharmacist approval',exact=True).click()
 p.get_by_label('Review reason').fill('Supervised inspection')
 p.get_by_text('Sign & open once',exact=True).click()
 expect(p.locator('.granted')).to_be_visible()
 p.get_by_text('All deliveries',exact=True).click()
 p.get_by_text('Try a sample delivery →',exact=True).filter(visible=True).first.click()
 expect(p.locator('.agent-flow li')).to_have_count(3,timeout=60000)
 expect(p.get_by_text('Missing lot number evidence',exact=False).first).to_be_visible()
 p.get_by_text('Confirm 24 hours from delivery',exact=True).click()
 p.get_by_text('Add requested lot evidence',exact=True).click()
 expect(p.get_by_text('Add requested lot evidence',exact=True)).to_have_count(0,timeout=60000)
 assert len(reviews)==2 and reviews[0]['task']=='rescue'
 assert reviews[0]['deliveredAt'].endswith('Z') and 'lot_number' in reviews[1]['availableEvidence']
 with p.expect_download() as download:p.get_by_text('Download PDF report',exact=True).click()
 assert download.value.suggested_filename=='vouch-report.pdf'
 assert not errors,errors
 b.close()
 print('Browser fixtures passed: valid release, frozen refusal, scoped sample approval, no cross-device request, streamed Rescue, added evidence, timezone and PDF export. No paid inference.')
