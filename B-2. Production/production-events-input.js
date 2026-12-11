'use strict';
(()=>{
 const $=id=>document.getElementById(id),API=`https://${TUNNEL}/api/production/events`;
 let state={active:null,run:null,currentModel:null,handoff:null},mode='menu',userSelected=false,requestNumber=0,posting=false,ready=false;
 let currentDirty=false,targetSelection=null,nextSelection=null;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const pendingKey='line-event-pending:'+LINE+':'+PROC;
 let retryBody=null;try{retryBody=JSON.parse(sessionStorage.getItem(pendingKey)||'null');}catch{}
 function clearRetry(){retryBody=null;try{sessionStorage.removeItem(pendingKey);}catch{}}
 const localInput=()=>new Date(Date.now()+7*3600000).toISOString().slice(0,16);
 const time=v=>new Date(v).toLocaleString('en-GB',{timeZone:'Asia/Bangkok',hour:'2-digit',minute:'2-digit',hour12:false});
 const stopDay=()=>new Date(Date.now()-3600000).toISOString().slice(0,10);
 const stopStamp=v=>new Date(v).toLocaleString('en-GB',{timeZone:'Asia/Bangkok',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
 let stopHistoryRequest=0,stopDeleting=false,stopDeleteAvailable=true;
 async function loadStopHistory(){
  if(mode!=='stop')return;
  const day=$('stop-history-date').value,request=++stopHistoryRequest;
  $('stop-history-message').textContent='กำลังโหลด / Loading…';$('stop-history-list').replaceChildren();
  try{
   let rows;
   try{
    rows=await api(`/stops?${new URLSearchParams({line:LINE,process:PROC,date:day})}`);
    stopDeleteAvailable=true;
   }catch(e){
    if(e.status!==405)throw e;
    const report=await api(`?${new URLSearchParams({start:day,end:day,line:LINE,process:PROC})}`);
    rows=(report.events||[]).filter(row=>row.kind==='stop'&&row.created&&new Date(Date.parse(row.created)-3600000).toISOString().slice(0,10)===day)
      .map(row=>({...row,model:row.fromModel||row.model})).sort((a,b)=>b.created.localeCompare(a.created));
    stopDeleteAvailable=false;
   }
   if(request!==stopHistoryRequest)return;
   $('stop-history-message').textContent=(rows.length?`${rows.length} records`:'ไม่มีข้อมูล / No records')+(stopDeleteAvailable?'':' · Delete: server update required');
   $('stop-history-list').replaceChildren(...rows.map(row=>{
    const item=document.createElement('div');item.className='stop-history-row';
    const title=document.createElement('b');title.textContent=`${row.model||'—'} · ${row.minutes} min`;
    const timeText=document.createElement('small');timeText.textContent=`${stopStamp(row.start)} ~ ${stopStamp(row.end)}`;
    item.append(title,timeText);
    if(row.remark){const remark=document.createElement('div');remark.className='stop-history-remark';remark.textContent=row.remark;item.append(remark);}
    if(stopDeleteAvailable){const remove=document.createElement('button');remove.type='button';remove.className='stop-history-delete';remove.textContent='ลบ / Delete';remove.onclick=()=>deleteStop(row);item.append(remove);}
    return item;
   }));
  }catch(e){if(request===stopHistoryRequest)$('stop-history-message').textContent='History: '+e.message;}
 }
 async function deleteStop(row){
  if(posting||stopDeleting||!confirm(`ลบรายการหยุดไลน์? / Delete Line Stop?\n${row.model||'—'} · ${row.minutes} min · ${stopStamp(row.end)}`))return;
  stopDeleting=true;
  try{await api('/stops/delete',{id:row.id,line:LINE,process:PROC});await loadStopHistory();toast('ลบแล้ว / Deleted');}
  catch(e){$('stop-history-message').textContent=e.status===404||e.status===405?'Delete: server update required':'Delete: '+e.message;}
  finally{stopDeleting=false;}
 }
 $('stop-history-date').onchange=loadStopHistory;$('stop-history-refresh').onclick=loadStopHistory;
 function error(message){$('event-error').textContent=message||'';$('event-error').hidden=!message;}
 async function api(path,body){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  try{const r=await fetch(API+path,{method:body?'POST':'GET',cache:'no-store',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:controller.signal});const value=await r.json();if(!r.ok){const e=new Error(value.error||`HTTP ${r.status}`);e.status=r.status;throw e;}return value;}
  catch(e){if(e.name==='AbortError')throw new Error('Connection timed out. Retry Save.');throw e;}finally{clearTimeout(timer);}
 }
 function applyModel(){
  const m=state.run?.targetModel||state.currentModel;if(!m||editingId!==null||pendingProduction)return;
  selPlant=plants.find(p=>p.id===m.plantId)||{id:m.plantId,name:m.plantName,models:[]};
  selModel=selPlant.models?.find(x=>x.id===m.modelId)||{id:m.modelId,name:m.modelName};
  $('mb-plant').textContent=selPlant.name;$('mb-model').textContent=selModel.name;$('mb-model').className='mb-model';
  try{localStorage.setItem(LS_KEY,JSON.stringify({plantId:m.plantId,modelId:m.modelId}));}catch{}
  renderQty();
 }
 function modelOptions(){
  $('current-model-options').innerHTML=[...new Set(plants.flatMap(p=>(p.models||[]).map(m=>m.name)))].map(m=>`<option value="${esc(m)}">`).join('');
  $('event-target-plant-name').textContent=targetSelection?.plantName||'Plant';
  $('event-target-model-name').textContent=targetSelection?.modelName||'เลือกโรงงานและรุ่น / Select Plant & Model';
  $('event-target-model-name').className='mb-model'+(targetSelection?'':' empty');
  $('event-target-pick').disabled=posting||!!retryBody;
  if(!currentDirty&&!retryBody)$('event-current-model').value=state.currentModel?.modelName||'';
 }
 function minuteButtons(){
  const input=$('event-minutes'),locked=posting||!!retryBody||input.disabled;
  $('minutes-up').disabled=locked||input.valueAsNumber>=1440;
  $('minutes-down').disabled=locked||input.valueAsNumber<=1;
 }
 for(const [id,step] of [['minutes-up',1],['minutes-down',-1]])$(id).onclick=()=>{
  if(posting||retryBody||$('event-minutes').disabled)return;
  const input=$('event-minutes');
  if(!Number.isFinite(input.valueAsNumber))input.value='1';
  else{input.stepUp(step);input.value=String(Math.max(1,Math.min(1440,input.valueAsNumber)));}
  minuteButtons();
 };
 $('event-minutes').oninput=minuteButtons;
 function paint(){
  minuteButtons();
  const active=state.run;
  modelOptions();
  $('event-status').textContent=active?`กำลังผลิต / Producing · ${active.toModel} · เริ่ม / Start ${time(active.start)}`:'';
  $('complete-change').disabled=!active||editingId!==null;
  if(!active||editingId!==null)$('complete-change').checked=false;
  $('change-start-hint').textContent=active?'ติ๊กเมื่อป้อนบอร์ดสุดท้าย / Check when the last board enters.':'กรุณาบันทึกเวลาเริ่มผลิตก่อน / Save Start Production first';
  if(state.handoff&&active)$('event-status').textContent+='\n■ Last board marked · รอบอร์ดสุดท้ายถึงด้านหลัง';
  $('handoff-current').textContent=active?`Now · ${active.toModel} · ${time(active.start)}`:state.handoff?.end_at?`Ended · ${time(state.handoff.end_at)}`:'No active model';
  $('handoff-next').textContent=state.handoff?.nextModel?`▶ First board · ${state.handoff.nextModel.plantName} / ${state.handoff.nextModel.modelName}`:state.handoff?.end_at?'Waiting for first board / รอบอร์ดแรกจากด้านหน้า':active?'Waiting for last board / รอบอร์ดสุดท้าย':'Start the first model';
  $('handoff-end').hidden=!(active&&state.handoff&&!state.handoff.end_at);
  $('handoff-end').disabled=posting;
  $('handoff-start').hidden=!(state.handoff?.end_at&&state.handoff?.nextModel&&!active);
  $('handoff-start').disabled=posting;
  $('handoff-initial').hidden=!!active||!!state.handoff;
  $('first-board-panel').hidden=mode!=='production'||!state.handoff?.end_at||!!state.run;
  document.body.classList.toggle('awaiting-first-board',!!state.handoff?.end_at&&!state.run);
  $('first-board-hint').textContent=state.handoff?.nextModel?'▶ First board registered · Back: press Start Production on arrival / บันทึกบอร์ดแรกแล้ว รอด้านหลัง':'เลือกรุ่นเมื่อป้อนบอร์ดแรก / Select model when the first board enters.';
  $('first-model-pick').textContent=nextSelection?`${nextSelection.plantName} / ${nextSelection.modelName} ›`:'เลือกโมเดล / Select Model ›';
  $('first-board-save').disabled=posting||!nextSelection;
  $('go-production-start').textContent=active?'เลือกรุ่นที่กำลังผลิต / Use active model':'เริ่มผลิต / Start Production';
  $('production-start-required').hidden=mode!=='production'||canProduce();
  renderQty();
  const recommended=active?.targetModel||state.currentModel;
  $('recommended-model').hidden=!recommended;
  $('recommended-model').textContent=recommended?`รุ่นแนะนำ / Recommended · ${recommended.plantName} / ${recommended.modelName}`:'';
  $('event-active').textContent=mode==='changeover'&&active?`เริ่มแล้ว / Started ${time(active.start)}\nจบรุ่นในหน้า Production ก่อนเริ่มรุ่นใหม่ / End this model in Production before the next start.`:'';
  $('event-save').disabled=posting||(mode==='changeover'&&!!active&&!retryBody);
 }
 async function refresh(recommend=false){
  const n=++requestNumber;
  try{const result=await api(`/state?line=${encodeURIComponent(LINE)}&process=${encodeURIComponent(PROC)}`);if(n!==requestNumber)return;state=result;ready=true;paint();if(recommend&&!userSelected&&qtyStr==='0')applyModel();}
  catch(e){ready=false;paint();error('Events: '+e.message);}
 }
 function show(next){
  mode=next;document.body.dataset.entryMode=mode;$('entry-menu').hidden=mode!=='menu';$('entry-back').hidden=mode==='menu';$('handoff-panel').hidden=mode!=='handoff';$('event-panel').hidden=!['changeover','stop'].includes(mode);$('stop-history').hidden=mode!=='stop';error('');
  currentDirty=false;
  $('event-title').textContent=mode==='stop'?'หยุดไลน์ / Line Stop':'เริ่มผลิต / Start Production';$('event-start-label').hidden=mode!=='changeover';$('event-start').required=mode==='changeover';$('event-minutes-label').hidden=mode!=='stop';$('event-minutes').required=mode==='stop';
  $('event-target-fields').hidden=mode!=='changeover';
  $('event-current-model').closest('label').hidden=mode==='changeover';$('event-current-model').required=mode==='stop';
  $('event-remark').closest('label').hidden=mode==='changeover';
  if(mode==='changeover'&&!retryBody)$('event-start').value=localInput();
  if(mode==='stop'&&!retryBody&&!$('event-minutes').value)$('event-minutes').value='1';
  if(retryBody&&retryBody.kind===mode){$('event-start').value=retryBody.start?new Date(Date.parse(retryBody.start)+7*3600000).toISOString().slice(0,16):localInput();$('event-minutes').value=retryBody.minutes||'';$('event-remark').value=retryBody.remark;$('event-current-model').value=retryBody.fromModel||'';targetSelection=retryBody.targetModel?{...retryBody.targetModel,modelName:retryBody.toModel}:null;}
  for(const id of ['event-start','event-minutes','event-remark','event-current-model','event-target-pick'])$(id).disabled=!!retryBody;
  if(retryBody&&retryBody.kind!==mode&&mode!=='menu'&&mode!=='production'){error('Retry the pending '+retryBody.kind+' entry first.');$('event-save').disabled=true;return;}
  paint();refresh(mode==='production');
  if(mode==='stop'){if(!$('stop-history-date').value)$('stop-history-date').value=stopDay();loadStopHistory();}
 }
 $('entry-menu').onclick=e=>{const b=e.target.closest('[data-entry]');if(b)show(b.dataset.entry);};$('entry-back').onclick=()=>{if(!posting)show('menu');};
 $('complete-change').onchange=()=>{paint();renderQty();};
 $('first-model-pick').onclick=()=>openSheet((plant,model)=>{nextSelection={plantId:plant.id,plantName:plant.name,modelId:model.id,modelName:model.name};paint();},nextSelection?{id:nextSelection.modelId,name:nextSelection.modelName}:null);
 $('first-board-save').onclick=async()=>{
  if(posting||!state.handoff?.end_at||!nextSelection)return;
  posting=true;paint();$('first-board-error').textContent='';
  try{await api('/handoff/first',{line:LINE,process:PROC,runId:state.handoff.run_id,nextModel:nextSelection});await refresh(false);toast('บันทึกบอร์ดแรกแล้ว / First board registered');}
  catch(e){$('first-board-error').textContent=e.message;await refresh(false);}finally{posting=false;paint();}
 };
 $('handoff-initial').onclick=()=>show('changeover');
 $('handoff-end').onclick=async()=>{
  if(posting||!state.run||!state.handoff)return;
  if(!confirm(`■ Last board · ${state.run.toModel}\nEnd Production / จบการผลิต?`))return;
  posting=true;paint();$('handoff-error').textContent='';
  try{await api('/handoff/end',{line:LINE,process:PROC,runId:state.handoff.run_id});await refresh(false);toast('จบรุ่นแล้ว / End confirmed');}
  catch(e){$('handoff-error').textContent=e.message;await refresh(false);}finally{posting=false;paint();}
 };
 $('handoff-start').onclick=async()=>{
  if(posting||!state.handoff?.end_at||!state.handoff?.nextModel)return;
  posting=true;paint();$('handoff-error').textContent='';
  const key='handoff-start:'+LINE+':'+PROC+':'+state.handoff.run_id;
  let id=sessionStorage.getItem(key);if(!id){id=crypto.randomUUID();sessionStorage.setItem(key,id);}
  try{await api('/handoff/start',{id,line:LINE,process:PROC,runId:state.handoff.run_id});sessionStorage.removeItem(key);nextSelection=null;await refresh(false);show('menu');toast('เริ่มผลิตแล้ว / Started');}
  catch(e){$('handoff-error').textContent=e.message;await refresh(false);}finally{posting=false;paint();}
 };
 $('recommended-model').onclick=()=>{userSelected=true;applyModel();};
 $('event-current-model').oninput=()=>{currentDirty=true;};
 $('event-target-pick').onclick=()=>{
  if(posting||retryBody)return;
  openSheet((plant,model)=>{
   targetSelection={plantId:plant.id,plantName:plant.name,modelId:model.id,modelName:model.name};
   modelOptions();
  },targetSelection?{id:targetSelection.modelId,name:targetSelection.modelName}:null);
 };
 $('event-form').onsubmit=async e=>{
  e.preventDefault();if(posting||!['changeover','stop'].includes(mode))return;
  if(retryBody&&retryBody.kind!==mode)return;
  if(!retryBody){
   const body={id:crypto.randomUUID(),line:LINE,process:PROC,kind:mode,remark:$('event-remark').value.trim(),fromModel:$('event-current-model').value.trim()};
   if(mode==='stop'&&!body.fromModel){error('ระบุรุ่นปัจจุบัน / Enter current model');return;}
   if(mode==='changeover'){
    if(!targetSelection?.plantId||!targetSelection?.modelName){error('เลือกโรงงานและรุ่นที่จะเริ่ม / Select Plant and Start Model');return;}
    body.toModel=targetSelection.modelName;body.targetModel={...targetSelection};
   }
   if(mode==='changeover'){const value=new Date($('event-start').value+':00+07:00');if(!Number.isFinite(value.getTime())){error('Enter start time');return;}body.start=value.toISOString();}
   else body.minutes=Number($('event-minutes').value);
   retryBody=body;try{sessionStorage.setItem(pendingKey,JSON.stringify(body));}catch{}
  }
  posting=true;paint();error('');
  try{const starting=mode==='changeover';await api(starting?'/start':'/'+mode,retryBody);clearRetry();$('event-remark').value='';$('event-minutes').value='';targetSelection=null;userSelected=false;await refresh(false);if(!starting)$('stop-history-date').value=stopDay();show(starting?'production':'stop');toast('บันทึกแล้ว / Saved');}
  catch(e){
   if(e.status===400||e.status===409){clearRetry();await refresh(false);}
   error('ตรวจสอบข้อมูล / Check: '+e.message+' · ลองอีกครั้ง / Retry Save');for(const id of ['event-start','event-minutes','event-remark','event-current-model','event-target-pick'])$(id).disabled=!!retryBody;
  }
  finally{posting=false;paint();}
 };
 function canProduce(){
  if(pendingProduction)return true;
  if(editingId!==null){const original=findRecord(editingId);return !!original&&!!selModel&&!!selPlant;}
  return ready&&!!state.run&&state.run.toModel===selModel?.name&&state.run.targetModel?.plantId===selPlant?.id;
 }
 $('go-production-start').onclick=()=>{if(state.run){applyModel();paint();}else show('changeover');};
 const planKey='handoff-prepare:'+LINE+':'+PROC;
 async function prepareNext(){
  if(!state.run)throw new Error('Current model changed. Reload.');
  const body={line:LINE,process:PROC,runId:state.run.id};
  try{sessionStorage.setItem(planKey,JSON.stringify(body));}catch{}
  await api('/handoff/prepare',body);
  try{sessionStorage.removeItem(planKey);}catch{}
  await refresh(false);
 }
 async function retryPrepared(){
  let body;try{body=JSON.parse(sessionStorage.getItem(planKey)||'null');}catch{}
  if(!body)return;
  try{await api('/handoff/prepare',body);sessionStorage.removeItem(planKey);await refresh(false);}
  catch(e){if(e.status===409){sessionStorage.removeItem(planKey);await refresh(false);}else error('Next model pending: '+e.message);}
 }
 window.ProductionEventsUI={refresh,active:()=>state.run,canProduce,prepareNext,selected:()=>{userSelected=true;},resetSelection:()=>{userSelected=false;applyModel();}};
 if(retryBody)show(retryBody.kind);else refresh(true);
 retryPrepared();
 setInterval(()=>refresh(false),30000);
})();
