'use strict';
(()=>{
 const $=id=>document.getElementById(id),API=`https://${TUNNEL}/api/production/events`;
 let state={active:null,run:null,currentModel:null},mode='menu',userSelected=false,requestNumber=0,posting=false,ready=false;
 let currentDirty=false,targetSelection=null;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const pendingKey='line-event-pending:'+LINE+':'+PROC;
 let retryBody=null;try{retryBody=JSON.parse(sessionStorage.getItem(pendingKey)||'null');}catch{}
 function clearRetry(){retryBody=null;try{sessionStorage.removeItem(pendingKey);}catch{}}
 const localInput=()=>new Date(Date.now()+7*3600000).toISOString().slice(0,16);
 const time=v=>new Date(v).toLocaleString('en-GB',{timeZone:'Asia/Bangkok',hour:'2-digit',minute:'2-digit',hour12:false});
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
  $('change-start-hint').textContent=active?'ติ๊กเฉพาะเมื่อรุ่นนี้จบ ใส่จำนวนที่ยังไม่ได้บันทึก / Tick only when this model ends. Enter remaining unreported quantity.':'กรุณาบันทึกเวลาเริ่มผลิตก่อน / Save Start Production first';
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
  mode=next;document.body.dataset.entryMode=mode;$('entry-menu').hidden=mode!=='menu';$('entry-back').hidden=mode==='menu';$('event-panel').hidden=!['changeover','stop'].includes(mode);error('');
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
 }
 $('entry-menu').onclick=e=>{const b=e.target.closest('[data-entry]');if(b)show(b.dataset.entry);};$('entry-back').onclick=()=>{if(!posting)show('menu');};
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
  try{const starting=mode==='changeover';await api(starting?'/start':'/'+mode,retryBody);clearRetry();$('event-remark').value='';$('event-minutes').value='';targetSelection=null;userSelected=false;await refresh(false);show(starting?'production':'menu');toast('บันทึกแล้ว / Saved');}
  catch(e){
   if(e.status===400||e.status===409){clearRetry();await refresh(false);}
   error('ตรวจสอบข้อมูล / Check: '+e.message+' · ลองอีกครั้ง / Retry Save');for(const id of ['event-start','event-minutes','event-remark','event-current-model','event-target-pick'])$(id).disabled=!!retryBody;
  }
  finally{posting=false;paint();}
 };
 function canProduce(){
  if(pendingProduction)return true;
  if(editingId!==null){const original=records.find(r=>r.id===editingId);return !!original&&!!selModel&&!!selPlant;}
  if(!ready||!selModel||!selPlant)return false;
  if(state.run?.toModel===selModel.name&&state.run.targetModel?.plantId===selPlant.id)return true;
  if(state.run?.toModel===selModel.name)return false;
  if(!state.run&&state.currentModel?.modelName===selModel.name&&state.currentModel?.plantId===selPlant.id)return false;
  return true;
 }
 $('go-production-start').onclick=()=>{if(state.run){applyModel();paint();}else show('changeover');};
 $('complete-change').onchange=()=>renderQty();
 window.ProductionEventsUI={refresh,active:()=>state.run,canProduce,selected:()=>{userSelected=true;}};
 if(retryBody)show(retryBody.kind);else refresh(true);
 setInterval(()=>refresh(false),30000);
})();
