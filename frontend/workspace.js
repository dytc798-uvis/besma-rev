import {mountDocumentMaterials} from '/assets/document-materials.js';
import {mountFunctionalWorkspace} from '/assets/functional-workspace.js';
import {createHQSiteCorrectionEditor} from '/assets/site-correction-access.js';
import {receiveVerifiedFile} from '/assets/request-file-download.js';
import {siteChatLink} from '/assets/chat-context.js';
import {mountWorkerOpinions} from '/assets/worker-opinions.js';
import {bindNaverDirections} from '/assets/naver-directions.js';
import {mountSiteNotes} from '/assets/site-notes.js';
import {signingEntry} from '/assets/workspace-return.js';
import {createMissingInfoEditor} from '/assets/site-missing-info.js';
import {resolveCustomer,customerPolicyMatches,siteCustomerName} from '/assets/customer-policy.js';
const API='https://api.besma.co.kr',token=localStorage.getItem('besma_token');
const $=id=>document.getElementById(id),N=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
let generation=0,context=null,cache={},blobUrls=[],toastTimer;
const VIEW_KEY='besma-workspace-view-v1';let viewOwner='',fileTransfer=null;const fileUrls=new Set();
const viewReady=token&&crypto.subtle?crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)).then(b=>{viewOwner=Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');}).catch(()=>{}):Promise.resolve();
function readView(key){try{const v=JSON.parse(sessionStorage.getItem(VIEW_KEY)||'null');return v?.owner===viewOwner&&Date.now()-v.at>=0&&Date.now()-v.at<14400000&&v[key]&&typeof v[key]==='object'&&!Array.isArray(v[key])?v[key]:{};}catch{return {};}}
function saveView(key,value){if(!viewOwner||localStorage.getItem('besma_token')!==token)return;try{const old=JSON.parse(sessionStorage.getItem(VIEW_KEY)||'null'),v=old?.owner===viewOwner?old:{};v.owner=viewOwner;v.at=Date.now();v[key]=value;sessionStorage.setItem(VIEW_KEY,JSON.stringify(v));}catch{}}
function forgetView(){sessionStorage.removeItem(VIEW_KEY);fileTransfer?.abort();fileTransfer=null;for(const url of fileUrls)URL.revokeObjectURL(url);fileUrls.clear();}
async function receiveForm(item,g,control){
 guard();if(fileTransfer){tell('현재 자료를 받은 뒤 다시 눌러 주세요.');return;}if(!item.path?.startsWith('base/')||item.path.length>1600||/[\\\u0000-\u001f]/.test(item.path)||item.path.split('/').some(p=>p==='..'))throw Error('자료의 원본 경로를 확인해 주세요.');
 const controller=new AbortController();fileTransfer=controller;const timeout=setTimeout(()=>controller.abort(),60000),current=()=>g===generation&&localStorage.getItem('besma_token')===token;control.disabled=true;control.textContent='받는 중';
 try{const response=await fetch(API+'/document-explorer/file?'+new URLSearchParams({relative_path:item.path,disposition:'attachment'}),{headers:{Authorization:'Bearer '+token},credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal});guard();if(!current())return;if(!response.ok)throw Error(response.status===403?'이 자료의 다운로드 권한이 없습니다.':response.status===401?'로그인을 확인해 주세요.':response.status===404?'원본 자료가 변경되었거나 없습니다. 목록을 새로고침해 주세요.':'자료를 받지 못했습니다. 다시 시도해 주세요.');const limit=64*1024*1024;if(Number(response.headers.get('Content-Length'))>limit)throw Error('64MB를 넘는 자료는 문서탐색에서 받아 주세요.');const reader=response.body.getReader(),parts=[];let total=0;for(;;){const {value,done}=await reader.read();if(done)break;total+=value.length;if(total>limit){await reader.cancel();throw Error('64MB를 넘는 자료는 문서탐색에서 받아 주세요.');}if(!current()){await reader.cancel();return;}parts.push(value);}if(!current())return;const blob=new Blob(parts,{type:response.headers.get('Content-Type')||'application/octet-stream'}),url=URL.createObjectURL(blob),a=N('a');fileUrls.add(url);a.href=url;a.download=item.name.replace(/[\\/:*?"<>|]/g,'_').slice(0,180);document.body.append(a);a.click();a.remove();setTimeout(()=>{URL.revokeObjectURL(url);fileUrls.delete(url);},60000);tell('자료를 받았습니다.');
 }catch(e){if(current())tell(e.name==='AbortError'?'자료 받기를 중단했습니다. 다시 시도해 주세요.':e.message);}finally{clearTimeout(timeout);if(fileTransfer===controller)fileTransfer=null;control.disabled=false;control.textContent='받기';}
}
const names={functional:'기능인인정제',duties:'업무분장',risks:'위험성평가 DB',forms:'문서·자료 찾기',sites:'현장 정보 검색',contractors:'고객사 안전기준',government:'관급공사 현장 소통',guide:'사용설명서',voice:'근로자의견청취',requests:'베스마채팅',weekly:'주간회의록',settings:'설정',collection:'취합현황',feedback:'현장 피드백',budget:'안전예산'};
const descriptions={functional:'기능·안전 평가부터 검토·승인, 포상과 제재까지 한곳에서 확인합니다.',duties:'업무로 찾고, 담당자에게 바로 연결하세요.',risks:'표준작업별 위험요인과 감소대책, 신고가 확인된 사고사례를 함께 확인합니다.',forms:'등록 양식과 NAS 자료를 찾고, 출처 확인과 채팅으로 이어 씁니다.',sites:'담당 현장을 먼저 확인하고, 지도와 전화로 바로 연결합니다.',contractors:'고객사별 평가 항목과 제재·지원 기준을 확인합니다.',government:'현재 운영 중인 관급 현장의 서류 취합과 현장 소통을 연결합니다.',guide:'화면을 보며 필요한 업무 순서를 확인하세요.',voice:'근로자 의견의 접수·조치 상태를 확인합니다.',weekly:'이번 주 실적을 모아 주간회의록에 옮깁니다.',settings:'계정과 기존 업무 설정을 확인합니다.',requests:'질문하거나 필요한 자료를 요청하세요.',collection:'현장에서 올린 월간자료의 수신·저장 현황을 확인합니다.',feedback:'현장별 보완사항과 안내자료를 확인하고 실제 안내·전달·후속 활동을 기록합니다.',budget:'NAS 표준 사용실적과 월별실적표를 확인합니다.'};
function tell(s){clearTimeout(toastTimer);$('toast').textContent=s;toastTimer=setTimeout(()=>$('toast').textContent='',4000);}
function B(text,fn,cls=''){const b=N('button',text,cls);b.type='button';b.onclick=()=>Promise.resolve().then(fn).catch(e=>tell(e.message));return b;}
function A(label,href,cls=''){const a=N('a',label,cls);a.href=href;return a;}
function guard(){if(!token||localStorage.getItem('besma_token')!==token)throw Error('로그인이 변경되었습니다. 다시 로그인해 주세요.');}
async function api(path,options={}){guard();const r=await fetch(API+path,{...options,cache:'no-store',headers:{Authorization:'Bearer '+token,...(options.body&&!(options.body instanceof FormData)?{'Content-Type':'application/json'}:{}),...options.headers}});guard();if(!r.ok){if(r.status===403)cache={};if(r.status===401){cache={};$('content').replaceChildren(N('p',r.status===403?'본사 계정의 접근 권한을 확인해 주세요.':'로그인이 만료되었습니다.','error'),A('로그인','/login','button'));}throw Object.assign(Error(r.status===409?'다른 사용자가 먼저 수정했습니다. 목록을 새로고침한 뒤 확인해 주세요.':r.status===403?'이 업무의 접근 권한이 없습니다.':r.status===401?'로그인이 필요합니다.':'자료를 불러오지 못했습니다. 다시 시도해 주세요.'),{status:r.status});}return r.json();}
function section(){const key=location.hash.slice(1).split('/')[0].split('?')[0];return names[key]?key:'functional';}
function heading(key){const h=N('header',null,'heading'),left=N('div');left.append(N('p','BESMA / '+String(key==='budget'?17:key==='collection'?15:key==='settings'?14:key==='weekly'?13:key==='requests'?12:Object.keys(names).indexOf(key)+1).padStart(2,'0'),'eyebrow'),N('h1',names[key]),N('p',descriptions[key]));h.append(left,A('사용설명 ↗','#guide/'+key,'help-link'));return h;}
function links(items){const nav=N('nav',null,'section-links');for(const [title,desc,href]of items){const a=A('',href,'section-link'),copy=N('span');copy.append(N('strong',title),N('small',desc));a.append(copy,N('em','↗'));nav.append(a);}return nav;}
function search(placeholder,fn){const i=N('input');i.type='search';i.placeholder=placeholder;i.setAttribute('aria-label',placeholder);let timer;i.oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>fn(i.value.trim()),180);};return i;}
function panel(title){const p=N('section',null,'panel');if(title)p.append(N('h2',title));return p;}
const stepData={
 functional:['평가·등급 조회에서 기존 기능·안전 등급을 확인합니다.','검토·승인은 기존 본인 권한과 결재 순서에 따라 진행합니다.','포상·제재는 해당 하위메뉴에서 근거와 처리 상태를 확인합니다.'],
 duties:['업무명·이름·직급으로 검색하거나 부서를 선택합니다.','주업무를 먼저 확인하고 비상대비업무와 대체담당을 확인합니다.','사무실 직통번호를 누르면 휴대전화의 전화 앱으로 연결됩니다.'],
 risks:['작업명이나 위험요인을 입력하고 표준작업을 선택합니다.','위험요인과 표준 감소대책을 함께 확인합니다.','사고사례 번호를 펼쳐 신고가 확인된 사고내용과 재발방지대책을 봅니다.'],
 forms:['문서명이나 업무 키워드를 입력합니다.','등록된 양식·법령 목록을 검색합니다.','받기를 눌러 원본 파일을 받습니다.'],
 sites:['즐겨찾기에서 담당 현장을 확인하거나 전체 현장을 검색합니다.','상세에서 주소·담당자·도급사를 확인합니다.','지도는 찾아가기, 전화번호는 전화 걸기, 별표는 개인 즐겨찾기를 설정합니다.','고객사 안전기준 바로가기로 해당 회사의 평가·제재 자료를 확인합니다.'],
 contractors:['고객사를 선택하거나 평가·제재·포상 키워드로 검색합니다.','자료 제목과 기준일을 확인하고 해당 원문을 펼칩니다.','현장별 실제 평가결과와 비교해 미흡 항목을 관리합니다.'],
 voice:['관리자는 근로자 의견의 접수·조치 상태를 확인합니다.','접수·조치 조회에서 허용된 현장과 기간을 선택합니다.','기존 관리대장에서 접수·조치 및 검토 이력을 확인합니다.'],
 guide:['사용할 메뉴를 선택하면 화면 예시와 업무 순서를 확인할 수 있습니다.','각 업무 화면 오른쪽의 사용설명을 누르면 해당 메뉴 안내로 연결됩니다.','해당 업무로 이동을 누르면 업무 화면으로 돌아갑니다.'],
 government:['취합에서 현장별 제출·검토 현황을 확인합니다.','소통에서 해당 관급 현장을 선택해 요청과 답변을 확인합니다.','현장과 문서의 적용 범위를 확인한 뒤 기존 권한에 따라 처리합니다.']};
async function drawGuide(host){const target=location.hash.slice(1).split('/')[1];if(!target||!stepData[target]){const grid=N('div',null,'guide-grid');for(const key of Object.keys(stepData)){const a=A('','#guide/'+key);a.append(N('strong',names[key]),N('span','화면과 업무 순서 보기 →','muted small'));grid.append(a);}host.append(grid);return;}const p=panel(names[target]+' 사용방법'),ol=N('ol',null,'guide-steps');for(const step of stepData[target])ol.append(N('li',step));p.append(ol);const img=N('img',null,'guide-image');img.src='/workspace-assets/guide-'+target+'.png';img.alt=names[target]+' 업무 화면 예시';img.loading='lazy';img.onerror=()=>img.remove();p.append(img,A('해당 업무로 이동','#'+target,'button primary'));host.append(p);}
function groupDutyPeople(rows,assignments){
 const people=new Map(),teams=new Map((assignments||[]).map(item=>[item.name,item.teams]));
 for(const row of rows){const key=row.department+'\0'+row.name+'\0'+row.rank;let person=people.get(key);if(!person){person={key,department:row.department,name:row.name,rank:row.rank,phones:[],main:[],emergency:[],teams:row.department==='안전보건실'?teams.get(row.name)||[]:[]};people.set(key,person);}if(row.phone&&!person.phones.includes(row.phone))person.phones.push(row.phone);person[row.kind==='emergency'?'emergency':'main'].push(row);}
 return Array.from(people.values());
}
function dutyOrganizationPanel(g,people,onSelect){
 const element=N('aside',null,'duty-organization'),title=N('h2','조직도'),tabs=N('div',null,'duty-chart-tabs'),tools=N('div',null,'duty-chart-tools'),viewport=N('div',null,'duty-chart-viewport'),stage=N('div',null,'duty-chart-stage'),image=N('img'),hotspots=N('div',null,'duty-chart-hotspots'),status=N('p','조직도를 확인하고 있습니다.','duty-chart-status'),info=N('div',null,'duty-chart-person-info');
 viewport.setAttribute('aria-label','조직도 확대 보기');viewport.tabIndex=0;info.setAttribute('aria-live','polite');image.draggable=false;image.hidden=true;stage.hidden=true;stage.append(image,hotspots);viewport.append(stage,status);element.append(title,tabs,N('p','인물을 누르면 업무분장을 봅니다. 휠·두 손가락으로 확대할 수 있습니다.','duty-chart-hint'),tools,viewport,info);viewport.append(info);
 let kind='',request=0,controller=null,url=null,ready=false,scale=1,x=0,y=0;const pointers=new Map();let tap=null;
 const current=()=>g===generation&&localStorage.getItem('besma_token')===token;
 function paint(){stage.style.transform=`translate(${x}px,${y}px) scale(${scale})`;}
 function zoom(next,cx=viewport.clientWidth/2,cy=viewport.clientHeight/2){if(!ready||!current())return;next=Math.min(6,Math.max(.05,next));const ratio=next/scale;x=cx-(cx-x)*ratio;y=cy-(cy-y)*ratio;scale=next;paint();}
 function fit(){if(!ready||!current())return;const w=viewport.clientWidth||320,h=viewport.clientHeight||400;scale=Math.min(w/image.naturalWidth,h/image.naturalHeight,1);x=(w-image.naturalWidth*scale)/2;y=(h-image.naturalHeight*scale)/2;paint();}
 function release(){if(url){URL.revokeObjectURL(url);const index=blobUrls.indexOf(url);if(index>=0)blobUrls.splice(index,1);url=null;}}
 function personLabel(item){return Array.from(new Set([item.department,item.rank||item.position,item.name].filter(Boolean))).join(' ');}
 function showPerson(item,person){if(!current())return;info.replaceChildren(N('strong',personLabel(item)));if(item.site_name)info.append(N('span',item.site_name));if(!person){info.append(N('span','업무분장 미등록'));return;}info.append(N('span',person.main.slice(0,2).map(row=>row.task).join(' · ')));if(person.main.some(row=>row.temporary))info.append(N('small','주업무 담당 확인 필요'));}
 function addPeople(meta){
  hotspots.replaceChildren();for(const item of meta.people||[]){const box=item.hitbox;if(!box||!['x','y','w','h'].every(k=>Number.isFinite(box[k]))||box.x<0||box.y<0||box.w<=0||box.h<=0||box.x+box.w>1.000001||box.y+box.h>1.000001)continue;const key=item.match_key,person=key?people.find(p=>p.department===key.department&&p.rank===key.rank&&p.name===key.name):null,button=N('button',null,'duty-chart-hotspot');button.type='button';button.dataset.occurrence=item.id;button.style.left=box.x*100+'%';button.style.top=box.y*100+'%';button.style.width=box.w*100+'%';button.style.height=box.h*100+'%';button.setAttribute('aria-label',personLabel(item)+' '+(person?'업무분장 보기':'업무분장 미등록'));button.onpointerenter=()=>showPerson(item,person);button.onfocus=()=>showPerson(item,person);button.onclick=event=>{if(event.detail===0)activate();};function activate(){if(!current())return;showPerson(item,person);if(person)onSelect(person);}button.dutyActivate=activate;hotspots.append(button);}
 }
 const company=B('회사',()=>setKind('company')),safety=B('안전보건실',()=>setKind('safety'));tabs.append(company,safety);tools.append(B('확대',()=>zoom(scale*1.25)),B('축소',()=>zoom(scale/1.25)),B('맞춤',fit));
 viewport.addEventListener('wheel',event=>{if(!ready||!current())return;tap=null;event.preventDefault();const bounds=viewport.getBoundingClientRect();zoom(scale*Math.exp(-event.deltaY*.0015),event.clientX-bounds.left,event.clientY-bounds.top);},{passive:false});
 const point=event=>{const bounds=viewport.getBoundingClientRect();return{x:event.clientX-bounds.left,y:event.clientY-bounds.top};};
 viewport.addEventListener('pointerdown',event=>{if(!ready||!current()||pointers.size>=2||event.button>0)return;const p=point(event);pointers.set(event.pointerId,p);tap=pointers.size===1?{id:event.pointerId,start:p,button:event.target.closest?.('.duty-chart-hotspot')}:null;tap?.button?.focus({preventScroll:true});viewport.setPointerCapture(event.pointerId);event.preventDefault();});
 viewport.addEventListener('pointermove',event=>{if(!ready||!current()||!pointers.has(event.pointerId))return;const before=Array.from(pointers.values()),old=pointers.get(event.pointerId),next=point(event);pointers.set(event.pointerId,next);if(tap&&Math.hypot(next.x-tap.start.x,next.y-tap.start.y)>6)tap=null;if(pointers.size===1){x+=next.x-old.x;y+=next.y-old.y;paint();}else{tap=null;const after=Array.from(pointers.values()),distance=points=>Math.hypot(points[1].x-points[0].x,points[1].y-points[0].y),previous=distance(before);if(previous>0){const center=points=>({x:(points[0].x+points[1].x)/2,y:(points[0].y+points[1].y)/2}),a=center(before),b=center(after);zoom(scale*distance(after)/previous,a.x,a.y);x+=b.x-a.x;y+=b.y-a.y;paint();}}event.preventDefault();});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])viewport.addEventListener(type,event=>{const activate=type==='pointerup'&&tap?.id===event.pointerId?tap.button:null;tap=null;pointers.delete(event.pointerId);if(viewport.hasPointerCapture(event.pointerId))viewport.releasePointerCapture(event.pointerId);if(current())activate?.dutyActivate();});
 async function setKind(next){
  if(!current()||!['company','safety'].includes(next)||kind===next)return;kind=next;company.setAttribute('aria-pressed',String(kind==='company'));safety.setAttribute('aria-pressed',String(kind==='safety'));const epoch=++request;controller?.abort();controller=new AbortController();pointers.clear();tap=null;hotspots.replaceChildren();info.replaceChildren();release();ready=false;image.hidden=true;stage.hidden=true;viewport.classList.remove('ready');status.hidden=false;status.textContent='조직도를 불러오는 중입니다.';
  try{guard();const response=await fetch(API+workspaceEndpoint('organization-chart')+'/'+kind,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:controller.signal});guard();if(!current()||epoch!==request)return;if(!response.ok||response.headers.get('Content-Type')?.split(';')[0].trim()!=='image/png')throw Error('unavailable');const blob=await response.blob();if(!current()||epoch!==request)return;if(!blob.size||blob.size>16*1024*1024)throw Error('unavailable');url=URL.createObjectURL(blob);blobUrls.push(url);image.alt=kind==='safety'?'안전보건실 조직도':'부현전기 전체 조직도';image.onload=()=>{if(!current()||epoch!==request)return;ready=true;image.hidden=false;stage.hidden=false;stage.style.width=image.naturalWidth+'px';stage.style.height=image.naturalHeight+'px';status.hidden=true;viewport.classList.add('ready');fit();};image.onerror=()=>{if(!current()||epoch!==request)return;release();image.hidden=true;stage.hidden=true;status.hidden=false;status.textContent='조직도를 확인하고 있습니다.';};image.src=url;
   try{const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('');const metadata=await fetch(API+workspaceEndpoint('organization-chart')+'/'+kind+'/people',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:controller.signal});guard();if(!current()||epoch!==request||!metadata.ok)return;const meta=await metadata.json();if(current()&&epoch===request&&meta.kind===kind&&meta.image_sha256===digest)addPeople(meta);}catch{}
  }catch{if(current()&&epoch===request){status.textContent='조직도를 확인하고 있습니다.';status.hidden=false;}}
 }
 return{element,setKind};
}

