'use strict';
// Decode locally; only the selected model is sent with the production entry.
(()=>{
 const $=id=>document.getElementById(id);
 const panel=$('qr-model-panel'),video=$('qr-model-video'),status=$('qr-model-status');
 const canvas=document.createElement('canvas'),context=canvas.getContext('2d',{willReadFrequently:true});
 let stream=null,frame=0,scanning=false,busy=false,lastFrame=0,frames=0,generation=0,torchOn=false,nativeDetector=null,scanStarted=0;

 function release(hide){
  scanning=false;cancelAnimationFrame(frame);frame=0;
  stream?.getTracks().forEach(track=>track.stop());stream=null;
  video.pause();video.srcObject=null;video.hidden=true;
  $('qr-model-target').hidden=true;$('qr-model-camera-tools').hidden=true;
  $('qr-model-zoom-wrap').hidden=true;$('qr-model-torch').hidden=true;torchOn=false;
  nativeDetector=null;
  if(hide)panel.hidden=true;
 }
 function stop(){generation++;release(true);}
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

 function decodeCrop(source,x,y,width,height,limit){
  const scale=Math.min(1,limit/Math.max(width,height));
  canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
  context.drawImage(source,x,y,width,height,0,0,canvas.width,canvas.height);
  const image=context.getImageData(0,0,canvas.width,canvas.height);
  return jsQR(image.data,image.width,image.height,{inversionAttempts:'attemptBoth'})?.data||null;
 }
 function decode(source,width,height,live=false){
  if(typeof jsQR!=='function'||!context||!width||!height)return null;
  const side=Math.round(Math.min(width,height)*.68),x=Math.round((width-side)/2),y=Math.round((height-side)/2);
  // Native-resolution center crop keeps small printed QR modules sharp.
  const center=decodeCrop(source,x,y,side,side,1600);
  if(center)return center;
  if(live&&frames%3!==0)return null;
  return decodeCrop(source,0,0,width,height,live?1600:2200);
 }
 async function tick(now){
  if(!scanning)return;
  if(busy||now-lastFrame<220||video.readyState<2){frame=requestAnimationFrame(tick);return;}
  lastFrame=now;busy=true;
  try{
   if(nativeDetector){
    try{
     const found=await nativeDetector.detect(video);
     if(!scanning)return;
     const raw=found.find(item=>codeFromQR(item.rawValue))?.rawValue;
     if(raw){useQR(raw);return;}
    }catch{nativeDetector=null;}
   }
   frames++;const raw=decode(video,video.videoWidth,video.videoHeight,true);
   if(raw&&codeFromQR(raw))useQR(raw);
   else if(scanning&&performance.now()-scanStarted>7000&&frames%12===0)
    status.textContent='Move closer or try Zoom / Camera Photo · ขยับกล้องใกล้ QR';
  }
  catch(error){status.textContent='QR scan: '+error.message;}
  finally{busy=false;if(scanning)frame=requestAnimationFrame(tick);}
 }
 async function prepareNativeDetector(){
  if(typeof BarcodeDetector!=='function')return null;
  try{
   const formats=await BarcodeDetector.getSupportedFormats();
   return formats.includes('qr_code')?new BarcodeDetector({formats:['qr_code']}):null;
  }catch{return null;}
 }
 async function configure(track,token){
  let capabilities={};try{capabilities=track.getCapabilities?.()||{};}catch{}
  if(Array.isArray(capabilities.focusMode)&&capabilities.focusMode.includes('continuous')){
   try{await track.applyConstraints({advanced:[{focusMode:'continuous'}]});}catch{}
  }
  if(token!==generation)return;
  const zoom=capabilities.zoom;
  if(zoom&&Number.isFinite(zoom.min)&&Number.isFinite(zoom.max)&&zoom.max>zoom.min){
   const slider=$('qr-model-zoom'),current=track.getSettings?.().zoom;
   slider.min=String(zoom.min);slider.max=String(zoom.max);slider.step=String(zoom.step||.1);
   slider.value=String(Math.min(zoom.max,Math.max(zoom.min,current||zoom.min)));
   $('qr-model-zoom-wrap').hidden=false;
  }
  if(capabilities.torch===true||Array.isArray(capabilities.torch)&&capabilities.torch.includes(true))$('qr-model-torch').hidden=false;
  try{
   const devices=(await navigator.mediaDevices.enumerateDevices()).filter(device=>device.kind==='videoinput');
   if(token!==generation)return;
   const select=$('qr-model-camera');select.replaceChildren(...devices.map((device,index)=>new Option(device.label||`Camera ${index+1}`,device.deviceId)));
   select.hidden=devices.length<2;
   select.value=track.getSettings?.().deviceId||devices[0]?.deviceId||'';
  }catch{}
 }
 async function open(deviceId=''){
  const token=++generation;release(false);
  document.activeElement?.blur();
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){
   panel.hidden=false;status.textContent='Camera unavailable. Use QR Image or paste QR text.';return;
  }
  if(typeof jsQR!=='function'){panel.hidden=false;status.textContent='QR reader unavailable. Reload the page.';return;}
  panel.hidden=false;status.textContent='Center QR · Move phone slowly until sharp / วาง QR กลางจอ';
  try{
   const constraints=deviceId?{deviceId:{exact:deviceId}}:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1440},frameRate:{ideal:24,max:30}};
   const obtained=await navigator.mediaDevices.getUserMedia({audio:false,video:constraints});
   if(panel.hidden||token!==generation){obtained.getTracks().forEach(track=>track.stop());return;}
   stream=obtained;video.srcObject=stream;video.hidden=false;await video.play();
   if(token!==generation)return;
   $('qr-model-target').hidden=false;$('qr-model-camera-tools').hidden=false;
   await configure(obtained.getVideoTracks()[0],token);
   if(token!==generation)return;
   nativeDetector=await prepareNativeDetector();
   if(token!==generation)return;
   scanning=true;lastFrame=0;frames=0;scanStarted=performance.now();
   status.textContent=`QR Scan · ${video.videoWidth}×${video.videoHeight} · ${nativeDetector?'Camera':'Reader'}`;
   frame=requestAnimationFrame(tick);
  }catch(error){
   if(token!==generation)return;
   release(false);
   status.textContent='Camera unavailable. Use QR Image or paste QR text.';
  }
 }
 $('qr-model-open').onclick=()=>panel.hidden?open():stop();
 window.openModelQRScan=()=>{if(panel.hidden)open();};
 $('qr-model-close').onclick=stop;
 $('qr-model-camera').onchange=event=>open(event.target.value);
 $('qr-model-zoom').oninput=async event=>{
  const track=stream?.getVideoTracks()[0];if(!track)return;
  try{await track.applyConstraints({advanced:[{zoom:Number(event.target.value)}]});}
  catch{status.textContent='Zoom unavailable on this camera.';}
 };
 $('qr-model-torch').onclick=async()=>{
  const track=stream?.getVideoTracks()[0];if(!track)return;
  try{await track.applyConstraints({advanced:[{torch:!torchOn}]});torchOn=!torchOn;$('qr-model-torch').textContent=torchOn?'☼ Light On':'☼ Light';}
  catch{status.textContent='Light unavailable on this camera.';}
 };
 $('qr-model-read').onclick=()=>useQR($('qr-model-text').value);
 $('qr-model-text').onkeydown=event=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();useQR(event.target.value);}};
 function readImage(event){
  const file=event.target.files?.[0];if(!file)return;
  const url=URL.createObjectURL(file),image=new Image();
  image.onload=async()=>{
   try{
    let raw=null;
    const detector=await prepareNativeDetector();
    if(detector)try{raw=(await detector.detect(image)).find(item=>codeFromQR(item.rawValue))?.rawValue||null;}catch{}
    raw=raw||decode(image,image.naturalWidth,image.naturalHeight);
    if(raw)useQR(raw);else status.textContent='QR not found in image. Try a clearer photo.';
   }catch(error){status.textContent='QR image: '+error.message;}
   finally{URL.revokeObjectURL(url);event.target.value='';}
  };
  image.onerror=()=>{URL.revokeObjectURL(url);event.target.value='';status.textContent='Cannot read image.';};
  image.src=url;
 }
 $('qr-model-file').onchange=readImage;
 $('qr-model-capture').onchange=readImage;
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
})();
