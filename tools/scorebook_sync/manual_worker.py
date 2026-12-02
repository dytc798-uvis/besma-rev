"""Run the fixed scorebook sync once per authenticated button request."""
from pathlib import Path
import json,os,subprocess,sys
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'monthly_collection'))
from publish_server import verify,OPTIONS,HOST
FLAGS=getattr(subprocess,'CREATE_NO_WINDOW',0)

def transport(body):
    command="sudo -n -u besma env PYTHONDONTWRITEBYTECODE=1 /srv/besma/backend/.venv/bin/python -c \"import os,sys,subprocess,shlex;flags=dict(x.split('=',1)for x in shlex.split(subprocess.check_output(['systemctl','show','besma-backend.service','--property=Environment','--value'],text=True))if '='in x);names=['BESMA_HALF_YEAR_REVIEWS_ENABLED','BESMA_INSPECTION_REPORTS_ENABLED'];assert all(flags.get(n,'').lower()in ['1','true']for n in names);os.environ.update({n:flags[n]for n in names});os.chdir('/srv/besma/backend');sys.path.insert(0,'.');from app.modules.half_year_reviews.scorebook_jobs import main;main()\""
    p=subprocess.run(['ssh',*OPTIONS,HOST,command],input=json.dumps(body),capture_output=True,text=True,encoding='utf8',timeout=60,creationflags=FLAGS)
    if p.returncode:raise RuntimeError('CONNECTION_FAILED')
    return json.loads(p.stdout)

def execute():
    python=Path(sys.executable).with_name('python.exe')
    p=subprocess.run([str(python),'-B','-X','utf8',str(ROOT/'sync.py')],capture_output=True,text=True,encoding='utf8',timeout=240,creationflags=FLAGS)
    if not p.stdout.strip():return 'PROCESSING_FAILED'
    result=json.loads(p.stdout.strip().splitlines()[-1])
    if result.get('passed')and result.get('status')in {'CURRENT','UPDATED'}:return result['status']
    reason=result.get('reason','')
    for signal,code in [('WORKBOOK_OPEN','WORKBOOK_OPEN'),('WORKBOOK_UNAVAILABLE','NAS_UNAVAILABLE'),('CALCULATED_SCORE_MISMATCH','SCORE_MISMATCH'),('EXCEL_EDIT_CONFLICT','EXCEL_CONFLICT')]:
        if signal in reason:return code
    return 'CHECK_REQUIRED'

def once():
    os.environ['PATH']=r'C:\Program Files\Git\usr\bin;'+os.environ.get('PATH','')
    verify();job=transport({'action':'claim'})['job']
    if job is None:return
    try:result=execute()
    except Exception:result='PROCESSING_FAILED'
    transport({'action':'finish',**job,'result':result})

if __name__=='__main__':
    try:once()
    except Exception:sys.exit(1)
