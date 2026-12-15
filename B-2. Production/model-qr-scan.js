'use strict';
// QR decoding stays in the browser. Only the chosen model enters production data.
(()=>{
 const $=id=>document.getElementById(id),panel=$('qr-model-panel'),status=$('qr-model-status');
 const video=$('qr-model-video'),lens=$('qr-lens'),canvas=document.createElement('canvas');
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 let generation=0,timer;
 function codeFromQR(raw){
  const match=String(raw||'').match(/(?:^|[,\r\n])\s*Model\s*:\s*([^,\r\n]+)/i);
  return match?.[1].trim().replace(/^\*+|\*+$/g,'').trim()||'';
 }
 function stop(){
  generation++;clearTimeout(timer);
  video.srcObject?.getTracks().forEach(t=>t.stop());
  video.srcObject=null;panel.hidden=true;
 }
 window.stopModelQRScan=stop;
 function useQR(raw){
  const code=codeFromQR(raw);
  if(!code){stop();alert('QR에서 Model: 항목을 찾지 못했습니다. / Model: field not found.');return false;}
  const matches=plants.flatMap(plant=>(plant.models||[]).filter(model=>model.name.trim().toUpperCase()===code.toUpperCase()).map(model=>({plant,model})));
  stop();
  if(matches.length===1){acceptPickedModel(matches[0].plant,matches[0].model);return true;}
  if(matches.length>1){
   const chosen=matches.find(item=>item.plant.id===sheetPlant?.id);
   if(chosen){acceptPickedModel(chosen.plant,chosen.model);return true;}
   $('model-search').value=code;renderSheet();alert(`동일 모델이 여러 Plant에 있습니다. Plant를 선택해 주세요.\n${code}`);return false;
  }
  alert(`없는 모델입니다. 등록을 해주세요. S/V 모델이라면 직접 기입을 해주세요.\n${code}`);
  $('model-search').value='';sheetStep='direct';renderSheet();
  const direct=$('direct-model-inp');if(direct)direct.value=code;
  return false;
 }
 window.modelQRCodeFromText=useQR;
 async function open(id=''){
  stop();
  const token=generation,active=()=>token===generation;
  document.activeElement?.blur();panel.hidden=false;lens.hidden=true;
  status.textContent='Opening camera / เปิดกล้อง';
  try{
   const stream=await navigator.mediaDevices.getUserMedia({video:{
    ...(id?{deviceId:{exact:id}}:{facingMode:{ideal:'environment'}}),
    width:{ideal:1920},height:{ideal:1080}
   }});
   if(!active()){stream.getTracks().forEach(t=>t.stop());return;}
   video.srcObject=stream;await video.play();
   if(!active())return;
   const track=stream.getVideoTracks()[0];
   const caps=track.getCapabilities?.()||{};
   if(caps.focusMode?.includes('continuous'))track.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(()=>{});
   navigator.mediaDevices.enumerateDevices().then(list=>{
    if(!active())return;
    const cameras=list.filter(c=>c.kind==='videoinput');
    lens.replaceChildren(...cameras.map((c,i)=>new Option(c.label||'Camera '+(i+1),c.deviceId)));
    lens.value=track.getSettings().deviceId||'';lens.hidden=cameras.length<2;
   }).catch(()=>{});
  }catch{
   if(active()){stop();panel.hidden=false;status.textContent='Allow camera access / อนุญาตกล้อง';}
   return;
  }
  status.textContent='Center QR / วาง QR กลางจอ';
  let native,busy=false,frame=0;
  try{native=new BarcodeDetector({formats:['qr_code']});}catch{}
  function accept(text){
   if(!active())return;
   if(codeFromQR(text))useQR(text);
   else status.textContent='Model field missing / ไม่พบรุ่น';
  }
  async function scan(){
   if(!active())return;
   if(native&&!busy){
    busy=true;
    native.detect(video).then(results=>{
     if(results.length)accept((results.find(r=>codeFromQR(r.rawValue))||results[0]).rawValue);
    }).catch(()=>{native=null;}).finally(()=>{busy=false;});
   }
   try{
    const w=video.videoWidth,h=video.videoHeight;
    const side=Math.floor(Math.min(w,h)*.65);
    const center=frame++%2===0;
    const a=center?side:w,b=center?side:h;
    if(canvas.width!==a||canvas.height!==b){canvas.width=a;canvas.height=b;}
    ctx.drawImage(video,Math.floor((w-a)/2),Math.floor((h-b)/2),a,b,0,0,a,b);
    const hits=await ZXingWASM.readBarcodes(ctx.getImageData(0,0,a,b),{formats:['QRCode'],tryHarder:true,tryRotate:true,tryInvert:true});
    if(hits.length)accept((hits.find(r=>codeFromQR(r.text))||hits[0]).text);
   }catch(e){
    if(active()&&!native)status.textContent='QR reader error / ลองอีกครั้ง';
   }
   if(active())timer=setTimeout(scan,90);
  }
  scan();
 }
 lens.onchange=()=>open(lens.value);
 $('qr-retry').onclick=()=>open();
 $('qr-model-open').onclick=()=>panel.hidden?open():stop();
 window.openModelQRScan=()=>{if(panel.hidden)open();};
 $('qr-model-close').onclick=stop;
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
})();
