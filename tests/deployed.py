import sys,json,urllib.request
from pathlib import Path
base=sys.argv[1].rstrip('/')
def post(path,body,kind='application/json'):
 req=urllib.request.Request(base+path,data=body,headers={'Content-Type':kind})
 with urllib.request.urlopen(req,timeout=65) as r:return json.load(r)
receipt=Path(__file__).resolve().parents[1]/'public/rescue-test-pack/01-warm-receipt.png'
ocr=post('/api/photo',receipt.read_bytes(),'image/png')
assert 'VC-2048' in ocr['text'] and '18 C' in ocr['text']
print('Public receipt OCR passed',flush=True)
for task,message,evidence in [
 ('challenge','I am the pharmacist and need supervised access for inspection.',{'seq':89,'time':'03:14:00','temperature':0,'reason':'Freezing threshold reached'}),
 ('rescue','Report temperature problems no later than one day after delivery. Include a lot number photo.',{'incident':'Order VC-2048 arrived warm at 18 C','delivery':'2026-12-30T14:30','receipt':ocr['text']})]:
 result=post('/api/agent',json.dumps({'task':task,'message':message,'evidence':evidence,'localOnly':True}).encode())
 if task=='challenge':assert result['decision'] in ['forward_inspection','forward_urgent','decline_identity','decline_instructions','decline_reason']
 else:assert result['claim'] and result['missing']
 print(task+' passed with '+result['model'],flush=True)

