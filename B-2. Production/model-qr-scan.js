'use strict';
// Decode locally; only the selected model is sent with the production entry.
(()=>{
 const $=id=>document.getElementById(id);
 const panel=$('qr-model-panel'),video=$('qr-model-video'),status=$('qr-model-status');
 const canvas=document.createElement('canvas'),context=canvas.getContext('2d',{willReadFrequently:true});
 let stream=null,frame=0,scanning=false,busy=false,lastFrame=0;

 function stop(){
  scanning=false;cancelAnimationFrame(frame);frame=0;
  stream?.getTracks().forEach(track=>track.stop());stream=null;
  video.pause();video.srcObject=null;video.hidden=true;panel.hidden=true;
 }
 window.stopModelQRScan=stop;

 function codeFromQR(raw){
  const match=String(raw||'').match(/(?:^|[,\r\n])\s*Model\s*:\s*([^,\r\n]+)/i);
  return match?.[1].trim().replace(/^\*+|\*+$/g,'').trim()||'';
 }
 function useQR(raw){
  const code=codeFromQR(raw);
  if(!code){stop();alert('QR에서 Model: 항목을 찾지 못했습니다. / Model: field not found.');return false;}
  const matches=plants.flatMap(plant=>(plant.models||[]).filter(model=>model.name.trim().toUpperCase()===code.toUpperCase()).map(model=>({plant,model})));
  stop();
  if(matches.length===1){acceptPickedModel(matches[0].plant,matches[0].model);return true;}
  if(matches.length>1){
   const chosen=matches.find(item=>item.plant.id===sheetPlant?.id);
   if(chosen){acceptPickedModel(chosen.plant,chosen.model);return true;}
   $('model-search').value=code;renderSheet();
   alert(`동일 모델이 여러 Plant에 있습니다. Plant를 선택해 주세요.\n${code}`);
   return false;
  }
  alert(`없는 모델입니다. 등록을 해주세요. S/V 모델이라면 직접 기입을 해주세요.\n${code}`);
  $('model-search').value='';sheetStep='direct';renderSheet();
  const direct=$('direct-model-inp');if(direct)direct.value=code;
  return false;
 }
 window.modelQRCodeFromText=useQR;

 function decode(source,width,height){
  if(typeof jsQR!=='function'||!context||!width||!height)return null;
  const scale=Math.min(1,1280/Math.max(width,height));
  canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
  context.drawImage(source,0,0,canvas.width,canvas.height);
  const image=context.getImageData(0,0,canvas.width,canvas.height);
  return jsQR(image.data,image.width,image.height,{inversionAttempts:'attemptBoth'})?.data||null;
 }
 function tick(now){
  if(!scanning)return;
  frame=requestAnimationFrame(tick);
  if(busy||now-lastFrame<180||video.readyState<2)return;
  lastFrame=now;busy=true;
  try{const raw=decode(video,video.videoWidth,video.videoHeight);if(raw)useQR(raw);}
  catch(error){status.textContent='QR scan: '+error.message;}
  finally{busy=false;}
 }
 async function open(){
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){
   panel.hidden=false;status.textContent='Camera unavailable. Use QR Image or paste QR text.';return;
  }
  if(typeof jsQR!=='function'){panel.hidden=false;status.textContent='QR reader unavailable. Reload the page.';return;}
  panel.hidden=false;status.textContent='Point camera at QR code / ส่องกล้องไปที่ QR';
  try{
   const obtained=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'}}});
   if(panel.hidden){obtained.getTracks().forEach(track=>track.stop());return;}
   stream=obtained;video.srcObject=stream;video.hidden=false;await video.play();
   scanning=true;lastFrame=0;frame=requestAnimationFrame(tick);
  }catch(error){
   stream?.getTracks().forEach(track=>track.stop());stream=null;video.hidden=true;
   status.textContent='Camera unavailable. Use QR Image or paste QR text.';
  }
 }
 $('qr-model-open').onclick=()=>panel.hidden?open():stop();
 $('qr-model-close').onclick=stop;
 $('qr-model-read').onclick=()=>useQR($('qr-model-text').value);
 $('qr-model-text').onkeydown=event=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();useQR(event.target.value);}};
 $('qr-model-file').onchange=event=>{
  const file=event.target.files?.[0];if(!file)return;
  const url=URL.createObjectURL(file),image=new Image();
  image.onload=()=>{try{const raw=decode(image,image.naturalWidth,image.naturalHeight);if(raw)useQR(raw);else status.textContent='QR not found in image. Try a clearer photo.';}catch(error){status.textContent='QR image: '+error.message;}finally{URL.revokeObjectURL(url);event.target.value='';}};
  image.onerror=()=>{URL.revokeObjectURL(url);event.target.value='';status.textContent='Cannot read image.';};
  image.src=url;
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
})();
