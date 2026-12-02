const owners = new WeakMap();
export function scorebookSyncTools({api,session}) {
  let active=true, latest=null, scheduled=false;
  const roots=new Set(), timers=new Set();
  const base='/safety-features/half-year-reviews/scorebook-sync';
  const messages={QUEUED:'연동을 요청했습니다. 업무 PC에서 처리 대기 중입니다.',RUNNING:'종합점수표를 연동하고 있습니다.',CURRENT:'최신 점수와 일치합니다.',UPDATED:'종합점수표 연동을 마쳤습니다.',WORKBOOK_OPEN:'Excel에서 종합점수표를 닫은 뒤 다시 눌러 주세요.',NAS_UNAVAILABLE:'업무 PC의 NAS 연결을 확인한 뒤 다시 눌러 주세요.',SCORE_MISMATCH:'종합점수표의 계산 점수를 확인해 주세요.',EXCEL_CONFLICT:'종합점수표에서 직접 수정한 값이 있어 확인이 필요합니다.',PERMISSION_CHANGED:'연동 권한을 다시 확인해 주세요.',INTERRUPTED:'연동이 중단됐습니다. 처리 상태를 확인한 뒤 다시 눌러 주세요.',CHECK_REQUIRED:'종합점수표의 항목과 값을 확인해 주세요.',PROCESSING_FAILED:'연동하지 못했습니다. 업무 PC의 상태를 확인한 뒤 다시 눌러 주세요.'};
  const schedule=()=>{if(!active||scheduled)return;scheduled=true;queueMicrotask(()=>{scheduled=false;render();});};
  const observer=new MutationObserver(schedule);
  observer.observe(document.body,{childList:true,subtree:true});
  function render(){
    if(!active||!latest?.annual?.can_adjust_bonus)return;
    for(const dialog of document.querySelectorAll('dialog.aggregate-scores-dialog[open]')){
      if(owners.has(dialog)||dialog.querySelector('.scorebook-sync-button'))continue;
      const tools=dialog.querySelector('.aggregate-tools');if(!tools)continue;
      owners.set(dialog,controller);roots.add(dialog);
      const button=document.createElement('button'),notice=document.createElement('p');
      button.type='button';button.className='scorebook-sync-button';button.textContent='종합점수표 연동';
      notice.className='scorebook-sync-status';notice.setAttribute('role','status');notice.textContent='자동 연동: 매일 밤 11시';
      tools.insertBefore(button,tools.lastElementChild);tools.after(notice);
      let key=null, job=null, busy=false;
      const show=value=>{job=value;notice.textContent=messages[value.result]||messages[value.state]||'연동 상태를 확인해 주세요.';busy=['QUEUED','RUNNING'].includes(value.state);button.disabled=busy;if(!busy)key=null;};
      const poll=async()=>{
        if(!active||!job||!busy)return;
        try{session();const result=await api(base+'/'+encodeURIComponent(job.id));if(active)show(result.job);}
        catch(error){if(active)notice.textContent=error.message||'처리 상태를 확인하지 못했습니다. 잠시 후 다시 확인합니다.';}
        if(active&&busy){const timer=setTimeout(()=>{timers.delete(timer);poll();},3000);timers.add(timer);}
      };
      button.onclick=async()=>{
        if(busy||!active)return;
        session();busy=true;button.disabled=true;notice.textContent='연동을 요청하고 있습니다.';
        key ||= crypto.randomUUID().replaceAll('-','');
        try{const result=await api(base,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({request_key:key})});if(!active)return;session();show(result.job);if(busy)poll();}
        catch(error){if(active){busy=false;button.disabled=false;notice.textContent=error.message||'연동 요청을 확인하지 못했습니다. 다시 눌러 주세요.';}}
      };
    }
  }
  const controller={api:async(path,...args)=>{const result=await api(path,...args);if(active&&typeof path==='string'&&path.includes('/half-year-reviews/aggregate-scores')){latest=result;schedule();}return result;},dispose(){active=false;observer.disconnect();for(const timer of timers)clearTimeout(timer);for(const root of roots){root.querySelectorAll('.scorebook-sync-button,.scorebook-sync-status').forEach(node=>node.remove());owners.delete(root);}roots.clear();}};
  return controller;
}
