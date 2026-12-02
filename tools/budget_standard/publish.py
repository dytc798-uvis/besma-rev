"""Publish registered NAS budget sources, manually or within the approved night window."""
from pathlib import Path
from datetime import datetime,timezone,timedelta
import json,sys,subprocess,os,tarfile,uuid,hashlib,shutil
from snapshot import prepare
sys.path.insert(0,r'D:\JSI\safety-workbench\tools\monthly_collection')
from publish_server import verify,OPTIONS,HOST
STATE=Path(r'D:\JSI\safety-workbench\data\budget-standard')
def remote(code):
 r=subprocess.run(['ssh',*OPTIONS,HOST,'sudo -n python3 -'],input=code,text=True,encoding='utf-8',capture_output=True,timeout=90,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
 if r.returncode:raise RuntimeError('Budget publication failed: '+'\n'.join(r.stderr.splitlines()[-3:]))
 return json.loads(r.stdout)
def publish(package):
 package=Path(package);data=json.loads((package/'snapshot.json').read_text('utf8'));verify()
 for doc in data['documents']:
  p=package/'objects'/doc['object'];assert hashlib.sha256(p.read_bytes()).hexdigest()==doc['sha256']
 archive=package/'publication.tar.gz'
 with tarfile.open(archive,'w:gz')as tar:
  tar.add(package/'snapshot.json',arcname='snapshot.json')
  for doc in data['documents']:tar.add(package/'objects'/doc['object'],arcname='objects/'+doc['object'])
 stage='/tmp/budget-standard-'+uuid.uuid4().hex
 remote("from pathlib import Path\nimport os,pwd,json\np=Path("+repr(stage)+");p.mkdir(mode=0o700);u=pwd.getpwnam('besma-admin');os.chown(p,u.pw_uid,u.pw_gid);print(json.dumps({'ready':True}))")
 r=subprocess.run(['scp',*OPTIONS,str(archive),HOST+':'+stage+'/bundle.tar.gz'],capture_output=True,text=True,encoding='utf8',timeout=90,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0));assert r.returncode==0,'BUDGET_TRANSFER_FAILED'
 result=remote("STAGE="+repr(stage)+"\n"+SERVER_PUBLISH)
 archive.unlink();return result
SERVER_PUBLISH=r'''
from pathlib import Path
import json,tarfile,hashlib,os,pwd,tempfile,fcntl,datetime,shutil
stage=Path(STAGE);assert stage.parent==Path('/tmp')and stage.name.startswith('budget-standard-')
root=Path('/srv/besma/safety-budget-private');assert not root.is_symlink();root.mkdir(mode=0o750,exist_ok=True);owner=pwd.getpwnam('besma');os.chown(root,owner.pw_uid,owner.pw_gid);root.chmod(0o750)
with tarfile.open(stage/'bundle.tar.gz')as tar:
 members=tar.getmembers();assert len({m.name for m in members})==len(members)and all(m.isfile()and not m.issym()and not m.islnk()for m in members)
 raw=tar.extractfile('snapshot.json').read();data=json.loads(raw);assert data['schema']==1 and data['year']==2026 and len(data['periods'])==12
 expected={'snapshot.json'}|{'objects/'+d['object']for d in data['documents']};assert {m.name for m in members}==expected
 blobs={}
 for d in data['documents']:
  assert len(d['sha256'])==64 and d['object']==d['sha256']+'.xlsx'
  body=tar.extractfile('objects/'+d['object']).read();assert len(body)==d['size']and hashlib.sha256(body).hexdigest()==d['sha256'];blobs[d['object']]=body
def write(p,body):
 assert not p.is_symlink();fd,name=tempfile.mkstemp(prefix='.publish-',dir=p.parent)
 try:
  with os.fdopen(fd,'wb')as f:f.write(body);f.flush();os.fsync(f.fileno())
  os.chown(name,owner.pw_uid,owner.pw_gid);os.chmod(name,0o640);os.replace(name,p)
 finally:
  if os.path.exists(name):os.unlink(name)
with (root/'publish.lock').open('a+b')as lock:
 os.chown(lock.name,owner.pw_uid,owner.pw_gid);os.chmod(lock.name,0o640);fcntl.flock(lock,fcntl.LOCK_EX)
 objects=root/'objects';objects.mkdir(mode=0o750,exist_ok=True);os.chown(objects,owner.pw_uid,owner.pw_gid)
 for name,body in blobs.items():
  p=objects/name
  if p.exists():assert not p.is_symlink()and hashlib.sha256(p.read_bytes()).hexdigest()==name[:-5]
  else:write(p,body)
 current=root/'snapshot.json';changed=True
 if current.exists():
  old=current.read_bytes();a=json.loads(old);b=dict(data);a.pop('checked_at',None);b.pop('checked_at',None);changed=a!=b
  if changed:
   versions=root/'versions';versions.mkdir(mode=0o750,exist_ok=True);os.chown(versions,owner.pw_uid,owner.pw_gid);backup=versions/(hashlib.sha256(old).hexdigest()+'.json')
   if not backup.exists():write(backup,old)
 write(current,raw)
assert hashlib.sha256(current.read_bytes()).hexdigest()==hashlib.sha256(raw).hexdigest()
shutil.rmtree(stage)
print(json.dumps({'passed':True,'changed':changed,'documents':len(data['documents']),'year':data['year'],'checked_at':data['checked_at'],'sha256':hashlib.sha256(raw).hexdigest(),'mode':oct(current.stat().st_mode&0o777),'service_owner':current.stat().st_uid==owner.pw_uid}))
'''
def main():
 if sys.stdout is not None:sys.stdout.reconfigure(encoding='utf8')
 os.environ['PATH']=r'C:\Program Files\Git\usr\bin;'+os.environ['PATH'];STATE.mkdir(parents=True,exist_ok=True)
 hour=datetime.now(timezone(timedelta(hours=9))).hour
 if '--scheduled'in sys.argv and not(hour>=23 or hour<2):
  print('Outside approved night window; no NAS read or publication');return
 package=STATE/'pending';package.mkdir(exist_ok=True)
 try:
  prepare(package);result=publish(package)
  shutil.copy2(package/'registry.json',STATE/'registry.json')
  shutil.copy2(package/'snapshot.json',STATE/'last-snapshot.json')
  # Only consumed copies in the exact local staging directory are removed.
  assert package.resolve()==(STATE/'pending').resolve()
  for p in (package/'objects').iterdir():
   if p.is_file()and p.suffix=='.xlsx'and len(p.stem)==64:p.unlink()
  (package/'snapshot.json').unlink();(package/'registry.json').unlink()
  result['state']='CURRENT';(STATE/'status.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8');print(json.dumps(result))
 except Exception as e:
  (STATE/'status.json').write_text(json.dumps({'state':'RETRY_REQUIRED','at':datetime.now().astimezone().isoformat(),'error':str(e)[:500]},ensure_ascii=False,indent=2),encoding='utf8');raise
if __name__=='__main__':main()
