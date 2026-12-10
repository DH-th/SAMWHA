/* NG entry and shared server-side NG list. */
'use strict';
(()=>{
 const $=id=>document.getElementById(id),base=`https://${TUNNEL}/api/production/events`;
 $('ng-stats-link').href='ng-stats.html?'+new URLSearchParams({line:LINE,process:PROC});
 const key='production-ng-pending:'+LINE;
 let selectedProcess=['S1','S2'].includes(PROC)?PROC:'S1';$('ng-process').value=selectedProcess;
 let types=[],model=null,pending=null,busy=false,editing=false,chosen=false,openVersion=0;
 try{pending=JSON.parse(sessionStorage.getItem(key)||'null');}catch{}
 if(pending&&['S1','S2'].includes(pending.process)){selectedProcess=pending.process;$('ng-process').value=selectedProcess;}
 async function api(path,body){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  try{
   const r=await fetch(base+path,{method:body?'POST':'GET',cache:'no-store',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:controller.signal});
   const value=await r.json();if(!r.ok){const e=new Error(value.error||`HTTP ${r.status}`);e.status=r.status;throw e;}return value;
  }finally{clearTimeout(timer);}
 }
 function message(e){return e.name==='AbortError'?'หมดเวลา / Timeout · Retry Save':e.message;}
 function clock(){
  const now=new Date(),hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bangkok',hour:'2-digit',hourCycle:'h23'}).format(now));
  $('ng-shift').textContent=hour>=8&&hour<20?'DAY':'NIGHT';$('ng-line').textContent=LINE+' · '+selectedProcess;
 }
 function paint(){
  const selected=pending?.typeId||$('ng-type').value;
  $('ng-type').replaceChildren(new Option('เลือก / Select NG',''),...types.map(t=>new Option(t.name,t.id)));
  if(pending&&!types.some(t=>t.id===pending.typeId))$('ng-type').add(new Option('NG · Pending',pending.typeId));
  $('ng-type').value=selected;
  $('ng-model').textContent=pending?.model||model?.modelName||'เลือกโรงงานและรุ่น / Select Plant & Model ›';
  if(pending){$('ng-remark').value=pending.remark||'';$('ng-qty').value=pending.qty??'';}
  $('ng-process').disabled=busy||!!pending;
  $('ng-qty').disabled=busy||!!pending;
  $('ng-remark').disabled=busy||!!pending;
  $('ng-type').disabled=busy||!!pending;$('ng-model').disabled=busy||!!pending;$('ng-edit').disabled=busy||!!pending;
  $('ng-save').disabled=busy||(!pending&&!types.length);$('ng-save').textContent=pending?'ลองอีกครั้ง / Retry Save':'บันทึก / Save';
 }
 async function history(){
  const rows=await api(`/ng?line=${encodeURIComponent(LINE)}&process=${encodeURIComponent(selectedProcess)}`);
  $('ng-records').replaceChildren(...rows.map(r=>{const row=document.createElement('div');row.className='ng-record';
   const title=document.createElement('b');title.textContent=r.model+' · '+r.type_name+' · '+(r.qty==null?'ไม่ระบุจำนวน / Missing qty':r.qty+' PCS');
   const detail=document.createElement('small');detail.textContent=new Date(r.created).toLocaleString('en-GB',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})+' · '+r.shift;row.append(title,detail);if(r.remark){const note=document.createElement('p');note.className='ng-remark-text';note.textContent=r.remark;row.append(note);}return row;}));
 }
 async function open(){
  const version=++openVersion;chosen=false;if(!pending)model=null;
  $('ng-panel').hidden=false;$('ng-error').textContent='';clock();paint();
  const results=await Promise.allSettled([api('/ng-types'),api(`/state?line=${encodeURIComponent(LINE)}&process=${encodeURIComponent(selectedProcess)}`),history()]);
  if(version!==openVersion)return;
  if(results[0].status==='fulfilled')types=results[0].value;
  if(results[1].status==='fulfilled'&&!chosen)model=results[1].value.currentModel||null;
  const failed=results.find(r=>r.status==='rejected');if(failed)$('ng-error').textContent=message(failed.reason);
  paint();
 }
 $('ng-process').onchange=()=>{if(pending)return;selectedProcess=$('ng-process').value;model=null;chosen=false;clock();open();};
 $('entry-menu').addEventListener('click',e=>{const button=e.target.closest('[data-entry]');if(!button)return;$('ng-panel').hidden=button.dataset.entry!=='ng';if(button.dataset.entry==='ng')open();});
 $('entry-back').addEventListener('click',()=>{if(!busy)$('ng-panel').hidden=true;});
 $('ng-model').onclick=()=>openSheet((plant,item)=>{model={plantId:plant.id,plantName:plant.name,modelId:item.id,modelName:item.name};chosen=true;paint();},model?{id:model.modelId}:null);
 $('ng-form').onsubmit=async e=>{
  e.preventDefault();if(busy)return;$('ng-error').textContent='';
  if(!pending){
   if(!model?.modelName){$('ng-error').textContent='เลือกรุ่น / Select Model';return;}
   if(!['S1','S2'].includes(selectedProcess)){$('ng-error').textContent='เลือก S1 / S2 · Select Process';return;}
   if(!$('ng-type').value){$('ng-error').textContent='เลือก NG / Select NG';return;}
   if(!Number.isInteger(Number($('ng-qty').value))||Number($('ng-qty').value)<1){$('ng-error').textContent='ระบุจำนวนของเสีย / Enter NG Qty';return;}
   pending={id:crypto.randomUUID(),line:LINE,process:selectedProcess,model:model.modelName,typeId:$('ng-type').value,qty:Number($('ng-qty').value),remark:$('ng-remark').value.trim()};
   try{sessionStorage.setItem(key,JSON.stringify(pending));}catch{}
  }
  busy=true;paint();$('entry-back').disabled=true;
  let saved=false;
  try{await api('/ng',pending);pending=null;sessionStorage.removeItem(key);$('ng-type').value='';$('ng-remark').value='';$('ng-qty').value='';saved=true;toast('บันทึกแล้ว / Saved');}
  catch(e){if(e.status===400||e.status===409){pending=null;sessionStorage.removeItem(key);}$('ng-error').textContent=message(e)+' · ลองอีกครั้ง / Retry Save';}
  finally{busy=false;$('entry-back').disabled=false;paint();}
  if(saved)try{await history();}catch(e){$('ng-error').textContent='บันทึกแล้ว / Saved · History: '+message(e);}
 };
 function list(){
  $('ng-list').replaceChildren(...types.map((t,index)=>{
   const row=document.createElement('div');row.className='ng-list-row';const input=document.createElement('input');input.value=t.name;input.maxLength=100;input.setAttribute('aria-label','NG');
   const save=document.createElement('button');save.textContent='บันทึก / Save';save.type='button';save.onclick=()=>edit({id:t.id,name:input.value,action:'save'});
   const remove=document.createElement('button');remove.textContent='ลบ / Delete';remove.type='button';remove.onclick=()=>{if(confirm('ลบ / Delete: '+t.name+'?'))edit({id:t.id,action:'delete'});};const moves=document.createElement('div');moves.className='ng-order';
   for(const [label,offset,direction] of [['▲',-1,'before'],['▼',1,'after']]){
    const button=document.createElement('button');button.type='button';button.textContent=label;button.dataset.edge=String(index+offset<0||index+offset>=types.length);button.disabled=button.dataset.edge==='true';button.setAttribute('aria-label',offset<0?'ขึ้น / Move up':'ลง / Move down');
    button.onclick=()=>{const target=types[index+offset];if(target)edit({id:t.id,action:'move',targetId:target.id,direction});};moves.append(button);
   }
   row.append(input,moves,save,remove);return row;
  }));
 }
 async function edit(body){
  if(editing)return;editing=true;$('ng-settings-error').textContent='';
  $('ng-settings').querySelectorAll('button,input').forEach(e=>e.disabled=true);
  try{types=await api('/ng-types',body);if(body.id===newId)$('ng-new-name').value='';newId=crypto.randomUUID();list();paint();}
  catch(e){$('ng-settings-error').textContent=message(e);}
  finally{editing=false;$('ng-settings').querySelectorAll('button,input').forEach(e=>e.disabled=e.dataset.edge==='true');}
 }
 let newId=crypto.randomUUID();
 $('ng-edit').onclick=async()=>{
  $('ng-settings').showModal();$('ng-settings-error').textContent='';list();
  try{types=await api('/ng-types');if(!editing){list();paint();}}catch(e){$('ng-settings-error').textContent=message(e);}
 };
 $('ng-close').onclick=()=>$('ng-settings').close();
 $('ng-add-form').onsubmit=e=>{e.preventDefault();edit({id:newId,name:$('ng-new-name').value,action:'save'});};
 if(new URLSearchParams(location.search).get('entry')==='ng')document.querySelector('[data-entry="ng"]').click();
 setInterval(()=>{if(!$('ng-panel').hidden)clock();},1000);
})();