async function drawDuties(host,g){
 const data=cache.duties??=await api(workspaceEndpoint('duties'));if(g!==generation)return;
 const people=groupDutyPeople(data.items,data.site_assignments),tools=N('div',null,'tools duty-search-sticky'),dept=N('select'),layout=N('div',null,'duties-layout'),org=dutyOrganizationPanel(g,people,revealPerson),right=N('section',null,'duty-people-pane'),list=N('div',null,'duty-people'),note=N('div',null,'results-note');
 dept.setAttribute('aria-label','부서 선택');for(const name of ['전체 부서','재무회계팀','예산견적팀','안전보건실']){const option=N('option',name);option.value=name;dept.append(option);}let q='',selectedKey='';const query=search('업무 · 이름 · 직급 검색',value=>{q=value;draw();});tools.append(query);const filters=N('div',null,'tools duty-department-filter');filters.append(dept);host.classList.add('duty-workspace');right.append(note,list);layout.append(org.element,right);host.append(tools,filters,layout);const source=N('details',null,'duty-source');source.append(N('summary','안내 기준'),N('p',data.source));host.append(source);
 function draw(){
  const words=q.split(/\s+/).filter(Boolean),visible=people.filter(person=>(dept.value==='전체 부서'||person.department===dept.value)&&words.every(word=>(person.department+' '+person.name+' '+person.rank+' '+person.phones.join(' ')+' '+person.teams.map(team=>team+'팀').join(' ')+' '+person.main.concat(person.emergency).map(row=>row.task+' '+row.description+' '+row.keywords).join(' ')).includes(word)));
  note.textContent='담당자 '+visible.length+'명';list.replaceChildren();let previousDepartment='';
  for(const person of visible){
   if(previousDepartment!==person.department){list.append(N('h2',person.department,'duty-department'));previousDepartment=person.department;}
   const card=N('article',null,'duty-person');card.dataset.person=person.name;card.dataset.department=person.department;card.dataset.rank=person.rank;card.dataset.personKey=person.key;card.tabIndex=-1;if(person.key===selectedKey)card.classList.add('selected');const heading=N('header',null,'duty-person-heading'),identity=N('h3');identity.append(N('span',person.rank,'duty-rank'),N('strong',person.name));const phones=N('div',null,'duty-phones');for(const phone of person.phones){const link=A(phone,'tel:'+phone.replace(/\D/g,''));link.setAttribute('aria-label',person.name+' 사무실 직통번호 '+phone);phones.append(link);}if(!person.phones.length)phones.append(N('span','번호 확인 필요','muted'));heading.append(identity,phones);card.append(heading);
   if(person.department==='안전보건실'&&person.name==='정상익')card.append(N('div','사고 발생 연락','duty-accident-contact'));
   if(person.teams.length)card.append(N('div',person.teams.join('·')+'팀 현장 담당','duty-site-teams'));
   const main=N('div',null,'duty-main');
   if(person.department==='재무회계팀'){
    const categories=new Map();for(const row of person.main){const category=row.description.replace(/ 업무$/,'');if(!categories.has(category))categories.set(category,[]);categories.get(category).push(row.task);}for(const [category,tasks]of categories){const line=N('div',null,'duty-main-group');line.append(N('b',category+' '),N('span',tasks.join(' · ')));main.append(line);}
   }else{main.append(N('p',person.main.slice(0,2).map(row=>row.task).join(' · ')));if(person.main.some(row=>row.temporary))main.append(N('small','주업무 담당 확인 필요','duty-confirmation'));}
   card.append(main);
   if(person.emergency.length)card.append(N('p','(비상 시: '+Array.from(new Set(person.emergency.map(row=>row.task))).join(' · ')+')','duty-emergency'));
   const backups=[...new Set(person.main.concat(person.emergency).flatMap(row=>row.backups||[]))];if(backups.length)card.append(N('p','대체담당 '+backups.join(', '),'duty-backups small muted'));
   const details=N('details',null,'duty-detail');details.append(N('summary','업무 전체'));const mainList=N('div');for(const row of person.main){const item=N('div',null,'duty-original-task');item.append(N('strong',row.task),N('p',row.description));mainList.append(item);}details.append(mainList);if(person.emergency.length){const emergency=N('div',null,'duty-emergency-detail');emergency.append(N('h4','비상업무'));for(const row of person.emergency){emergency.append(N('strong',row.task),N('p',row.description));}details.append(emergency);}card.append(details);list.append(card);
  }
  if(!visible.length)list.append(N('p',dept.value==='예산견적팀'?'담당 업무를 확인하고 있습니다.':'검색 결과가 없습니다.','empty'));
 }
 function revealPerson(person){
  if(g!==generation||localStorage.getItem('besma_token')!==token||!people.includes(person))return;
  selectedKey=person.key;q='';query.value='';dept.value='전체 부서';draw();const card=Array.from(list.children).find(item=>item.dataset.personKey===person.key);if(!card)return;card.querySelector('.duty-detail').open=true;card.focus({preventScroll:true});card.scrollIntoView({block:'start',behavior:'smooth'});
 }
 dept.onchange=()=>{draw();void org.setKind(dept.value==='안전보건실'?'safety':'company');};draw();void org.setKind('company');
}

