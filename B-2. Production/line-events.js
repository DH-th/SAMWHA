'use strict';
(()=>{
 const $=id=>document.getElementById(id),API='https://server.samhwa.cloud/api/production/events';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=v=>Number.isFinite(v)?v.toLocaleString('ko-KR',{maximumFractionDigits:1}):'—';
 const stamp=v=>v?new Date(v).toLocaleString('en-GB',{timeZone:'Asia/Bangkok',hour12:false}):'—';
 const today=()=>new Date(Date.now()-3600000).toISOString().slice(0,10);
 const hiddenLines=new Set(['L.7','L.9','L.7_Display','Rotary','SDB']);
 const visibleLine=line=>!hiddenLines.has(line);
 const changeGap=record=>(Date.parse(record.nextStart)-Date.parse(record.previousEnd))/60000;
 let result=null,generation=0;
 function clear(){result=null;$('export-events').disabled=true;for(const id of ['change-count','change-time','change-average','stop-count','stop-time'])$(id).textContent='—';for(const id of ['line-totals','change-records','stop-records'])$(id).replaceChildren();}
 function message(value,bad=false){$('event-message').textContent=value;$('event-message').className=bad?'error':'';}
 const dayMs=86400000;
 const iso=ms=>new Date(ms).toISOString().slice(0,10);
 function range(){
  const date=$('date').value,weekly=$('period').value==='week';
  $('week-nav').hidden=!weekly||!date;
  $('today').textContent=weekly?'This Week':'Today';
  if(!date||!weekly)return {start:date,end:date,name:date};
  const anchor=Date.parse(date);
  const monday=anchor-((new Date(anchor).getUTCDay()+6)%7)*dayMs;
  // ISO week year follows Thursday, including weeks that cross January 1.
  const thursday=monday+3*dayMs,year=new Date(thursday).getUTCFullYear();
  const week=1+Math.floor((thursday-Date.UTC(year,0,1))/(7*dayMs));
  const name=year+'-W'+String(week).padStart(2,'0');
  const start=iso(monday),end=iso(monday+6*dayMs);
  $('week-label').textContent=name+' · '+start+' – '+end;
  return {start,end,name};
 }
 async function load(){
  const mine=++generation;clear();$('load-events').disabled=true;message('กำลังโหลด / Loading…');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
  try{
   const {start,end,name}=range(),line=$('line').value.trim();if(!start)throw new Error('Select Date');
   const query=new URLSearchParams({start,end,line,process:'S1'});
   const response=await fetch(API+'?'+query,{cache:'no-store',signal:controller.signal});const data=await response.json();if(!response.ok)throw new Error(data.error||`HTTP ${response.status}`);if(mine!==generation)return;
   const changes=(data.changes||[]).filter(r=>visibleLine(r.line)).map(r=>({...r,minutes:changeGap(r)})).filter(r=>Number.isFinite(r.minutes)&&r.minutes>=0&&r.minutes<=30);
   const stops=(data.events||[]).filter(r=>visibleLine(r.line)&&r.kind==='stop'&&r.end);
   const byLine=new Map();
   const entry=name=>{if(!byLine.has(name))byLine.set(name,{line:name,changeCount:0,changeMinutes:0,stopCount:0,stopMinutes:0});return byLine.get(name);};
   for(const run of data.runs||[])if(visibleLine(run.line))entry(run.line);
   for(const change of changes){const row=entry(change.line);row.changeCount++;row.changeMinutes+=change.minutes;}
   for(const stop of stops){const row=entry(stop.line);row.stopCount++;row.stopMinutes+=stop.rangeMinutes;}
   const lines=[...byLine.values()].sort((a,b)=>a.line.localeCompare(b.line,undefined,{numeric:true}));
   result={changes,stops,lines,name};
   const changeMinutes=changes.reduce((n,r)=>n+r.minutes,0);
   $('change-count').textContent=fmt(changes.length);$('change-time').textContent=fmt(changeMinutes);$('change-average').textContent=fmt(changes.length?changeMinutes/changes.length:null);
   $('stop-count').textContent=fmt(stops.length);$('stop-time').textContent=fmt(stops.reduce((n,r)=>n+r.rangeMinutes,0));
   $('line-totals').innerHTML=lines.map(r=>`<tr><th>${esc(r.line)}</th><td data-label="Change count">${fmt(r.changeCount)}</td><td data-label="Change min">${fmt(r.changeMinutes)}</td><td data-label="Avg min">${fmt(r.changeCount?r.changeMinutes/r.changeCount:null)}</td><td data-label="Stop count">${fmt(r.stopCount)}</td><td data-label="Stop min">${fmt(r.stopMinutes)}</td></tr>`).join('')||'<tr><td colspan="6">No records</td></tr>';
   $('change-records').innerHTML=changes.map(r=>`<tr><td>${esc(r.line)}</td><td>${esc(r.fromModel)}</td><td>${stamp(r.previousEnd)}</td><td>${esc(r.toModel)}</td><td>${stamp(r.nextStart)}</td><td>${fmt(r.minutes)}</td></tr>`).join('')||'<tr><td colspan="6">No records</td></tr>';
   $('stop-records').innerHTML=stops.map(r=>`<tr><td>${esc(r.line)}</td><td>${esc(r.fromModel||r.model||'—')}</td><td>${stamp(r.start)}</td><td>${stamp(r.end)}</td><td>${fmt(r.rangeMinutes)}</td><td>${esc(r.remark)}</td></tr>`).join('')||'<tr><td colspan="6">No records</td></tr>';
   if(!line)$('event-lines').innerHTML=lines.map(r=>`<option value="${esc(r.line)}">`).join('');
   $('export-events').disabled=!changes.length&&!stops.length;message(`${changes.length} changes · ${stops.length} stops`);
  }catch(error){if(mine===generation){clear();message(error.name==='AbortError'?'หมดเวลา / Request timed out':error.message,true);}}
  finally{clearTimeout(timer);if(mine===generation)$('load-events').disabled=false;}
 }
 $('period').onchange=load;
 $('date').onchange=load;
 $('line').oninput=()=>{generation++;clear();$('load-events').disabled=false;message('Press Search to refresh.');};
 for(const [id,step] of [['prev-week',-7],['next-week',7]]){
  $(id).onclick=()=>{$('date').value=iso(Date.parse($('date').value)+step*dayMs);load();};
 }
 $('today').onclick=()=>{$('date').value=today();load();};$('load-events').onclick=load;
 $('export-events').onclick=()=>{
  if(!result)return;
  const rows=[['Type','Line','Previous Model / Model','End / Start','Next Model','Start / End','Minutes','Remark'],
   ...result.changes.map(r=>['Model Change',r.line,r.fromModel,stamp(r.previousEnd),r.toModel,stamp(r.nextStart),r.minutes,'']),
   ...result.stops.map(r=>['Line Stop',r.line,r.fromModel||r.model||'',stamp(r.start),'',stamp(r.end),r.rangeMinutes,r.remark||''])];
  const cell=v=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replace(/"/g,'""')+'"';
  const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`line-events_${result.name}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 $('date').value=today();load();
})();
