import hashlib,json,pathlib,re,shutil,subprocess
W=pathlib.Path(__file__).parent
BASE=pathlib.Path(r'D:\JSI\work\budget-standard-20261202\publication')
D=W/'publication';O=D/'.vercel/output';S=O/'static'
NODE=r'C:\Program Files\nodejs\node.exe'
VC=r'C:\Users\user\AppData\Roaming\npm\node_modules\vercel\dist\index.js'
SCOPE='sangik-jungs-projects'; CURRENT='dpl_BevwDrQi6h8sgGJcMEToLrfgiH7a'
def vc(*args,cwd=BASE,as_bytes=False):
 p=subprocess.run([NODE,VC,*args,'--scope',SCOPE],cwd=cwd,capture_output=True,timeout=180)
 if p.returncode:raise RuntimeError(p.stderr.decode('utf8',errors='replace')[-600:])
 return p.stdout if as_bytes else json.loads(p.stdout)
def sha(b):return hashlib.sha256(b).hexdigest()
assert vc('api','/v4/aliases/www.besma.co.kr')['deploymentId']==CURRENT
flat={}
def flatten(data,prefix=''):
 for item in data:
  name=prefix+item['name']
  if item['type']=='directory':flatten(item.get('children',[]),name+'/')
  else:flat[name.removeprefix('src/.vercel/output/')]=item['uid']
flatten(vc('api','/v6/deployments/'+CURRENT+'/files'))
assert all(n.startswith('static/')or n=='config.json'for n in flat)
D.mkdir(exist_ok=True);(D/'.vercel').mkdir(exist_ok=True)
shutil.copy2(BASE/'.vercel/project.json',D/'.vercel/project.json')
for name,uid in flat.items():
 src=BASE/'.vercel/output'/name;raw=src.read_bytes()
 assert hashlib.sha1(raw).hexdigest()==uid,name
 dest=O/name;dest.parent.mkdir(parents=True,exist_ok=True)
 dest.write_bytes(raw)
def replace(text,needle,value):
 assert text.count(needle)==1,needle
 return text.replace(needle,value,1)
home=S/'company.html';space=S/'workspace.html'
def update_asset(page,stem,edit):
 html=page.read_text('utf8');old=re.search('/assets/'+stem+r'-[a-f0-9]{12}\.js',html).group()
 js=(S/old[1:]).read_text('utf8')
 code=edit(js)
 new='/assets/'+stem+'-'+sha(code.encode())[:12]+'.js'
 (S/new[1:]).write_bytes(code.encode())
 subprocess.run([NODE,'--check',str(S/new[1:])],check=True)
 page.write_bytes(replace(html,old,new).encode())
def edit_home(js):
 js=replace(js,"  async function refreshProgress(home){\n    const current=++seq;const month=home.date.slice(0,7);",
   """  const monthChoice=document.getElementById('home-monthly-month');
  async function refreshProgress(home){
    const current=++seq;const month=monthChoice.value||home.date.slice(0,7);""")
 js=replace(js,"Z('/workspace/home-progress')]);","Z('/workspace/home-progress'),Z('/monthly-collection/coverage?'+new URLSearchParams({month}))]);")
 js=replace(js,"      for(const item of value.categories||[])dl.append(make('dt',item.label),make('dd',item.count+'건'));",
   """      const coverage=results[2].status==='fulfilled'&&results[2].value.basis==='ACTIVE_SITE_COVERAGE'?results[2].value:null;
      const months=[...new Set([home.date.slice(0,7),month,...(coverage?.months||value.months||[])])].sort().reverse();
      monthChoice.replaceChildren(...months.map(key=>{const opt=make('option',key.replace('-','년 ')+'월');opt.value=key;return opt;}));
      monthChoice.value=month;monthChoice.hidden=false;
      monthChoice.onchange=()=>void refreshProgress(home);
      const byType=new Map((coverage?.categories||[]).map(entry=>[entry.key,entry]));
      for(const item of value.categories||[]){
        const count=byType.get(item.key),known=count&&Number.isFinite(count.rate)&&count.active_sites>0;
        const detail=known?count.rate.toLocaleString('ko-KR',{maximumFractionDigits:1})+'% ('+count.received_sites+'/'+count.active_sites+'곳)':item.count+'개 파일 · 취합률 미확인';
        dl.append(make('dt',item.label),make('dd',detail));
      }""")
 js=replace(js,"if(event.key==='besma_token'||event.key===null){seq++;document.getElementById('home-monthly-count')","if(event.key==='besma_token'||event.key===null){seq++;monthChoice.hidden=true;monthChoice.replaceChildren();document.getElementById('home-monthly-count')")
 return js
def edit_workspace(js):
 anchor='"/hq-safe/documents"]),F.permissions?.manage_government_forms'
 return replace(js,anchor,'"/hq-safe/documents"]),["HQ_SAFE","HQ_SAFE_ADMIN","SUPER_ADMIN"].includes(F.user.role)&&u.push(["전 현장 월간 취합","관급과 그 외 현장의 월간 문서 수신 현황","#collection"]),F.permissions?.manage_government_forms')
update_asset(home,'company-home',edit_home)
update_asset(space,'workspace',edit_workspace)
html=home.read_text('utf8')
html=replace(html,'<span class="progress-source">네이버웍스 드라이브 기준</span>',
 '<span class="progress-source">현재 운영 현장 중 수신 확인 비율</span><select id="home-monthly-month" aria-label="월간 문서 자료월" hidden></select>')
html=replace(html,'>문서 취합현황 열기</a>','>전 현장 문서 취합 보기</a>')
home.write_bytes(html.encode())
rows=[{'path':p.relative_to(O).as_posix(),'sha256':sha(p.read_bytes())}for p in O.rglob('*')if p.is_file()]
changes=[r['path']for r in rows if r['path']not in flat or hashlib.sha1((O/r['path']).read_bytes()).hexdigest()!=flat[r['path']]]
assert set(changes)=={'static/company.html','static/workspace.html',*(r for r in changes if r.startswith('static/assets/'))} and len(changes)==4,changes
(W/'web-build.json').write_text(json.dumps({'before':CURRENT,'after':rows,'changes':changes},indent=2),'utf8')
print('Verified preserved files:',len(rows)-len(changes),'Changed:',changes)