async function drawRisks(host,g){let q='',work='',offset=0;const tools=N('div',null,'tools'),sel=N('select');sel.setAttribute('aria-label','표준작업 선택');tools.append(search('배관 · 감전 · 추락 등 위험요인 검색',v=>{q=v;offset=0;load();}),sel);const note=N('div',null,'results-note'),rows=N('div'),paging=N('div',null,'paging');host.append(tools,note,rows,paging);let request=0;sel.onchange=()=>{work=sel.value;offset=0;load();};async function load(){const current=++request;try{const d=await api(workspaceEndpoint('risks')+'?'+new URLSearchParams({q,work,offset:String(offset),limit:'30'}));if(g!==generation||current!==request)return;if(!sel.options.length){sel.append(N('option','전체 표준작업'));sel.options[0].value='';for(const w of d.works){const o=N('option',w);o.value=w;sel.append(o);}}note.textContent=d.total+'개 위험요인 · '+d.source+' · 산업재해조사표 제출완료 사고사례 연계';rows.replaceChildren();for(const r of d.items){const a=N('article',null,'risk-item');a.append(N('span',r.category+' / '+r.work,'tag'),N('h2',r.process||r.work));const cols=N('div',null,'risk-columns');for(const [title,text]of [['유해·위험요인',r.risk],['표준 감소대책',r.measure]]){const col=N('div');col.append(N('h3',title),N('p',text));cols.append(col);}a.append(cols);for(const num of r.cases){const c=d.cases.find(c=>c.number===num);if(!c)continue;const de=N('details',null,'case');de.append(N('summary','사고사례 '+num+'번 · '+c.work+' · '+c.type),N('p',c.description),N('strong','재발방지대책'),N('p',c.prevention));a.append(de);}rows.append(a);}if(!d.items.length)rows.append(N('p','검색 결과가 없습니다.','empty'));const prev=B('이전',()=>{offset=Math.max(0,offset-30);return load();}),next=B('다음',()=>{offset+=30;return load();});prev.disabled=offset===0;next.disabled=offset+30>=d.total;paging.replaceChildren(prev,N('span',d.total?`${Math.floor(offset/30)+1} / ${Math.ceil(d.total/30)}`:'0'),next);}catch(e){if(g===generation)rows.replaceChildren(N('p',e.message,'error'));}}await load();}
function policyKey(s){return String(s||'').normalize('NFKC').replace(/건설|이앤씨|E&C|주식회사|\(주\)|\s/g,'').toLowerCase();}
function policyImageDialog(host,item,url,page){
 const dialog=N('dialog',null,'policy-image-dialog'),bar=N('div',null,'policy-image-toolbar'),title=N('strong',item.title+' · '+page+' / '+item.pages+'쪽'),viewport=N('div',null,'policy-image-viewport'),image=N('img');image.src=url;image.alt=item.title+' 원문 '+page+'쪽';let zoom=100;const label=N('span','100%'),fit=()=>{image.style.width=zoom+'%';label.textContent=zoom+'%';};
 bar.append(title,B('−',()=>{zoom=Math.max(100,zoom-25);fit();}),label,B('+',()=>{zoom=Math.min(300,zoom+25);fit();}),B('맞춤',()=>{zoom=100;fit();}),B('닫기',()=>dialog.close()));viewport.append(image);dialog.append(bar,viewport);host.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
}
async function drawContractors(host,g){
 const data=cache.contractors??=await api(workspaceEndpoint('contractors'));if(g!==generation)return;
 const tools=N('div',null,'tools'),select=N('select');select.setAttribute('aria-label','고객사 선택');select.append(N('option','전체 고객사'));select.options[0].value='';for(const c of [...new Set(data.items.map(p=>p.contractor))].sort()){const o=N('option',c);o.value=c;select.append(o);}
 const params=new URLSearchParams(location.hash.split('?')[1]||''),from=params.get('company')||'',client=params.get('client')||'',contractor=params.get('contractor')||'';
 let q='',drawId=0,selection=from?resolveCustomer(from,data.items):null,unmatched=!!from&&!selection;
 if(selection)select.value=selection.group;
 if(unmatched){const option=N('option',from+' · 자료 미등록');option.value='__unmatched__';select.append(option);select.value=option.value;}
 const context=N('div',null,'customer-context');if(from)context.append(N('p',from+' 안전기준','customer-name'));
 for(const[label,value]of [['발주처',client],['원도급사',contractor]]){if(!value)continue;context.append(B(label+' '+value,()=>{location.hash='contractors?'+new URLSearchParams({company:value,client,contractor});}));}
 if(from)host.append(context);
 const list=N('div'),note=N('p',null,'top-note');tools.append(search('평가 · 제재 · 포상 기준 검색',v=>{q=v;draw();}),select);host.append(tools,note,list);select.onchange=()=>{unmatched=select.value==='__unmatched__';selection=select.value&&!unmatched?{group:select.value,scope:null}:null;const label=context.querySelector('p');if(label)label.textContent=(select.value==='__unmatched__'?from:select.value||'전체 고객사')+' 안전기준';draw();};
 function draw(){
  const epoch=++drawId;list.replaceChildren();const matching=data.items.filter(x=>!unmatched&&(!select.value||customerPolicyMatches(x,selection))&&q.split(/\s+/).every(w=>(x.title+' '+x.text).includes(w))),visibleIds=new Set(matching.map(x=>x.id)),items=matching.filter(x=>!x.duplicate_of||!visibleIds.has(x.duplicate_of));note.textContent=items.length+'개 자료 · 원본 표·그림을 누르면 크게 볼 수 있습니다.';let opened=false;
  for(const item of items){
   const d=N('details',null,'policy-item'),summary=N('summary');summary.append(N('span',item.title),N('small',item.pages?'원문 '+item.pages+'쪽':'원문 형식 확인 중','policy-page-count'));d.append(summary,N('p',item.contractor+' · 자료 확인 '+item.updated,'small muted'));
   if(item.pages){
    let page=1,busy=false,currentUrl='',loadedPage=0;const frame=N('div',null,'policy-document'),bar=N('div',null,'policy-page-tools'),pageSelect=N('select'),status=N('p','','policy-load-status'),preview=B('',()=>{if(currentUrl)policyImageDialog(d,item,currentUrl,loadedPage);},'policy-page-preview'),image=N('img');preview.setAttribute('aria-label',item.title+' 원문 크게 보기');preview.hidden=true;image.alt=item.title+' 원문 1쪽';preview.append(image);pageSelect.setAttribute('aria-label',item.title+' 원문 페이지');for(let i=1;i<=item.pages;i++){const o=N('option',i+' / '+item.pages+'쪽');o.value=String(i);pageSelect.append(o);}
    const prev=B('이전 쪽',()=>loadPage(page-1)),next=B('다음 쪽',()=>loadPage(page+1)),enlarge=B('크게 보기',()=>{if(currentUrl)policyImageDialog(d,item,currentUrl,loadedPage);}),body=N('div',null,'policy-page-body'),guide=N('aside',null,'policy-page-guide');guide.setAttribute('aria-live','polite');bar.append(prev,pageSelect,next,enlarge);body.append(guide,preview);frame.append(bar,status,body);d.append(frame);pageSelect.onchange=()=>loadPage(Number(pageSelect.value));
    function drawPageGuide(value,target,digest){guide.replaceChildren();guide.dataset.page=String(target);guide.append(N('h3','부현전기에서 할 일'));if(!value?.available||value.id!==item.id||value.page!==target||value.page_sha256!==digest){guide.append(N('p','이 쪽의 업무 설명을 확인하고 있습니다. 원문은 크게 보기로 확인하세요.','muted'));return;}guide.append(N('p',value.heading,'policy-guide-heading'),N('p',value.summary));const actions=N('ol');for(const action of value.actions||[])actions.append(N('li',action));guide.append(actions);if(value.needs_confirmation&&value.confirmation_note){const note=N('div',null,'policy-guide-condition');note.append(N('strong','확인할 조건'),N('p',value.confirmation_note));guide.append(note);}}

    function controls(){prev.disabled=busy||page<=1;next.disabled=busy||page>=item.pages;pageSelect.disabled=busy;enlarge.disabled=busy||!currentUrl;}
    async function loadPage(target){
     if(busy||target<1||target>item.pages||g!==generation||epoch!==drawId)return;busy=true;status.textContent='원문을 불러오고 있습니다.';preview.hidden=true;guide.replaceChildren(N('p','업무 설명을 불러오고 있습니다.','muted'));controls();
     try{guard();const options={headers:{Authorization:'Bearer '+token},cache:'no-store'},base=API+workspaceEndpoint("contractors")+`/${item.id}/pages/${target}`,pendingGuide=fetch(base+'/guide',options).then(r=>r.ok?r.json():null).catch(()=>null),response=await fetch(base,options);guard();if(!response.ok)throw Error('원문을 불러오지 못했습니다. 다시 시도해 주세요.');const blob=await response.blob(),digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join(''),url=URL.createObjectURL(blob);if(g!==generation||epoch!==drawId||!d.isConnected){URL.revokeObjectURL(url);return;}if(currentUrl){URL.revokeObjectURL(currentUrl);blobUrls=blobUrls.filter(x=>x!==currentUrl);}blobUrls.push(url);currentUrl=url;page=target;loadedPage=target;pageSelect.value=String(page);image.src=url;image.alt=item.title+' 원문 '+page+'쪽';preview.hidden=false;status.textContent=page+' / '+item.pages+'쪽';drawPageGuide(null,page,digest);void pendingGuide.then(value=>{if(g===generation&&epoch===drawId&&d.isConnected&&loadedPage===target&&localStorage.getItem('besma_token')===token)drawPageGuide(value,target,digest);});}
     catch(error){if(g===generation&&epoch===drawId){status.textContent=error.message;status.append(B('다시 시도',()=>loadPage(target)));}}
     finally{busy=false;controls();}
    }
    controls();d.addEventListener('toggle',()=>{if(d.open&&!loadedPage)void loadPage(1);});if(!opened&&select.value&&!unmatched){d.open=true;opened=true;}
   }else d.append(N('p','이 형식은 원문 미리보기를 준비하고 있습니다.','muted'));
   if(item.text.trim()){const text=N('details',null,'policy-extracted');text.append(N('summary','본문 검색용 텍스트'),N('div',item.text,'policy-text'));d.append(text);}list.append(d);
  }
  if(select.value==='포스코'){const detail=N('details',null,'policy-item'),p=panel('안전활동 평가 · 40점 → 100점 환산');detail.append(N('summary','평가 항목 요약'));const wrap=N('div',null,'table-scroll'),table=N('table'),head=N('tr');for(const label of ['평가 항목','배점','확인 사항'])head.append(N('th',label));const thead=N('thead');thead.append(head);const body=N('tbody');for(const x of data.posco_criteria){const row=N('tr');for(const value of [x.item,x.points+'점',x.action])row.append(N('td',value));body.append(row);}table.append(thead,body);wrap.append(table);p.append(wrap);detail.append(p);list.append(detail);}
  if(!items.length)list.append(N('p',from&&!q?'선택한 고객사의 안전기준이 등록되어 있지 않습니다. 고객사를 선택해 다른 자료를 확인할 수 있습니다.':'검색 결과가 없습니다.','empty'));
 }
 draw();
}
function missingInfoEditor(site,g,onSaved){return createMissingInfoEditor({site,request:api,onSaved,onNotice:tell,isCurrent:()=>g===generation});}

