 'use strict';
(()=>{
 const $=id=>document.getElementById(id),API='https://server.samhwa.cloud/api/production/events',fields=['start','end','line','process','shift','model','type_id'];
 const params=new URLSearchParams(location.search),prodDate=()=>new Date(Date.now()-3600000).toISOString().slice(0,10);
 let result=null,loadedQuery=null,generation=0,page=0,exporting=false;
 function message(text,bad=false){$('message').textContent=text;$('message').className=bad?'error':'';}
 function invalidate(){generation++;result=null;loadedQuery=null;$('export-ng').disabled=true;$('search').disabled=false;for(const id of ['total','day','night'])$(id).textContent='—';for(const id of ['items','groups','days','records'])$(id).replaceChildren();$('record-page').textContent='';$('prev').disabled=$('next').disabled=true;}
 function table(id,rows,keys){
  const elements=rows.map(r=>{const tr=document.createElement('tr');for(const key of keys){const td=document.createElement('td');td.textContent=r[key]??'';tr.append(td);}return tr;});
  if(!elements.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=keys.length;td.textContent='ไม่มีข้อมูล / No records';tr.append(td);elements.push(tr);}$ (id).replaceChildren(...elements);
 }
 function records(){
  const rows=result?.records||[];table('records',rows.slice(page*100,(page+1)*100).map(r=>({...r,qty:r.qty??'—',stamp:new Date(r.created).toLocaleString('en-GB',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})})),['prod_date','stamp','shift','line','process','model','type_name','remark','qty']);
  $('record-page').textContent=rows.length?`${page*100+1}–${Math.min((page+1)*100,rows.length)} / ${rows.length}`:'0';$('prev').disabled=page===0;$('next').disabled=(page+1)*100>=rows.length;
 }
 function options(id,items){const selected=$(id).value;$(id).replaceChildren(new Option('All',''),...items.map(t=>new Option(t.name,t.id)));if(selected&&!items.some(t=>t.id===selected))$(id).add(new Option(selected,selected));$(id).value=selected;}
 async function load(){
  if(!$('filters').reportValidity())return;invalidate();const mine=generation;const query=new URLSearchParams(fields.map(id=>[id,$(id).value.trim()]));$('search').disabled=true;message('กำลังโหลด / Loading…');
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),30000);
  try{const response=await fetch(API+'/ng-report?'+query,{cache:'no-store',signal:ctrl.signal}),data=await response.json();if(!response.ok)throw new Error(data.error||`HTTP ${response.status}`);if(mine!==generation)return;
   result=data;loadedQuery=query.toString();page=0;for(const id of ['total','day','night'])$(id).textContent=data[id].toLocaleString();
   table('items',data.items,['type_name','total','day','night']);table('groups',data.groups,['line','process','model','type_name','total','day','night']);table('days',data.days,['prod_date','total','day','night']);records();
   options('line',data.options.lines.map(v=>({id:v,name:v})));const types=new Map();for(const t of data.options.types){types.set(t.id,types.has(t.id)?types.get(t.id)+' / '+t.name:t.name);}options('type_id',[...types].map(([id,name])=>({id,name})));
   $('models').replaceChildren(...data.options.models.map(v=>new Option(v,v)));$('export-ng').disabled=exporting||!data.records.length;message(`${data.total.toLocaleString()} PCS`+(data.missingQty?` · ไม่ระบุจำนวน / Missing qty: ${data.missingQty} records (excluded)` :''));
  }catch(e){if(mine===generation)message(e.name==='AbortError'?'หมดเวลา / Timeout':e.message,true);}finally{clearTimeout(timer);if(mine===generation)$('search').disabled=false;}
 }
 $('filters').onsubmit=e=>{e.preventDefault();load();};for(const id of fields)$(id).addEventListener('input',()=>{invalidate();message('ค้นหา / Press Search');});
 $('today').onclick=()=>{$('start').value=$('end').value=prodDate();load();};$('month').onclick=()=>{$('end').value=prodDate();$('start').value=prodDate().slice(0,7)+'-01';load();};
 $('prev').onclick=()=>{if(page>0){page--;records();}};$('next').onclick=()=>{if(result&&(page+1)*100<result.records.length){page++;records();}};
 $('export-ng').onclick=async()=>{
  if(!loadedQuery||exporting)return;const query=loadedQuery,filters=result.filters;exporting=true;$('export-ng').disabled=true;
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),60000);
  try{const response=await fetch(API+'/ng-export?'+query,{cache:'no-store',signal:ctrl.signal});if(!response.ok){const data=await response.json();throw new Error(data.error||`HTTP ${response.status}`);}
   const url=URL.createObjectURL(await response.blob()),link=document.createElement('a');link.href=url;link.download=`NG_${filters.start}_${filters.end}.xlsx`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){message(e.name==='AbortError'?'Excel · Timeout':e.message,true);}finally{clearTimeout(timer);exporting=false;$('export-ng').disabled=!result?.records.length;}
 };
 $('start').value=prodDate().slice(0,7)+'-01';$('end').value=prodDate();if(params.get('line')){$('line').add(new Option(params.get('line'),params.get('line')));$('line').value=params.get('line');}if(['S1','S2'].includes(params.get('process')))$('process').value=params.get('process');
 if(params.get('line')&&params.get('process')){$('ng-entry').hidden=false;$('ng-entry').href='input.html?'+new URLSearchParams({line:params.get('line'),process:params.get('process'),entry:'ng'});}
 load();
})();
