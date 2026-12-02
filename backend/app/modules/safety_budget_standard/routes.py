from pathlib import Path
from typing import Annotated
from urllib.parse import quote
import hashlib,json,re
from fastapi import APIRouter,Depends,HTTPException
from fastapi.responses import JSONResponse,FileResponse
from app.core.auth import DbDep,get_current_user
from app.config.settings import settings
from app.modules.users.models import User

router=APIRouter(prefix='/safety-budget',tags=['safety-budget'])
Current=Annotated[User,Depends(get_current_user)]
HEADERS={'Cache-Control':'private, no-store','Vary':'Authorization','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
def root():return Path(settings.storage_root).parent/'safety-budget-private'
def check_user(user,member):
 role=str(getattr(user.role,'value',user.role))
 if not user.is_active or user.ui_type!='HQ_SAFE' or getattr(user,'site_id',None)is not None or role not in {'HQ_SAFE','HQ_SAFE_ADMIN','SUPER_ADMIN','ACCIDENT_ADMIN'} or member is None or not member.can_read:raise HTTPException(403,'안전보건실 계정으로 이용해 주세요.')
def allowed(db,user):
 from app.modules.safety_features.team_schedule_access import find_team_schedule_member
 check_user(user,find_team_schedule_member(db,user.id))
def load():
 try:
  data=json.loads((root()/'snapshot.json').read_text(encoding='utf-8'))
  if data.get('schema')!=1 or not isinstance(data.get('periods'),list):raise ValueError()
  return data
 except (OSError,ValueError,TypeError):raise HTTPException(503,'예산 원본 자료를 확인하고 있습니다.')
@router.get('/standard')
def view(db:DbDep,user:Current):
 allowed(db,user);data=load()
 return JSONResponse({**data,'documents':[{k:v for k,v in d.items()if k!='object'}for d in data['documents']]},headers=HEADERS)
@router.get('/documents/{document_id}/file')
def file(document_id:str,db:DbDep,user:Current):
 allowed(db,user);data=load();doc=next((d for d in data['documents']if d['id']==document_id),None)
 if not doc:raise HTTPException(404,'예산 자료를 찾을 수 없습니다.')
 if not re.fullmatch(r'[a-f0-9]{64}\.xlsx',doc.get('object','')):raise HTTPException(409,'원본 파일을 확인해 주세요.')
 path=root()/'objects'/doc['object']
 if not path.is_file()or path.is_symlink()or path.stat().st_size!=doc['size']or hashlib.sha256(path.read_bytes()).hexdigest()!=doc['sha256']:raise HTTPException(409,'원본 파일이 변경되어 다시 확인하고 있습니다.')
 return FileResponse(path,media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',headers={**HEADERS,'Content-Disposition':"attachment; filename*=UTF-8''"+quote(doc['name'])})