async function showSiteManagerPhoto(site,contact,row,g){
 const photo=site?.manager_photo,path='/workspace/site-manager-photo/'+encodeURIComponent(site?.code||'');if(!photo||photo.verified!==true||photo.site_code!==site.code||photo.contact_id!==contact.contact_id||photo.name!==contact.name||photo.url!==path)return;
 try{const r=await fetch(API+path,{headers:{Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',redirect:'error'});if(!r.ok||r.headers.get('content-type')?.split(';')[0]!=='image/webp'||Number(r.headers.get('content-length')||0)>131072)return;const reader=r.body.getReader(),parts=[];let size=0;try{for(;;){const x=await reader.read();if(x.done)break;size+=x.value.length;if(size>131072)return;parts.push(x.value);}}finally{await reader.cancel();reader.releaseLock();}if(g!==generation||!row.isConnected||localStorage.getItem('besma_token')!==token)return;const url=URL.createObjectURL(new Blob(parts,{type:'image/webp'}));blobUrls.push(url);const image=N('img',null,'site-contact-portrait');image.src=url;image.alt='현장소장 사진';row.prepend(image);}catch{}
}

async function drawSites(host,g){
 siteEditingHash=location.hash;const pending=()=>!!host.querySelector('.site-correction-editor[data-dirty="true"],.site-correction-editor[data-busy="true"]');const block=()=>{if(!pending())return false;tell('입력한 내용을 먼저 저장하거나 취소해 주세요.');return true;};
 const data=await api('/workspace/sites');if(g!==generation)return;let homeSites=[];try{const home=await api('/workspace/home');if(g!==generation)return;homeSites=home.sites||[];}catch{}
 const params=new URLSearchParams(location.hash.split('?')[1]||'');
 const saved=readView('sites'),explicit=params.has('site')||params.has('q');let exact=params.getAll('site').length===1?params.get('site'):!explicit&&typeof saved.exact==='string'?saved.exact:'',q=exact?(data.items.find(s=>s.code===exact)?.name||exact):(params.get('q')||(!explicit&&typeof saved.q==='string'?saved.q.slice(0,100):'')),only=explicit?!params.has('q')&&!exact:typeof saved.only==='boolean'?saved.only:true;
 const expanded=new Set(exact?[exact]:Array.isArray(saved.expanded)?saved.expanded.filter(v=>data.items.some(s=>s.code===v)).slice(0,30):[]),tools=N('div',null,'tools'),list=N('div',null,'site-list'),note=N('div',null,'results-note');
 async function refresh(){if(block())return;const current=await api('/workspace/sites');if(g!==generation)return;data.items=current.items;draw();}
 const input=search('현장명 · 주소 · 담당자 · 고객사 검색',v=>{if(g!==generation)return;if(block()){input.value=q;return;}q=v.slice(0,100);exact='';draw();});input.value=q;input.maxLength=100;input.addEventListener('input',()=>{if(g!==generation)return;if(block()){input.value=q;return;}q=input.value.trim().slice(0,100);exact='';remember();});
 const star=B('즐겨찾기',()=>{if(block())return;only=true;draw();}),all=B('전체 현장',()=>{if(block())return;only=false;draw();});
 tools.append(input,star,all,B('목록 새로고침',refresh));
 if(exact)host.append(A('지도로 돌아가기','/company.html','button'));
 host.append(tools,note,list);
 function remember(){saveView('sites',{q:q.slice(0,100),exact,only,expanded:[...expanded].slice(0,30)});}
 function draw(){
  if(block())return;remember();star.setAttribute('aria-pressed',String(only));all.setAttribute('aria-pressed',String(!only));
  const rows=data.items.filter(s=>(!exact||s.code===exact)&&(!only||s.favorite||q)&&q.split(/\s+/).every(w=>(s.code+' '+s.name+' '+s.address+' '+s.contractor+' '+(s.client||'')+' '+s.contacts.map(c=>c.name+' '+c.phone).join(' ')).includes(w)));
  note.textContent=rows.length+'개 현장 · 안전보건실 담당 현장은 즐겨찾기에 기본 표시';list.replaceChildren();
  for(const s of rows){
   const a=N('article',null,'site-card'+(s.code===exact?' selected':''));a.dataset.siteCode=s.code;
   const head=N('header'),b=B(s.favorite?'★':'☆',async()=>{if(block())return;b.disabled=true;try{await api('/workspace/sites/'+encodeURIComponent(s.code)+'/favorite',{method:'PUT',body:JSON.stringify({favorite:!s.favorite})});s.favorite=!s.favorite;draw();}finally{b.disabled=false;}},'star');
   b.setAttribute('aria-label',s.name+' 즐겨찾기');b.setAttribute('aria-pressed',String(s.favorite));head.append(N('h2',s.name),b);a.append(head,N('p',s.address||'주소 미등록'));if(s.description)a.append(N('p',s.description,'site-description'));
   for(const c of s.contacts){const row=N('div',null,'contact-row');row.append(N('span',[c.role,c.rank,c.name].filter(Boolean).join(' ')||c.label),c.phone?A(c.phone,'tel:'+c.phone.replace(/\D/g,'')):N('span','번호 미등록'));a.append(row);void showSiteManagerPhoto(homeSites.find(x=>x.code===s.code),c,row,g);}
   const actions=N('div',null,'site-actions'),map=A('길찾기','#','button primary');bindNaverDirections(map,homeSites.find(x=>x.code===s.code)||s,tell);actions.append(map,A('현장안전기준','#contractors?'+new URLSearchParams({company:siteCustomerName(s),client:s.client||'',contractor:s.contractor||'',site:s.code}),'button'));const ask=siteChatLink(s);ask.className='button';actions.append(ask);a.append(actions);
   const detail=N('details');detail.open=expanded.has(s.code);detail.addEventListener('toggle',()=>{if(g===generation&&detail.isConnected){if(detail.open)expanded.add(s.code);else expanded.delete(s.code);}});
   detail.append(N('summary','현장 상세'));const full=homeSites.find(x=>x.code===s.code),facts=N('dl',null,'site-detail-facts');const fact=(label,value)=>{const row=N('div');row.append(N('dt',label),N('dd',value==null||value===''?'확인 중':String(value)));facts.append(row);};fact('현장 코드',s.code);if(full){fact('출역',full.today_people==null?'오늘 출역 미확인':full.today_people+'명');fact('담당 팀',full.team?.label||'팀 확인 중');for(const x of full.details||[])if(x?.label&&x.value!=null&&typeof x.value!=='object'&&!['address','site_code','site_name','name'].includes(x.key))fact(x.label,String(x.value)+(x.unit?' '+x.unit:''));if(full.photo?.verified===true&&full.photo.site_code===s.code&&full.photo.url?.startsWith('/workspace-assets/')){const figure=N('figure',null,'site-detail-photo'),img=N('img');img.src=full.photo.url;img.alt=full.photo.caption||s.name+' 현장 사진';img.loading='lazy';figure.append(img,N('figcaption',full.photo.caption||'현장 사진'));if(full.photo.source_url){const source=A('사진 출처',full.photo.source_url);source.target='_blank';source.rel='noopener noreferrer';figure.append(source);}detail.append(figure);}if(full.contracts?.length)for(const c of full.contracts){fact('계약',c.name||'계약 정보');for(const [key,label]of [['amount','계약금액'],['basis','기준'],['start','착공'],['end','준공']])if(c[key]!=null&&c[key]!=='')fact(label,c[key]);}}else{fact('고객사',siteCustomerName(s));detail.append(N('p','추가 현장 정보를 확인하지 못했습니다. 새로고침 후 다시 확인해 주세요.'));}detail.append(facts);detail.append(mountSiteNotes({site:s,request:api,role:context?.user.role,isCurrent:()=>g===generation&&localStorage.getItem('besma_token')===token}));
   detail.addEventListener('toggle',remember);const editor=createHQSiteCorrectionEditor({site:s,role:context?.user.role,token,onSaved:async()=>{await refresh();},onNotice:tell,isCurrent:()=>g===generation&&a.isConnected&&localStorage.getItem('besma_token')===token});if(editor)a.append(editor);a.append(detail);list.append(a);
  }
  if(!rows.length)list.append(N('p',exact?'요청한 현장을 찾지 못했습니다. 검색어를 바꾸어 확인하세요.':q?'검색 결과가 없습니다.':'즐겨찾기 현장이 없습니다. 전체 현장에서 별표를 눌러 추가하세요.','empty'));
 }
 draw();
}
let siteWorkspace=null,siteEditingHash='';
function pendingSiteEdit(){return !!$('content')?.querySelector('.site-correction-editor[data-dirty="true"],.site-correction-editor[data-busy="true"]');}
document.addEventListener('click',event=>{const link=event.target?.closest?.('a[href]');if(link&&context?.user.role==='HQ_SAFE'&&pendingSiteEdit()&&!/^tel:/i.test(link.getAttribute('href'))&&!link.hasAttribute('download')){event.preventDefault();event.stopImmediatePropagation();tell('입력한 내용을 먼저 저장하거나 취소해 주세요.');}},true);
function workspaceEndpoint(path){return "/workspace"+(context?.user?.role==="SITE"?"/site":"")+"/"+path;}
let voiceCleanup=null;
let requestCleanup=null;
let materialReceive=null;
async function render(){if(siteWorkspace)return siteWorkspace.render();if(pendingSiteEdit()){history.replaceState(null,'',siteEditingHash);tell('입력한 내용을 먼저 저장하거나 취소해 주세요.');return;}requestCleanup?.();requestCleanup=null;voiceCleanup?.();voiceCleanup=null;fileTransfer?.abort();const g=++generation,key=section();blobUrls.forEach(u=>URL.revokeObjectURL(u));blobUrls=[];document.body.dataset.section=key;document.body.classList.remove('drawer');$('mobile-menu').setAttribute('aria-expanded','false');for(const a of $('menus').querySelectorAll('a'))a.setAttribute('aria-current',a.hash==='#'+key?'page':'false');$('help-top').href='#guide/'+key;$('content').replaceChildren(heading(key));const host=N('div');$('content').append(host);try{
 if(key==='duties')await drawDuties(host,g);else if(key==='risks')await drawRisks(host,g);else if(key==='sites')await drawSites(host,g);else if(key==='contractors')await drawContractors(host,g);else if(key==='guide')await drawGuide(host);
 else if(key==='functional'){requestCleanup=mountFunctionalWorkspace(host,{api,role:context.user.role,initialScope:readView('functional-readiness'),onScope:value=>saveView('functional-readiness',value),isCurrent:()=>g===generation&&localStorage.getItem('besma_token')===token});}
 else if(key==='voice'){if(context.permissions?.worker_voice_read){voiceCleanup=mountWorkerOpinions(host,{api,isCurrent:()=>g===generation&&localStorage.getItem('besma_token')===token,canRefresh:['HQ_SAFE','HQ_SAFE_ADMIN','SUPER_ADMIN'].includes(context.user.role),initialScope:readView('voice'),onScope:value=>saveView('voice',value)});}}
 else if(key==='budget'){
 if(!['HQ_SAFE','HQ_SAFE_ADMIN','SUPER_ADMIN','ACCIDENT_ADMIN'].includes(context.user.role))throw Error('안전보건실 계정으로 이용해 주세요.');
 const mod=await import('/safety-budget.js?v=2026.12.02.1');if(g!==generation)return;const cleanup=await mod.mountSafetyBudget(host,{api,isCurrent:()=>g===generation&&localStorage.getItem('besma_token')===token});if(g!==generation)cleanup?.();else requestCleanup=cleanup;
 }
 else if(key==='feedback'){
 if(!['HQ_SAFE','HQ_SAFE_ADMIN','SUPER_ADMIN'].includes(context.user.role))throw Error('안전보건실 계정에서 이용할 수 있습니다.');
 const mod=await import('/assets/site-feedback.js');if(g!==generation)return;const cleanup=await mod.mountSiteFeedback(host,{api,receive:receiveFeedback,isCurrent:()=>g===generation&&localStorage.getItem('besma_token')===token});if(g!==generation)cleanup?.();else requestCleanup=cleanup;
 }
 else if(key==='collection'){
 if(!['HQ_SAFE','HQ_SAFE_ADMIN','SUPER_ADMIN'].includes(context.user.role))throw Error('안전보건실 계정에서 이용할 수 있습니다.');
 const mod=await import('/assets/monthly-collection.js');if(g!==generation)return;const cleanup=await mod.mountMonthlyCollection(host,{api,isCurrent:()=>g===generation&&localStorage.getItem('besma_token')===token,initialScope:readView('collection'),onScope:value=>saveView('collection',value),download:async(rid,file)=>{
 guard();if(!/^[a-f0-9]{32}$/.test(rid)||!/^[a-f0-9]{32}$/.test(file.id)||!Number.isInteger(file.bytes)||file.bytes<1||file.bytes>(file.input?16:32)*1024*1024)throw Error('파일 정보를 확인해 주세요.');
 const controller=new AbortController(),waitTimer=setTimeout(()=>controller.abort(),60000);let r;try{r=await fetch(API+'/work-requests/'+rid+(file.input?'/inputs/':'/files/')+file.id,{headers:{Authorization:'Bearer '+token},credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal});}catch{throw Error('파일 연결을 확인하지 못했습니다. 같은 파일을 다시 받아 주세요.');}finally{clearTimeout(waitTimer);}if(!r.ok)throw Error('파일을 받지 못했습니다. 다시 확인해 주세요.');const progress=host.querySelector('.request-send-status');const bytes=await receiveVerifiedFile(r,file,{guard:()=>{guard();if(g!==generation)throw Error('다른 화면으로 이동해 파일 받기를 중단했습니다.');},onProgress:value=>{if(g===generation&&progress)progress.textContent=value.phase==='VERIFYING'?'받은 파일을 확인하고 있습니다.':'파일 받는 중 '+Math.floor(value.loaded/value.total*100)+'% · '+(value.loaded/1048576).toFixed(1)+' / '+(value.total/1048576).toFixed(1)+'MB';}});guard();if(g!==generation)return;
 const url=URL.createObjectURL(new Blob([bytes],{type:file.input&&['image/jpeg','image/png','image/webp'].includes(file.media_type)?file.media_type:'application/octet-stream'}));blobUrls.push(url);if(file.input&&file.preview)return url;const a=N('a');a.href=url;a.download=file.filename;document.body.append(a);a.click();a.remove();
 }});if(g!==generation)cleanup?.();else requestCleanup=cleanup;
 }
 else if(key==='weekly'){
 if(context.user.site_id!=null||context.user.role==='SITE')throw Error('주간회의록은 본사 계정에서 이용할 수 있습니다.');
 const mod=await import('/assets/weekly-work.js');if(g!==generation)return;const cleanup=await mod.mountWeeklyWork(host,{api,isCurrent:()=>g===generation&&localStorage.getItem('besma_token')===token});if(g!==generation)cleanup?.();else requestCleanup=cleanup;
 }
 else if(key==='requests'){
 const receiveOnOpen=materialReceive;materialReceive=null;
 const mod=await import('/assets/work-requests.js');if(g!==generation)return;
 const cleanup=await mod.mountWorkRequests(host,{api,onRetry:()=>render(),isCurrent:()=>g===generation&&localStorage.getItem('besma_token')===token,initialDraft:readView('requests'),receiveOnOpen,onDraft:value=>saveView('requests',value),download:async(rid,file)=>{
 guard();if(!/^[a-f0-9]{32}$/.test(rid)||!/^[a-f0-9]{32}$/.test(file.id)||!Number.isInteger(file.bytes)||file.bytes<1||file.bytes>(file.input?16:32)*1024*1024)throw Error('파일 정보를 확인해 주세요.');
 const controller=new AbortController(),waitTimer=setTimeout(()=>controller.abort(),60000);let r;try{r=await fetch(API+'/work-requests/'+rid+(file.input?'/inputs/':'/files/')+file.id,{headers:{Authorization:'Bearer '+token},credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal});}catch{throw Error('파일 연결을 확인하지 못했습니다. 같은 파일을 다시 받아 주세요.');}finally{clearTimeout(waitTimer);}if(!r.ok)throw Error('파일을 받지 못했습니다. 다시 확인해 주세요.');const progress=host.querySelector('.request-send-status');const bytes=await receiveVerifiedFile(r,file,{guard:()=>{guard();if(g!==generation)throw Error('다른 화면으로 이동해 파일 받기를 중단했습니다.');},onProgress:value=>{if(g===generation&&progress)progress.textContent=value.phase==='VERIFYING'?'받은 파일을 확인하고 있습니다.':'파일 받는 중 '+Math.floor(value.loaded/value.total*100)+'% · '+(value.loaded/1048576).toFixed(1)+' / '+(value.total/1048576).toFixed(1)+'MB';}});guard();if(g!==generation)return;
 const url=URL.createObjectURL(new Blob([bytes],{type:file.input&&['image/jpeg','image/png','image/webp'].includes(file.media_type)?file.media_type:'application/octet-stream'}));blobUrls.push(url);if(file.input&&file.preview)return url;const a=N('a');a.href=url;a.download=file.filename;document.body.append(a);a.click();a.remove();
 }});if(g!==generation)cleanup?.();else requestCleanup=cleanup;
 }
 else if(key==='settings'){
 if(location.hash.split('/')[1]==='documents'){
 if(!context.permissions?.manage_government_forms)throw Error('설정 권한을 확인해 주세요.');
 const root=N('div',null,'doc-settings-page');root.id='workspace-government-content';host.append(links([['설정으로 돌아가기','계정·의견청취·기존 설정','#settings']]),root);const mod=await import('/assets/government-workspace.js');if(g!==generation)return;await mod.mountGovernmentWorkspace(root,'settings');
 }else{const mod=await import('/assets/workspace-settings.js');if(g!==generation)return;const cleanup=await mod.mountWorkspaceSettings(host,{api,context,isCurrent:()=>g===generation&&localStorage.getItem('besma_token')===token});if(g!==generation)cleanup?.();else requestCleanup=cleanup;}
 }
 else if(key==='forms'){
 const current=()=>g===generation&&localStorage.getItem('besma_token')===token;
 const cleanup=await mountDocumentMaterials(host,{api,isCurrent:current,initialScope:readView('materials').q!==undefined?readView('materials'):readView('forms'),onScope:value=>saveView('materials',value),canReceive:['HQ_SAFE','HQ_SAFE_ADMIN','SUPER_ADMIN','ACCIDENT_ADMIN'].includes(context.user.role),receiveForm:(item,button)=>receiveForm(item,g,button),onChoose:async(source,kind)=>{
  guard();if(!current())return;const draft=readView('requests'),same=draft.nasSelection?.scope===source.scope&&draft.nasSelection?.relative_path===source.relative_path;
  if(draft.pendingSubmission||draft.inputAttachment||draft.resultSelection||draft.monthlyHandoff||(draft.channel==='WORK'&&draft.body?.trim())||(!same&&draft.nasSelection&&draft.body?.trim()))throw Error('채팅에서 작성 중인 실적·첨부·자료 요청을 마친 뒤 자료를 선택해 주세요.');
  const requestKey=crypto.randomUUID();materialReceive=kind==='NAS'&&!draft.body?.trim()&&!draft.siteCode?{requestKey,nasFileId:source.nas_file_id}:null;
  saveView('requests',{...draft,kind,channel:'CHAT',nasSelection:source,resultSelection:null,requestKey,formReturn:false,materialsReturn:true});location.hash='#requests';
 }});if(current())requestCleanup=cleanup;else cleanup?.();
 if(['HQ_SAFE','HQ_SAFE_ADMIN','SUPER_ADMIN','ACCIDENT_ADMIN'].includes(context.user.role))host.append(links([['문서탐색','큰 파일과 전체 문서 확인','/hq-safe/document-explorer']]));
 }

 else if(key==='government'){
 const mode=location.hash.split('/')[1];
 if(['settings','communication'].includes(mode)){
  const root=N('div',null,'doc-settings-page');root.id='workspace-government-content';host.append(links([['취합·소통으로 돌아가기','관급 현장 업무 선택','#government']]),root);
  const mod=await import('/assets/government-workspace.js');if(g!==generation)return;await mod.mountGovernmentWorkspace(root,mode);return;
 }
 const d=await api('/workspace/government-sites');if(g!==generation)return;
 host.append(N('div','현재 활성 관급공사 '+d.items.length+'개 현장','info-strip'));
 const items=[['소통','활성 관급 현장과 본사 간 요청·회신','#government/communication']];
 if(!['HQ_OTHER','HQ_BUDGET_ESTIMATE','HQ_OUTSOURCING_PURCHASE','FUNCTIONAL_EVAL_VIEWER'].includes(context.user.role))items.unshift(['취합','관급 현장별 문서 제출·검토 현황','/hq-safe/documents']);
 if(context.permissions?.manage_government_forms)items.push(['공개 설정','관급 현장에 제공할 양식·서류 설정','#government/settings']);
 host.append(links(items));const p=panel('활성 관급 현장');for(const site of d.items)p.append(N('p',site.name));host.append(p);
 }
 }catch(e){if(g===generation)host.replaceChildren(N('p',e.message,'error'),B('다시 시도',render));}}
async function init(){await viewReady;if(!token){$('content').replaceChildren(N('h1','본사 업무공간'),N('p','로그인 후 이용해 주세요.','empty'),A('BESMA 로그인','/login?redirect='+encodeURIComponent('/workspace.html'),'button primary'));return;}try{context=await api('/workspace/bootstrap');$('user-label').textContent=context.user.name+'님';$('clock').textContent=new Intl.DateTimeFormat('ko-KR',{dateStyle:'long',timeZone:'Asia/Seoul'}).format(new Date());if(context.user.role==='SITE'){const mod=await import('/assets/site-workspace.js');siteWorkspace=mod.mountSiteWorkspace({context,api,host:$('content'),menus:$('menus'),isCurrent:()=>localStorage.getItem('besma_token')===token,onEnter:()=>{++generation;blobUrls.forEach(u=>URL.revokeObjectURL(u));blobUrls=[];},renderDuties:target=>drawDuties(target,generation),renderRisks:target=>drawRisks(target,generation),renderForms:target=>drawSiteForms(target),renderPolicies:target=>drawContractors(target,generation)});await siteWorkspace.render();return;}for(const [i,key]of Object.keys(names).entries()){if(['requests','weekly','settings','collection','feedback','budget'].includes(key))continue;const a=A('','#'+key);a.append(N('b',String(i+1).padStart(2,'0')),N('span',names[key]));$('menus').append(a);}if(['HQ_SAFE','HQ_SAFE_ADMIN','SUPER_ADMIN','ACCIDENT_ADMIN'].includes(context.user.role)){const a=A('','/document-sign.html');a.id='document-sign-entry';a.onclick=()=>{a.href=signingEntry();};a.append(N('b','11'),N('span','원격 서명 요청'));$('menus').append(a);}const chat=A('','#requests');chat.append(N('b','12'),N('span','베스마채팅'));$('menus').append(chat);for(const[number,key,label]of[['13','weekly','주간회의록'],['14','settings','설정'],['15','collection','취합현황'],['16','feedback','현장 피드백'],['17','budget','안전예산']]){if(key==='budget'&&!['HQ_SAFE','HQ_SAFE_ADMIN','SUPER_ADMIN','ACCIDENT_ADMIN'].includes(context.user.role))continue;if(['collection','feedback'].includes(key)&&!['HQ_SAFE','HQ_SAFE_ADMIN','SUPER_ADMIN'].includes(context.user.role))continue;const a=A('','#'+key);a.append(N('b',number),N('span',label));$('menus').append(a);}await render();}catch(e){$('content').replaceChildren(N('p',e.message,'error'),A('로그인','/login','button'));}}
$('logout').onclick=()=>{siteWorkspace?.dispose();siteWorkspace=null;requestCleanup?.();requestCleanup=null;voiceCleanup?.();voiceCleanup=null;forgetView();context=null;cache={};generation++;blobUrls.forEach(u=>URL.revokeObjectURL(u));for(const key of ['besma_token','besma_test_persona','besma_test_site_context_id'])localStorage.removeItem(key);$('content').replaceChildren();location.replace('/login');};
$('mobile-menu').onclick=()=>{document.body.classList.toggle('drawer');$('mobile-menu').setAttribute('aria-expanded',String(document.body.classList.contains('drawer')));};
addEventListener('hashchange',()=>context&&render());addEventListener('storage',e=>{if(e.key==='besma_token'||e.key===null){siteWorkspace?.dispose();siteWorkspace=null;forgetView();context=null;cache={};generation++;blobUrls.forEach(u=>URL.revokeObjectURL(u));$('content').replaceChildren(N('p','로그인이 변경되었습니다. 화면을 다시 열어 주세요.','empty'));$('user-label').textContent='';}});init();

async function receiveFeedback(path,filename){
 guard();if(!path.startsWith('/site-feedback/')||fileTransfer)throw Error('현재 자료를 받은 뒤 다시 눌러 주세요.');
 const controller=new AbortController();fileTransfer=controller;const timeout=setTimeout(()=>controller.abort(),60000),current=()=>localStorage.getItem('besma_token')===token;
 try{const response=await fetch(API+path,{headers:{Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal});guard();if(!response.ok)throw Error('자료를 받지 못했습니다. 권한과 원본을 확인해 주세요.');const reader=response.body.getReader(),parts=[];let total=0;for(;;){const {value,done}=await reader.read();if(done)break;total+=value.length;if(total>20*1024*1024||!current()){await reader.cancel();throw Error('자료 받기를 중단했습니다.');}parts.push(value);}guard();const blob=new Blob(parts,{type:response.headers.get('Content-Type')||'application/octet-stream'}),url=URL.createObjectURL(blob),a=N('a');fileUrls.add(url);a.href=url;a.download=filename.replace(/[\\/:*?"<>|]/g,'_').slice(0,180);document.body.append(a);a.click();a.remove();setTimeout(()=>{URL.revokeObjectURL(url);fileUrls.delete(url);},60000);
 }finally{clearTimeout(timeout);if(fileTransfer===controller)fileTransfer=null;}
}

async function drawForms(target,g,{viewKey,endpoint,placeholder,empty,canReceive,canChat=false}){
 const saved=readView(viewKey);let q=typeof saved.q==='string'?saved.q.slice(0,120):'',selected=typeof saved.selected==='string'?saved.selected:'',sequence=0,timer;
 const current=()=>target.isConnected&&g===generation&&localStorage.getItem('besma_token')===token;
 const tools=N('div',null,'tools'),input=N('input'),note=N('p',null,'top-note'),list=N('div');input.type='search';input.placeholder=placeholder;input.setAttribute('aria-label',placeholder);input.maxLength=120;input.value=q;note.setAttribute('role','status');note.setAttribute('aria-live','polite');tools.append(input);target.append(tools,note,list);
 const remember=()=>saveView(viewKey,{q,selected});
 const chatReady=canChat?api('/work-requests/availability').then(x=>x.enabled===true&&x.registered_forms===true).catch(()=>false):Promise.resolve(false);let selecting=false;
 async function useForm(item,request,button){
  if(!current()||request!==sequence||selecting)return;const draft=readView('requests'),different=draft.nasSelection&&draft.nasSelection.relative_path!==item.path;
  if(draft.pendingSubmission||draft.inputAttachment||draft.resultSelection||draft.monthlyHandoff||(draft.channel==='WORK'&&draft.body?.trim())||(different&&draft.body?.trim())){tell('채팅에서 작성 중인 실적·첨부·자료 요청을 마친 뒤 양식을 선택해 주세요.');return;}
  selecting=true;button.disabled=true;
  try{const source=await api('/work-requests/form-selections',{method:'POST',body:JSON.stringify({relative_path:item.path})});if(!current()||request!==sequence)return;
   if(source.scope!=='BESMA_REGISTERED_FORM'||source.relative_path!==item.path||source.file_name!==item.name||!/^[a-f0-9]{64}$/.test(source.form_file_id||'')||!/^[a-f0-9]{64}$/.test(source.approved_content_sha256||'')||!Number.isInteger(source.size)||source.size<1||source.size>32*1024*1024)throw Error('선택한 양식의 원본을 확인하지 못했습니다.');
   selected=item.path;remember();saveView('requests',{...draft,kind:'SOURCE_QUESTION',channel:'CHAT',nasSelection:source,resultSelection:null,requestKey:crypto.randomUUID(),formReturn:true});location.hash='#requests';
  }finally{selecting=false;button.disabled=false;}
 }
 function pending(){list.replaceChildren();list.setAttribute('aria-busy','true');note.textContent='자료를 찾고 있습니다.';}
 async function load(){
  if(!current())return;clearTimeout(timer);const request=++sequence,query=q;pending();
  try{const[data,canUseChat]=await Promise.all([api(endpoint+'?q='+encodeURIComponent(query)),chatReady]);if(!current()||request!==sequence)return;
   if(!Array.isArray(data.items)||typeof data.source!=='string')throw Error('자료 목록을 확인하지 못했습니다. 다시 시도해 주세요.');
   note.textContent=data.items.length+'개 자료 · '+data.source;list.replaceChildren();
   for(const item of data.items){const row=N('article',null,'policy-item'+(item.path===selected?' selected':''));row.dataset.formPath=item.path;row.append(N('strong',item.name),N('p',item.path,'small muted'));
    if(canReceive){const get=B('받기',async()=>{if(!current()||request!==sequence)return;selected=item.path;remember();for(const other of list.children)other.classList.toggle('selected',other.dataset.formPath===selected);await receiveForm(item,g,get);});row.append(get);if(canUseChat){const use=B('채팅에서 사용',()=>useForm(item,request,use)),known=Number.isInteger(item.size_bytes)&&item.size_bytes>=0;use.disabled=known&&(item.size_bytes===0||item.size_bytes>32*1024*1024);if(use.disabled){use.title=item.size_bytes===0?'내용이 없는 파일입니다.':'채팅에서는 32MB 이하 파일을 사용할 수 있습니다.';row.append(N('small',item.size_bytes===0?'내용 없는 파일':'채팅 용량 초과','small muted'));}row.append(use);}}list.append(row);}
   if(!data.items.length)list.append(N('p',empty,'empty'));
  }catch(e){if(!current()||request!==sequence)return;note.textContent='자료 목록 확인 필요';list.replaceChildren(N('p',e.message,'error'),B('다시 시도',load));
  }finally{if(current()&&request===sequence)list.setAttribute('aria-busy','false');}
 }
 input.oninput=()=>{if(!current())return;clearTimeout(timer);++sequence;q=input.value.trim().slice(0,120);remember();pending();timer=setTimeout(()=>{if(current())void load();},180);};
 await load();
}
async function drawSiteForms(target){
 await drawForms(target,generation,{viewKey:'site-forms',endpoint:workspaceEndpoint('forms'),placeholder:'양식 · 법령 검색',empty:'현재 열람 가능한 양식이 없습니다.',canReceive:true});
}
