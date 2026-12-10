'use strict';
(()=>{
 const $=id=>document.getElementById(id),API='https://server.samhwa.cloud/api/production/events';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=v=>Number.isFinite(v)?v.toLocaleString('ko-KR',{maximumFractionDigits:1}):'—';
 const stamp=v=>v?new Date(v).toLocaleString('en-GB',{timeZone:'Asia/Bangkok',hour12:false}):'กำลังดำเนินการ / In progress';
 const typeName=type=>({standard:'รุ่นมาตรฐาน / Standard',nonstandard:'รุ่นไม่มาตรฐาน / Non-standard',unchanged:'รุ่นเดิม / Same model',unknown:'ไม่ระบุ / Unclassified'}[type]||'—');
 const prodDate=()=>new Date(Date.now()-3600000).toISOString().slice(0,10);
 let result=null,generation=0;
 function clear(){$('run-summary').textContent='';result=null;$('export-events').disabled=true;for(const id of ['change-count','change-time','stop-count','stop-time','active-count'])$(id).textContent='—';for(const id of ['line-totals','day-totals','event-records','category-totals','production-runs'])$(id).replaceChildren();}
 function message(text,bad=false){$('event-message').textContent=text;$('event-message').className=bad?'error':'';}
 async function load(){
  const mine=++generation;clear();$('load-events').disabled=true;message('กำลังโหลด / Loading…');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
  try{
   const query=new URLSearchParams({start:$('start').value,end:$('end').value,line:$('line').value.trim(),process:'S1'});
   const response=await fetch(API+'?'+query,{cache:'no-store',signal:controller.signal});const data=await response.json();if(!response.ok)throw new Error(data.error||`HTTP ${response.status}`);if(mine!==generation)return;result=data;
   const runs=data.runs||[];
   $('run-summary').textContent=`${runs.length} runs · ${fmt(runs.reduce((sum,r)=>sum+r.qty,0))} PCS · จำนวนที่บันทึกในช่วงวันที่เลือก / Quantity saved in the selected period`;
   $('production-runs').innerHTML=runs.map(r=>`<tr><td>${esc(r.line)}</td><td>${esc(r.toModel)}</td><td>${stamp(r.start)}</td><td>${stamp(r.end)}</td><td>${fmt(r.minutes)}</td><td>${fmt(r.qty)}</td><td>${typeName(r.changeType)}</td></tr>`).join('')||'<tr><td colspan="7">ไม่มีข้อมูล / No records</td></tr>';
   $('category-totals').innerHTML=(data.categories||[]).map(r=>`<tr><td>${typeName(r.type)}</td><td>${fmt(r.count)}</td><td>${fmt(r.minutes)}</td><td>${fmt(r.count?r.minutes/r.count:null)}</td></tr>`).join('');
   const s=data.summary;$('change-count').textContent=fmt(s.changeovers);$('change-time').textContent=fmt(s.changeMinutes);$('stop-count').textContent=fmt(s.stops);$('stop-time').textContent=fmt(s.stopMinutes);$('active-count').textContent=fmt(s.active);
   $('line-totals').innerHTML=data.lines.sort((a,b)=>a.line.localeCompare(b.line,undefined,{numeric:true})||a.process.localeCompare(b.process)).map(r=>`<tr><td>${esc(r.line)}</td><td>${esc(r.process)}</td>${[r.changeovers,r.changeMinutes,r.changeovers?r.changeMinutes/r.changeovers:null,r.standardCount||0,r.standardMinutes||0,r.nonstandardCount||0,r.nonstandardMinutes||0,r.stops,r.stopMinutes,r.active].map(v=>`<td>${fmt(v)}</td>`).join('')}</tr>`).join('')||'<tr><td colspan="12">ไม่มีข้อมูล / No records</td></tr>';
   $('day-totals').innerHTML=data.days.map(r=>`<tr><td>${esc(r.date)}</td><td>${fmt(r.changeMinutes)}</td><td>${fmt(r.stopMinutes)}</td></tr>`).join('')||'<tr><td colspan="3">ไม่มีข้อมูล / No records</td></tr>';
   $('event-records').innerHTML=data.events.map(r=>`<tr><td>${r.kind==='stop'?'Line Stop':'Model Change'}</td><td>${esc(r.line)}</td><td>${esc(r.process)}</td><td>${stamp(r.start)}</td><td>${stamp(r.end)}</td><td>${fmt(r.minutes)}</td><td>${r.end?fmt(r.rangeMinutes):'—'}</td><td>${esc(r.fromModel||r.model||'—')}</td><td>${esc(r.toModel||'—')}</td><td>${typeName(r.changeType)}</td><td>${esc(r.remark)}</td></tr>`).join('')||'<tr><td colspan="11">ไม่มีข้อมูล / No records</td></tr>';
   if(!$('line').value)$('event-lines').innerHTML=[...new Set([...data.lines,...runs].map(r=>r.line))].map(line=>`<option value="${esc(line)}">`).join('');
   $('export-events').disabled=!data.events.length&&!runs.length;message(`${data.events.length}records · โหลดแล้ว / Loaded`);
  }catch(e){if(mine===generation){clear();message(e.name==='AbortError'?'หมดเวลา / Request timed out':e.message,true);}}
  finally{clearTimeout(timer);if(mine===generation)$('load-events').disabled=false;}
 }
 for(const id of ['start','end','line','process'])$(id).onchange=()=>{generation++;clear();$('load-events').disabled=false;message('เปลี่ยนเงื่อนไขแล้ว / Press Search to refresh.');};
 $('today').onclick=()=>{$('start').value=$('end').value=prodDate();load();};$('month').onclick=()=>{$('end').value=prodDate();$('start').value=prodDate().slice(0,7)+'-01';load();};$('load-events').onclick=load;
 $('export-events').onclick=()=>{
  if(!result)return;const rows=[['Type','Line','Process','Start Bangkok','End Bangkok','Minutes','Minutes in range','Current Model','Start Model','Change Type','Remark','Qty PCS'],...(result.runs||[]).map(r=>['Production',r.line,r.process,stamp(r.start),stamp(r.end),r.minutes??'','',r.previous_model||'',r.toModel,typeName(r.changeType),'',r.qty]),...result.events.map(r=>[r.kind,r.line,r.process,stamp(r.start),stamp(r.end),r.minutes??'',r.end?r.rangeMinutes:'',r.fromModel||r.model||'',r.toModel||'',typeName(r.changeType),r.remark,''])];
  const cell=v=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replace(/"/g,'""')+'"';
  const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`line-events_${$('start').value}_${$('end').value}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 $('start').value=$('end').value=prodDate();load();
})();
