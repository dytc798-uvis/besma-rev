"""Fixed 2026 scorebook refresh requests; no arbitrary paths or commands."""
from pathlib import Path
import json, sqlite3, time, uuid
from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field
from typing import Annotated
from app.core.auth import DbDep, get_current_user
from app.modules.users.models import User
Current=Annotated[User,Depends(get_current_user)]

router = APIRouter(prefix='/scorebook-sync')

def connection(root):
    db = sqlite3.connect(Path(root) / 'scorebook-sync-requests.sqlite3', timeout=15)
    db.row_factory = sqlite3.Row
    db.execute('CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY, request_key TEXT UNIQUE, user_id INTEGER, state TEXT, created REAL, updated REAL, lease TEXT, result TEXT)')
    db.commit()
    return db

def public(row):
    return {k:row[k] for k in ['id','state','created','updated','result']} if row else None

def enqueue(root, uid, key):
    with connection(root) as db:
        db.execute('BEGIN IMMEDIATE')
        row=db.execute('SELECT * FROM requests WHERE request_key=?',(key,)).fetchone()
        if row:
            if row['user_id']!=uid:raise HTTPException(409,'다시 눌러 주세요.')
            return public(row)
        db.execute("UPDATE requests SET state='FAILED',result='INTERRUPTED',updated=? WHERE state='RUNNING' AND updated<?",(time.time(),time.time()-600))
        row=db.execute("SELECT * FROM requests WHERE state IN ('QUEUED','RUNNING') ORDER BY created LIMIT 1").fetchone()
        if row:return public(row)
        job=uuid.uuid4().hex; now=time.time()
        db.execute('INSERT INTO requests VALUES (?,?,?,?,?,?,?,?)',(job,key,uid,'QUEUED',now,now,None,None))
        return public(db.execute('SELECT * FROM requests WHERE id=?',(job,)).fetchone())

def claim(root, allowed):
    with connection(root) as db:
        db.execute('BEGIN IMMEDIATE')
        row=db.execute("SELECT * FROM requests WHERE state='QUEUED' ORDER BY created LIMIT 1").fetchone()
        if not row:return None
        if not allowed(row['user_id']):
            db.execute("UPDATE requests SET state='FAILED',result='PERMISSION_CHANGED',updated=? WHERE id=?",(time.time(),row['id']))
            return None
        lease=uuid.uuid4().hex
        db.execute("UPDATE requests SET state='RUNNING',lease=?,updated=? WHERE id=?",(lease,time.time(),row['id']))
        return {'id':row['id'],'lease':lease}

RESULTS={'CURRENT','UPDATED','WORKBOOK_OPEN','NAS_UNAVAILABLE','SCORE_MISMATCH','EXCEL_CONFLICT','CHECK_REQUIRED','PROCESSING_FAILED'}

def finish(root, job, lease, result):
    if result not in RESULTS:raise ValueError('RESULT_INVALID')
    with connection(root) as db:
        cursor=db.execute("UPDATE requests SET state=?,result=?,updated=? WHERE id=? AND state='RUNNING' AND lease=?",('SUCCEEDED' if result in {'CURRENT','UPDATED'} else 'FAILED',result,time.time(),job,lease))
        if cursor.rowcount!=1:raise ValueError('LEASE_CHANGED')
        return public(db.execute('SELECT * FROM requests WHERE id=?',(job,)).fetchone())

def authorized(db,user):
    from .routes import enabled
    from app.modules.safety_features.team_schedule_routes import _member_or_403
    enabled(db,user)
    role=str(getattr(user.role,'value',user.role))
    if not user.is_active or role not in {'HQ_SAFE','HQ_SAFE_ADMIN','SUPER_ADMIN'}:raise HTTPException(403,'안전보건실 연동 권한을 확인해 주세요.')
    _member_or_403(db,user)

class Request(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True)
    request_key:str=Field(pattern=r'^[a-f0-9]{32}$')

@router.post('')
def request_sync(body:Request,db:DbDep,user:Current,response:Response):
    from .routes import store
    authorized(db,user);response.headers['Cache-Control']='private, no-store'
    return {'job':enqueue(store().root,user.id,body.request_key)}

@router.get('/{job_id}')
def request_status(job_id:str,db:DbDep,user:Current,response:Response):
    from .routes import store
    authorized(db,user);response.headers['Cache-Control']='private, no-store'
    if len(job_id)!=32 or any(c not in '0123456789abcdef'for c in job_id):raise HTTPException(404,'연동 요청을 찾을 수 없습니다.')
    with connection(store().root) as queue:
        queue.execute("UPDATE requests SET state='FAILED',result='INTERRUPTED',updated=? WHERE id=? AND state='RUNNING' AND updated<?",(time.time(),job_id,time.time()-600))
        row=queue.execute('SELECT * FROM requests WHERE id=?',(job_id,)).fetchone()
        if row is None:raise HTTPException(404,'연동 요청을 찾을 수 없습니다.')
        return {'job':public(row)}

def main():
    import sys
    from app.main import app
    from app.core.database import SessionLocal
    from app.modules.users.models import User
    from .routes import store
    raw=sys.stdin.buffer.read(4097)
    if len(raw)>4096:raise ValueError('REQUEST_TOO_LARGE')
    body=json.loads(raw)
    if body=={'action':'claim'}:
        with SessionLocal() as db:
            def allowed(uid):
                try:
                    user=db.get(User,uid)
                    if user is None:return False
                    authorized(db,user);return True
                except HTTPException:return False
            result={'job':claim(store().root,allowed)}
    elif set(body)=={'action','id','lease','result'} and body['action']=='finish':
        result={'job':finish(store().root,body['id'],body['lease'],body['result'])}
    else:raise ValueError('OPERATION_INVALID')
    print(json.dumps(result))
