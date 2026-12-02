const API='https://api.besma.co.kr';
export async function mountSafetyBudget(host,{api,isCurrent}){
 const token=localStorage.getItem('besma_token'),urls=new Set();let alive=true,data,month,view='annual';
 const current=()=>alive&&isCurrent()&&localStorage.getItem('besma_token')===token;
 const N=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
 const money=n=>Number(n).toLocaleString('ko-KR'),rate=n=>n==null?'—':(n*100).toFixed(1)+'%';
 const tools=N('div',null,'tools'),choose=N('select'),mode=N('select'),refresh=N('button','새로고침'),body=N('div'),status=N('p',null,'small muted');
 choose.setAttribute('aria-label','실적 월');mode.setAttribute('aria-label','실적표 종류');
 for(const[value,label]of[['annual','사용실적'],['monthly','월별실적표']]){const o=N('option',label);o.value=value;mode.append(o);}
 for(let m=1;m<=12;m++){const o=N('option',m+'월');o.value=m;choose.append(o);}
 tools.append(mode,choose,refresh);host.append(tools,status,body);
 async function download(doc,button){
  if(!current())return;button.disabled=true;
  try{
   const r=await fetch(API+'/safety-budget/documents/'+encodeURIComponent(doc.id)+'/file',{headers:{Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',redirect:'error'});
   if(!r.ok)throw Error(r.status===403?'안전보건실 권한을 확인해 주세요.':'파일을 받지 못했습니다. 원본 상태를 다시 확인해 주세요.');
   const bytes=await r.arrayBuffer();if(!current())return;
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
   if(bytes.byteLength!==doc.size||digest!==doc.sha256)throw Error('받은 파일이 원본과 일치하지 않습니다. 다시 받아 주세요.');
   const url=URL.createObjectURL(new Blob([bytes])),a=N('a');urls.add(url);a.href=url;a.download=doc.name;document.body.append(a);a.click();a.remove();status.textContent='원본 파일을 받았습니다.';
  }catch(e){if(current())status.textContent=e.message;}finally{button.disabled=false;}
 }
 function draw(){
  if(!current())return;body.replaceChildren();const period=data.periods.find(p=>p.month===month);
  status.textContent=data.year+'년 · 자료 확인 '+new Intl.DateTimeFormat('ko-KR',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Seoul'}).format(new Date(data.checked_at));
  const source=view==='annual'?data.documents.find(d=>d.id==='annual'):data.documents.find(d=>d.month===month);
  const title=N('p',source?source.name:month+'월 월별실적표가 아직 등록되지 않았습니다.','small muted');body.append(title);
  const registered=N('details'),label=N('summary','표준 서식 확인');registered.append(label,N('p','사용실적 대장과 최신 월별실적표의 현재 서식을 표준으로 사용합니다.','small'));
  for(const doc of data.documents.filter(d=>d.id==='annual'||d.id===data.standard.monthly)){const row=N('p'),b=N('button',doc.kind+' 원본 받기');b.onclick=()=>download(doc,b);row.append(b);registered.append(row);}body.append(registered);
  if(source){const b=N('button','이 실적표 원본 받기');b.onclick=()=>download(source,b);body.append(b);}
  const rows=view==='monthly'?period.monthly_rows:period.rows;
  if(!rows){body.append(N('p','등록된 월별 원문이 없습니다. 사용실적에서 해당 월의 집계 금액을 확인해 주세요.'));return;}
  if(!period.has_actual){body.append(N('p',month+'월 사용실적 미입력'));return;}
  const totals={budget:0,actual:0,cumulative:0};for(const row of rows)for(const k of Object.keys(totals))totals[k]+=row[k];
  const summary=N('p',null,'info-strip');summary.append(N('strong','연간 예산 '+money(totals.budget)+'원'),N('span','  누계 '+money(totals.cumulative)+'원  사용률 '+rate(totals.cumulative/totals.budget)));body.append(summary);
  const wrap=N('div',null,'table-scroll'),table=N('table'),head=N('tr');table.style.minWidth='760px';table.style.whiteSpace='nowrap';wrap.tabIndex=0;wrap.setAttribute('aria-label','안전예산 실적표');for(const t of['예산 항목','연간 예산','당월 사용액','누계','사용률'])head.append(N('th',t));table.append(head);
  for(const r of rows){const tr=N('tr');for(const value of[r.name,money(r.budget),money(r.actual),money(r.cumulative),rate(r.rate)])tr.append(N('td',value));table.append(tr);}
  const tr=N('tr');for(const value of['합계',money(totals.budget),money(totals.actual),money(totals.cumulative),rate(totals.cumulative/totals.budget)])tr.append(N('th',value));table.append(tr);wrap.append(table);body.append(wrap,N('p','단위: 원','small muted'));
  if(period.differences.length){const notice=N('section',null,'panel');notice.append(N('h3','원문 간 금액 차이'));for(const d of period.differences){notice.append(N('p',d.name+' 당월: 사용실적 '+money(d.annual_actual)+'원 / 월별실적표 '+money(d.monthly_actual)+'원'+(d.difference?' / 차이 '+money(d.difference)+'원':'')));if(d.annual_cumulative!==d.monthly_cumulative)notice.append(N('p','누계: 사용실적 '+money(d.annual_cumulative)+'원 / 월별실적표 '+money(d.monthly_cumulative)+'원','small'));}body.append(notice);}
 }
 async function load(){refresh.disabled=true;try{const next=await api('/safety-budget/standard');if(!current())return;data=next;month=month||data.latest_month;choose.value=String(month);draw();}catch(e){if(current()){body.replaceChildren(N('p',e.message||'예산 자료를 확인해 주세요.','error'));}}finally{refresh.disabled=false;}}
 choose.onchange=()=>{month=Number(choose.value);draw();};mode.onchange=()=>{view=mode.value;draw();};refresh.onclick=load;
 await load();return()=>{alive=false;for(const url of urls)URL.revokeObjectURL(url);urls.clear();};
}
