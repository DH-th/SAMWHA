'use strict';
(()=>{
 const $=id=>document.getElementById(id),API=`https://${TUNNEL}/api/production/events`;
 let state={active:null,currentModel:null},mode='menu',userSelected=false,requestNumber=0,posting=false;
 let currentDirty=false;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const pendingKey='line-event-pending:'+LINE+':'+PROC;
 let retryBody=null;try{retryBody=JSON.parse(sessionStorage.getItem(pendingKey)||'null');}catch{}
 function clearRetry(){retryBody=null;try{sessionStorage.removeItem(pendingKey);}catch{}}
 const localInput=()=>new Date(Date.now()+7*3600000).toISOString().slice(0,16);
 const time=v=>new Date(v).toLocaleString('en-GB',{timeZone:'Asia/Bangkok',hour12:false});
 function error(message){$('event-error').textContent=message||'';$('event-error').hidden=!message;}
 async function api(path,body){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  try{const r=await fetch(API+path,{method:body?'POST':'GET',cache:'no-store',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:controller.signal});const value=await r.json();if(!r.ok){const e=new Error(value.error||`HTTP ${r.status}`);e.status=r.status;throw e;}return value;}
  catch(e){if(e.name==='AbortError')throw new Error('Connection timed out. Retry Save.');throw e;}finally{clearTimeout(timer);}
 }
 function applyModel(){
  const m=state.active?.targetModel||state.currentModel;if(!m||editingId!==null||pendingProduction)return;
  selPlant=plants.find(p=>p.id===m.plantId)||{id:m.plantId,name:m.plantName,models:[]};
  selModel=selPlant.models?.find(x=>x.id===m.modelId)||{id:m.modelId,name:m.modelName};
  $('mb-plant').textContent=selPlant.name;$('mb-model').textContent=selModel.name;$('mb-model').className='mb-model';
  try{localStorage.setItem(LS_KEY,JSON.stringify({plantId:m.plantId,modelId:m.modelId}));}catch{}
  renderQty();
 }
 function modelOptions(){
  const selected=$('event-target-plant').value||retryBody?.targetModel?.plantId||state.currentModel?.plantId||'';
  $('event-target-plant').innerHTML='<option value="">เลือกโรงงาน / Plant</option>'+plants.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  $('event-target-plant').value=selected;
  const p=plants.find(p=>p.id===$('event-target-plant').value);
  $('current-model-options').innerHTML=[...new Set(plants.flatMap(p=>(p.models||[]).map(m=>m.name)))].map(m=>`<option value="${esc(m)}">`).join('');
  $('target-model-options').innerHTML=(p?.models||[]).map(m=>`<option value="${esc(m.name)}">`).join('');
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
  const active=state.active;
  modelOptions();
  $('event-status').textContent=active?`กำลังเปลี่ยนรุ่น / Model Change · ${active.fromModel||'—'} → ${active.toModel||'—'}\n${time(active.start)} → กำลังดำเนินการ / In progress`:'';
  $('complete-change').disabled=!active||editingId!==null;
  if(!active||editingId!==null)$('complete-change').checked=false;
  $('change-start-hint').textContent=active?`เริ่ม / Start ${time(active.start)} · จบเมื่อบันทึกยอดผลิต / End on production save`:'เริ่มเปลี่ยนรุ่นจากเมนูก่อน / Start Model Change from menu';
  const recommended=active?.targetModel||state.currentModel;
  $('recommended-model').hidden=!recommended;
  $('recommended-model').textContent=recommended?`รุ่นแนะนำ / Recommended · ${recommended.plantName} / ${recommended.modelName}`:'';
  $('event-active').textContent=mode==='changeover'&&active?`เริ่มแล้ว / Started ${time(active.start)}\nติ๊กเมื่อบันทึกยอดผลิต / Complete in Production.`:'';
  $('event-save').disabled=posting||(mode==='changeover'&&!!active&&!retryBody);
 }
 async function refresh(recommend=false){
  const n=++requestNumber;
  try{const result=await api(`/state?line=${encodeURIComponent(LINE)}&process=${encodeURIComponent(PROC)}`);if(n!==requestNumber)return;state=result;paint();if(recommend&&!userSelected&&qtyStr==='0')applyModel();}
  catch(e){error('Events: '+e.message);}
 }
 function show(next){
  mode=next;document.body.dataset.entryMode=mode;$('entry-menu').hidden=mode!=='menu';$('entry-back').hidden=mode==='menu';$('event-panel').hidden=!['changeover','stop'].includes(mode);error('');
  currentDirty=false;
  $('event-title').textContent=mode==='stop'?'หยุดไลน์ / Line Stop':'เปลี่ยนรุ่น / Model Change';$('event-start-label').hidden=mode!=='changeover';$('event-start').required=mode==='changeover';$('event-minutes-label').hidden=mode!=='stop';$('event-minutes').required=mode==='stop';
  $('event-target-fields').hidden=mode!=='changeover';$('event-target-model').required=$('event-target-plant').required=mode==='changeover';
  if(mode==='changeover'&&!retryBody)$('event-start').value=localInput();
  if(mode==='stop'&&!retryBody&&!$('event-minutes').value)$('event-minutes').value='1';
  if(retryBody&&retryBody.kind===mode){$('event-start').value=retryBody.start?new Date(Date.parse(retryBody.start)+7*3600000).toISOString().slice(0,16):localInput();$('event-minutes').value=retryBody.minutes||'';$('event-remark').value=retryBody.remark;$('event-current-model').value=retryBody.fromModel||'';$('event-target-model').value=retryBody.toModel||'';}
  for(const id of ['event-start','event-minutes','event-remark','event-current-model','event-target-model','event-target-plant'])$(id).disabled=!!retryBody;
  if(retryBody&&retryBody.kind!==mode&&mode!=='menu'&&mode!=='production'){error('Retry the pending '+retryBody.kind+' entry first.');$('event-save').disabled=true;return;}
  paint();refresh(mode==='production');
 }
 $('entry-menu').onclick=e=>{const b=e.target.closest('[data-entry]');if(b)show(b.dataset.entry);};$('entry-back').onclick=()=>{if(!posting)show('menu');};
 $('recommended-model').onclick=()=>{userSelected=true;applyModel();};
 $('event-current-model').oninput=()=>{currentDirty=true;};
 $('event-target-plant').onchange=()=>{$('event-target-model').value='';modelOptions();};
 $('event-form').onsubmit=async e=>{
  e.preventDefault();if(posting||!['changeover','stop'].includes(mode))return;
  if(retryBody&&retryBody.kind!==mode)return;
  if(!retryBody){
   const body={id:crypto.randomUUID(),line:LINE,process:PROC,kind:mode,remark:$('event-remark').value.trim(),fromModel:$('event-current-model').value.trim()};
   if(!body.fromModel){error('ระบุรุ่นปัจจุบัน / Enter current model');return;}
   if(mode==='changeover'){
    const p=plants.find(p=>p.id===$('event-target-plant').value),name=$('event-target-model').value.trim();
    if(!p||!name){error('เลือกโรงงานและรุ่นที่จะเริ่ม / Select Plant and Start Model');return;}
    const m=p.models?.find(m=>m.name.toUpperCase()===name.toUpperCase());
    body.toModel=m?.name||name;body.targetModel={plantId:p.id,plantName:p.name,modelId:m?.id||'_direct_',modelName:body.toModel};
   }
   if(mode==='changeover'){const value=new Date($('event-start').value+':00+07:00');if(!Number.isFinite(value.getTime())){error('Enter start time');return;}body.start=value.toISOString();}
   else body.minutes=Number($('event-minutes').value);
   retryBody=body;try{sessionStorage.setItem(pendingKey,JSON.stringify(body));}catch{}
  }
  posting=true;paint();error('');
  try{await api('/'+mode,retryBody);clearRetry();$('event-remark').value='';$('event-minutes').value='';$('event-target-model').value='';userSelected=false;await refresh(false);show('menu');toast('บันทึกแล้ว / Saved');}
  catch(e){
   if(e.status===400||e.status===409){clearRetry();await refresh(false);}
   error('ตรวจสอบข้อมูล / Check: '+e.message+' · ลองอีกครั้ง / Retry Save');for(const id of ['event-start','event-minutes','event-remark','event-current-model','event-target-model','event-target-plant'])$(id).disabled=!!retryBody;
  }
  finally{posting=false;paint();}
 };
 window.ProductionEventsUI={refresh,active:()=>state.active,selected:()=>{userSelected=true;}};
 if(retryBody)show(retryBody.kind);else refresh(true);
 setInterval(()=>refresh(false),30000);
})();
