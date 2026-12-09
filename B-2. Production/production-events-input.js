'use strict';
(()=>{
 const $=id=>document.getElementById(id),API=`https://${TUNNEL}/api/production/events`;
 let state={active:null,currentModel:null},mode='menu',userSelected=false,requestNumber=0,posting=false;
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
  const m=state.currentModel;if(!m||editingId!==null||pendingProduction)return;
  selPlant=plants.find(p=>p.id===m.plantId)||{id:m.plantId,name:m.plantName,models:[]};
  selModel=selPlant.models?.find(x=>x.id===m.modelId)||{id:m.modelId,name:m.modelName};
  $('mb-plant').textContent=selPlant.name;$('mb-model').textContent=selModel.name;$('mb-model').className='mb-model';
  try{localStorage.setItem(LS_KEY,JSON.stringify({plantId:m.plantId,modelId:m.modelId}));}catch{}
  renderQty();
 }
 function paint(){
  const active=state.active;
  $('event-status').textContent=active?`Model Change · ${time(active.start)} → In progress`:'';
  $('complete-change').disabled=!active||editingId!==null;
  if(!active||editingId!==null)$('complete-change').checked=false;
  $('change-start-hint').textContent=active?`Start ${time(active.start)} · End = production save time`:'Start Model Change from the menu first';
  $('recommended-model').hidden=!state.currentModel;
  $('recommended-model').textContent=state.currentModel?`Recommended · ${state.currentModel.plantName} / ${state.currentModel.modelName}`:'';
  $('event-active').textContent=mode==='changeover'&&active?`Started ${time(active.start)}\nComplete with the checkbox in Production.`:'';
  $('event-save').disabled=posting||(mode==='changeover'&&!!active&&!retryBody);
 }
 async function refresh(recommend=false){
  const n=++requestNumber;
  try{const result=await api(`/state?line=${encodeURIComponent(LINE)}&process=${encodeURIComponent(PROC)}`);if(n!==requestNumber)return;state=result;paint();if(recommend&&!userSelected&&qtyStr==='0')applyModel();}
  catch(e){error('Events: '+e.message);}
 }
 function show(next){
  mode=next;document.body.dataset.entryMode=mode;$('entry-menu').hidden=mode!=='menu';$('entry-back').hidden=mode==='menu';$('event-panel').hidden=!['changeover','stop'].includes(mode);error('');
  $('event-title').textContent=mode==='stop'?'Line Stop':'Model Change';$('event-start-label').hidden=mode!=='changeover';$('event-start').required=mode==='changeover';$('event-minutes-label').hidden=mode!=='stop';$('event-minutes').required=mode==='stop';
  if(mode==='changeover'&&!retryBody)$('event-start').value=localInput();
  if(retryBody&&retryBody.kind===mode){$('event-start').value=retryBody.start?new Date(Date.parse(retryBody.start)+7*3600000).toISOString().slice(0,16):localInput();$('event-minutes').value=retryBody.minutes||'';$('event-remark').value=retryBody.remark;}
  for(const id of ['event-start','event-minutes','event-remark'])$(id).disabled=!!retryBody;
  if(retryBody&&retryBody.kind!==mode&&mode!=='menu'&&mode!=='production'){error('Retry the pending '+retryBody.kind+' entry first.');$('event-save').disabled=true;return;}
  paint();refresh(mode==='production');
 }
 $('entry-menu').onclick=e=>{const b=e.target.closest('[data-entry]');if(b)show(b.dataset.entry);};$('entry-back').onclick=()=>{if(!posting)show('menu');};
 $('recommended-model').onclick=()=>{userSelected=true;applyModel();};
 $('event-form').onsubmit=async e=>{
  e.preventDefault();if(posting||!['changeover','stop'].includes(mode))return;
  if(retryBody&&retryBody.kind!==mode)return;
  if(!retryBody){
   const body={id:crypto.randomUUID(),line:LINE,process:PROC,kind:mode,remark:$('event-remark').value.trim()};
   if(mode==='changeover'){const value=new Date($('event-start').value+':00+07:00');if(!Number.isFinite(value.getTime())){error('Enter start time');return;}body.start=value.toISOString();}
   else body.minutes=Number($('event-minutes').value);
   retryBody=body;try{sessionStorage.setItem(pendingKey,JSON.stringify(body));}catch{}
  }
  posting=true;paint();error('');
  try{await api('/'+mode,retryBody);clearRetry();$('event-remark').value='';$('event-minutes').value='';await refresh(false);show('menu');toast('Saved');}
  catch(e){
   if(e.status===400||e.status===409){clearRetry();await refresh(false);}
   error(e.message+' · Retry Save');for(const id of ['event-start','event-minutes','event-remark'])$(id).disabled=!!retryBody;
  }
  finally{posting=false;paint();}
 };
 window.ProductionEventsUI={refresh,active:()=>state.active,selected:()=>{userSelected=true;}};
 if(retryBody)show(retryBody.kind);else refresh(true);
 setInterval(()=>refresh(false),30000);
})();
