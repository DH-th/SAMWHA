'use strict';
(()=>{
 const $=id=>document.getElementById(id), api='https://server.samhwa.cloud/api/production/delivery';
 const fmt=n=>n.toLocaleString('en-US');
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fg='00B050',running='0070C0',purple='7030A0';
 let data,preview,uploadFile,date='',active,selected,busy=false;
 const label=color=>data.colors[color]|| (color==='FFFFFF'?'미지정':'기타 #'+color);
 const swatch=color=>'<i style="--fill:#'+color+'"></i>'+esc(label(color));
 function cell(key,item){
  const edit=item.edit;
  const done=edit?edit.done:item.source===fg?item.qty:item.scannedFG||0;
  const changed=edit&&(edit.qty!==item.qty||edit.source!==item.source);
  let color=edit?.color||item.source;
  if(!edit&&done>0)color=running;
  if(changed&&done<item.qty&&color===fg)color=running;
  if(done>=item.qty)color=fg;
  const mi=item.mi||0,partial=mi>0&&mi<item.qty;
  if(mi===item.qty)color=purple;
  return {...item,key,color,mi,partial,changed,done,left:Math.max(0,item.qty-done)};
 }
 function draw(){
  const plan=preview?.plan||data?.plan;
  if(!plan)return;
  const all=Object.entries(plan.cells||{}).map(([k,v])=>cell(k,v));
  const days=[...new Set(all.map(c=>c.slot.slice(0,10)))].sort();
  if(!days.includes(date))date='';
  $('dates').innerHTML=['',...days].map(d=>'<button data-date="'+d+'" aria-pressed="'+(date===d)+'">'+(d||'전체 / All')+'</button>').join('');
  const colors=[...new Set(all.map(c=>c.color))];
  if(all.some(c=>c.partial)&&!colors.includes(purple))colors.push(purple);
  const filter=$('filter').value;
  $('filter').replaceChildren(new Option('전체 상태 / All',''),...colors.map(c=>new Option(label(c),c)));
  if(colors.includes(filter))$('filter').value=filter;
  $('legend').innerHTML=[...new Set(['7030A0',running,fg,...colors])].map(c=>'<span>'+swatch(c)+'</span>').join('');
  const query=$('search').value.trim().toUpperCase();
  const rows=all.filter(c=>c.slot.startsWith(date)&&[c.model,...c.parts].some(v=>v.toUpperCase().includes(query))
    &&(!$('filter').value||c.color===$('filter').value||(c.partial&&$('filter').value===purple))&&(!$('remaining').checked||c.left));
  $('mi-summary').hidden=!plan.miStart;
  $('mi-summary').textContent='Excel 기준 '+(plan.miStart||'')+' 이후 S2 자동 배분 · L.8 대기 '+fmt(rows.reduce((n,c)=>n+c.mi,0))+' PCS · 완제품 '+fmt(rows.reduce((n,c)=>n+(c.scannedFG||0),0))+' PCS';
  const total=rows.reduce((a,c)=>a+c.qty,0),left=rows.reduce((a,c)=>a+c.left,0);
  const ratio=total?(total-left)*100/total:0;
  $('qty').textContent=fmt(total);$('done').textContent=fmt(total-left);$('left').textContent=fmt(left);
  $('ratio').textContent=ratio.toFixed(1)+'%';$('bar').value=ratio;
  const models=[...new Set(rows.map(c=>c.model))],slots=[...new Set(rows.map(c=>c.slot))].sort();
  $('count').textContent=models.length+' models · '+rows.length+' deliveries';
  const groups=new Map();
  for(const slot of slots){const day=slot.slice(0,10);groups.set(day,(groups.get(day)||0)+1);}
  let html='<thead><tr><th rowspan="2">MODEL</th>';
  for(const [day,n] of groups)html+='<th colspan="'+n+'">'+day+'</th>';
  html+='<th rowspan="2">Total<span>Left</span></th></tr><tr>'+slots.map(s=>'<th>'+s.slice(11)+'</th>').join('')+'</tr></thead><tbody>';
  const map=new Map(rows.map(c=>[c.key,c]));
  for(const model of models){
   let sum=0,balance=0;
   const note=plan.remarks?.[model]?.body||'';
   html+='<tr><th><button class="memo-btn '+(note?'marked':'')+'" data-model="'+esc(model)+'" title="'+esc(note||'Remark')+'">'+esc(model)+'<span>'+esc(note||'+ Remark')+'</span></button></th>';
   for(const slot of slots){
    const c=map.get(slot+'|'+model);
    if(!c){html+='<td></td>';continue;}
    sum+=c.qty;balance+=c.left;
    const [r,g,b]=c.color.match(/../g).map(x=>parseInt(x,16));
    const ink=.299*r+.587*g+.114*b<125?'white':'#0d2335';
    const amount=fmt(c.qty)+(c.changed?' !':c.edit?' *':'');
    const badge=c.mi?'<span>MI '+fmt(c.mi)+'</span>':'';
    html+='<td><button class="'+(c.partial?'partial':'')+'" data-key="'+esc(c.key)+'" title="'+esc(label(c.color))+'" style="--fill:#'+c.color+';--ink:'+ink+';--share:'+(100*c.mi/c.qty)+'%"><b>'+amount+'</b><span>'+fmt(c.left)+'</span>'+badge+'</button></td>';
   }
   html+='<th>'+fmt(sum)+'<span>'+fmt(balance)+'</span></th></tr>';
  }
  const scroll=$('grid').parentElement,x=scroll.scrollLeft,y=scroll.scrollTop;
  $('grid').innerHTML=rows.length?html+'</tbody>':'';
  scroll.scrollLeft=x;scroll.scrollTop=y;
  $('empty').textContent=!all.length?'DO AIR · Excel 파일을 불러오세요':!rows.length?'검색 결과 없음':'';
  $('source').textContent=plan.file?((preview?'Preview':plan.manual?'Upload':'Shared')+' · '+plan.file):'';
  $('stamp').textContent=plan.updated?'반영 '+new Date(plan.updated).toLocaleString('ko-KR',{timeZone:'Asia/Bangkok'}):'';
  if(all.some(c=>c.edit))$('legend').insertAdjacentHTML('beforeend','<span>* 웹 수정 · ! Excel 변경 확인</span>');
 }
 function showEditor(key){
  if(preview||busy||!data.plan.cells[key])return;
  active=cell(key,data.plan.cells[key]);
  const c=active;
  $('model').textContent=c.model;
  $('detail').textContent=c.slot+' · Plan '+fmt(c.qty)+' PCS';
  $('parts').textContent=c.parts.map((v,i)=>v?['MAIN','DISPLAY','SUB','EEPROM'][i]+' '+v:'').filter(Boolean).join(' · ');
  $('original').innerHTML='Excel '+esc(c.ref)+' · '+swatch(c.source);
  $('mi-detail').textContent=[c.mi?'S2 · MI '+fmt(c.mi)+' / '+fmt(c.qty)+' · MI 미완료 '+fmt(c.qty-c.mi):'',c.scannedFG?'S2 · FG '+fmt(c.scannedFG)+' / '+fmt(c.qty):''].filter(Boolean).join(' · ');
  $('error').textContent=c.changed?'Excel 변경 · 기존 계획 '+fmt(c.edit.qty)+' / '+label(c.edit.source)+' · 웹 실적을 확인하세요.':'';
  $('reset').hidden=!c.edit;
  $('completed').max=c.qty;$('completed').value=c.done;
  selected=c.color;
  $('palette').innerHTML=[...new Set([...Object.keys(data.colors),c.source])].map(k=>'<button type="button" data-color="'+k+'">'+swatch(k)+'</button>').join('');
  balance();
  $('editor').showModal();
 }
 function balance(){
  const n=$('completed').valueAsNumber;
  $('balance').textContent=Number.isFinite(n)?'잔량 '+fmt(active.qty-n):'—';
  for(const b of $('palette').children)b.setAttribute('aria-pressed',String(selected===b.dataset.color));
 }
 $('palette').onclick=e=>{
  const color=e.target.closest('button')?.dataset.color;
  if(!color)return;
  if(color===fg)$('completed').value=active.qty;
  else if(selected===fg)$('completed').value=0;
  selected=color;balance();
 };
 $('completed').oninput=()=>{
  if($('completed').valueAsNumber===active.qty)selected=fg;
  else if(selected===fg)selected=running;
  balance();
 };
 $('grid').onclick=e=>{
  const button=e.target.closest('button');
  if(!button||preview||busy)return;
  const {key,model}=button.dataset;
  if(key)return showEditor(key);
  $('memo-model').textContent=model;
  $('memo-body').value=data.plan.remarks?.[model]?.body||'';
  $('memo-error').textContent='';
  $('memo').showModal();
 };
 $('memo-close').onclick=()=>$('memo').close();
 $('memo-remove').onclick=()=>{
  if(confirm('메모를 삭제할까요?')){$('memo-body').value='';$('memo-form').requestSubmit();}
 };
 $('memo-form').onsubmit=e=>{
  e.preventDefault();
  const model=$('memo-model').textContent;
  request('/remark',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({model,body:$('memo-body').value,version:data.plan.remarks?.[model]?.version})});
 };
 $('dates').onclick=e=>{if(e.target.matches('button')){date=e.target.dataset.date;draw();}};
 $('search').oninput=$('filter').onchange=$('remaining').onchange=draw;
 $('close').onclick=()=>$('editor').close();
 async function request(path='',options={},quiet=false){
  if(busy)return;
  busy=true;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),90000);
  const buttons=['save','sync','upload','confirm','cancel','reset','close','memo-close','memo-save','memo-remove'];
  for(const id of buttons)$(id).disabled=true;
  if(!quiet)$('notice').textContent='처리 중 / Loading…';
  try{
   const response=await fetch(api+path,{...options,cache:'no-store',signal:controller.signal});
   if(!response.headers.get('content-type')?.includes('json'))throw Error('Server HTTP '+response.status);
   const body=await response.json();
   if(!response.ok)throw Error(response.status===404?'Delivery API · 서버 업데이트 필요':body.detail||response.status);
   if(path==='/upload'){
    preview=body;
    if(!data)data={colors:body.colors,plan:{}};
   }else{
    preview=null;uploadFile=null;
    if(path==='/cell')$('editor').close();
    if(path==='/remark')$('memo').close();
    data=body;
   }
   $('preview').hidden=!preview;
   $('notice').textContent=body.warning||'';
   if(path.startsWith('/upload')){date='';$('search').value='';$('filter').value='';$('remaining').checked=false;}
   draw();
  }catch(e){
   const message=e.name==='AbortError'?'시간 초과 · 다시 조회해주세요':e.message;
   $('notice').textContent=message;
   if($('editor').open)$('error').textContent=message;
   if($('memo').open)$('memo-error').textContent=message;
  }finally{
   clearTimeout(timer);busy=false;
   for(const id of buttons)$(id).disabled=false;
   $('sync').disabled=!!preview;
  }
 }
 function save(reset){
  const payload={key:active.key,version:active.edit?.version,revision:data.plan.revision,
   done:$('completed').valueAsNumber,color:selected,reset};
  request('/cell',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
 }
 $('form').onsubmit=e=>{e.preventDefault();save(false);};
 $('reset').onclick=()=>{if(confirm('웹 입력을 삭제하고 현재 Excel 상태로 복원할까요?'))save(true);};
 $('sync').onclick=()=>request('/refresh',{method:'POST'});
 $('upload').onclick=()=>$('file').click();
 function upload(file,apply){
  const form=new FormData();form.append('file',file);
  return request('/upload'+(apply?'?apply=true&revision='+(data.plan.revision||''):''),{method:'POST',body:form});
 }
 $('file').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file||busy)return;
  preview=null;$('preview').hidden=true;
  if(data)draw();
  uploadFile=file;
  await upload(file,false);
 };
 $('confirm').onclick=()=>upload(uploadFile,true);
 $('cancel').onclick=()=>{preview=null;uploadFile=null;$('preview').hidden=true;$('sync').disabled=false;draw();};
 request();
 setInterval(()=>{if(!document.hidden&&!preview&&!$('editor').open&&!$('memo').open)request('',{},true);},30000);
})();
