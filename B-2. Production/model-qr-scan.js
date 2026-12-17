'use strict';
// QR decoding stays in the browser. Only the chosen model enters production data.
(()=>{
 const $=id=>document.getElementById(id),panel=$('qr-model-panel'),status=$('qr-model-status');
 const video=$('qr-model-video'),lens=$('qr-lens'),canvas=document.createElement('canvas');
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const zoom=$('qr-zoom');
 let generation=0,timer,zoomTimer;
 // Boost local contrast at the printed module edges using a blurred copy.
 function sharpen({width:w,height:h,data}){
  const gray=new Float32Array(w*h),tmp=new Float32Array(w*h);
  for(let i=0;i<gray.length;i++)gray[i]=data[4*i+1];
  // Separable Gaussian unsharp mask, preserving the original pixel grid.
  for(let pass=0;pass<3;pass++){
   for(let i=2;i<gray.length-2;i++)
    tmp[i]=(gray[i-2]+4*gray[i-1]+6*gray[i]+4*gray[i+1]+gray[i+2])/16;
   for(let i=2*w;i<gray.length-2*w;i++){
    const low=(tmp[i-2*w]+4*tmp[i-w]+6*tmp[i]+4*tmp[i+w]+tmp[i+2*w])/16;
    gray[i]+=2*(gray[i]-low);
   }
  }
  for(let i=0;i<gray.length;i++)data[4*i]=data[4*i+1]=data[4*i+2]=gray[i];
 }
 function codeFromQR(raw){
  const match=String(raw||'').match(/\bModel\s*[:：=]\s*([^,\r\n]+)/i);
  return match?.[1].trim().replace(/^\*+|\*+$/g,'').trim()||'';
 }
 function stop(){
  generation++;clearTimeout(timer);clearTimeout(zoomTimer);zoom.hidden=true;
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
 const search=$('model-search'),hint=$('qr-paste-hint');
 function pasteQR(text){
  const code=codeFromQR(text);
  if(!code||!plants.length){
   hint.textContent=!code?'Copy QR text, then paste below / คัดลอกข้อความ QR แล้ววางด้านล่าง':'Loading models · Retry / รอข้อมูลรุ่น';
   hint.hidden=false;
   search.focus();
   return;
  }
  hint.hidden=true;
  useQR(text);
 }
 $('qr-paste').onclick=async()=>{
  stop();
  const token=generation;
  let text='';
  try{text=await navigator.clipboard.readText();}catch{}
  if(token===generation&&$('sheet-bg').classList.contains('open'))pasteQR(text);
 };
 search.addEventListener('paste',event=>{
  const text=event.clipboardData?.getData('text/plain')||'';
  if(!codeFromQR(text))return;
  event.preventDefault();
  stop();
  pasteQR(text);
 });
 async function open(id=''){
  stop();
  const token=generation,active=()=>token===generation;
  document.activeElement?.blur();panel.hidden=false;lens.hidden=true;
  status.textContent='Opening camera / เปิดกล้อง';
  try{
   const stream=await navigator.mediaDevices.getUserMedia({video:{
    ...(id?{deviceId:{exact:id}}:{facingMode:{ideal:'environment'}}),
    width:{ideal:1920},height:{ideal:1920}
   }});
   if(!active()){stream.getTracks().forEach(t=>t.stop());return;}
   video.srcObject=stream;await video.play();
   if(!active())return;
   const track=stream.getVideoTracks()[0];
   const caps=track.getCapabilities?.()||{};
   if(caps.focusMode?.includes('continuous'))track.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(()=>{});
   if(caps.zoom && caps.zoom.max>caps.zoom.min){
    const z=caps.zoom,initial=track.getSettings().zoom||1;
    zoom.min=z.min;zoom.max=z.max;zoom.step=z.step||0.1;zoom.value=initial;
    zoom.hidden=false;
    zoom.oninput=()=>{
     clearTimeout(zoomTimer);
     track.applyConstraints({advanced:[{zoom:Number(zoom.value)}]}).catch(()=>{});
    };
    zoomTimer=setTimeout(()=>{
     if(active()){zoom.value=Math.max(initial,Math.min(video.videoWidth,video.videoHeight)<720?2.4:1.6);zoom.oninput();}
    },1600);
   }
   navigator.mediaDevices.enumerateDevices().then(list=>{
    if(!active())return;
    const cameras=list.filter(c=>c.kind==='videoinput');
    lens.replaceChildren(...cameras.map((c,i)=>new Option(c.label||'Camera '+(i+1),c.deviceId)));
    lens.value=track.getSettings().deviceId||'';lens.hidden=cameras.length<2;
   }).catch(()=>{});
  }catch(error){
   if(active()){stop();panel.hidden=false;status.textContent=error.name==='NotAllowedError'?'Allow camera access / อนุญาตกล้อง':'Camera · '+error.name;}
   return;
  }

  const resolution=video.videoWidth+'×'+video.videoHeight;
  status.textContent='QR 6 · '+resolution+' · Center QR / วาง QR กลางจอ';
  let native,busy=false,frame=0,wasm=!!window.ZXingWASM;
  let pending='';
  const started=performance.now();
  try{native=new BarcodeDetector({formats:['qr_code']});}catch{}
  function accept(text){
   if(!active())return;
   if(codeFromQR(text)){
    if(!plants.length){pending=text;status.textContent='QR OK · Loading models / รอข้อมูลรุ่น';return;}
    useQR(text);
   }
   else status.textContent='Model field missing / ไม่พบรุ่น';
  }
  async function scan(){
   if(!active())return;
   if(pending){
    if(plants.length)accept(pending);
    else timer=setTimeout(scan,200);
    return;
   }
   if(native&&!busy&&video.readyState>=2){
    busy=true;
    Promise.resolve().then(()=>native.detect(video)).then(results=>{
     if(results.length)accept((results.find(r=>codeFromQR(r.rawValue))||results[0]).rawValue);
    }).catch(()=>{native=null;}).finally(()=>{busy=false;});
   }
   try{
    const w=video.videoWidth,h=video.videoHeight;
    const side=Math.floor(Math.min(w,h)*(frame%4===2 ? .48 : .85));
    const pass=[1,8,0,4,6,2,7,3,5][frame++%9],center=[0,2,3,5].includes(pass);
    // Printed labels can have pale horizontal gaps and uneven row pitch.
    const printPass=pass===1||pass===6||pass===7||pass===8;
    const scaleY=pass===8 ? .98 : pass===1 ? .97 : pass===6 ? 1.03 : 1;
    const a=center?side:w,sourceHeight=center?side:h,b=Math.round(sourceHeight*scaleY);
    if(canvas.width!==a||canvas.height!==b){canvas.width=a;canvas.height=b;}
    ctx.drawImage(video,Math.floor((w-a)/2),Math.floor((h-sourceHeight)/2),a,sourceHeight,0,0,a,b);
    const image=ctx.getImageData(0,0,a,b);
    if(printPass){
     const pixels=image.data,threshold=pass===8?145:pass===7?140:170;
     for(let i=0;i<pixels.length;i+=4){
      pixels[i]=pixels[i+1]=pixels[i+2]=pixels[i+1]>threshold?255:0;
     }
    }
    if(pass===2||pass===5)sharpen(image);
    let hits=[];
    if(wasm){
     try{
      hits=await ZXingWASM.readBarcodes(image,printPass?{formats:["QRCode"]}:{formats:['QRCode'],tryHarder:true,tryRotate:true,tryInvert:true,
       binarizer:pass===3?'GlobalHistogram':'LocalAverage'});
     }catch{wasm=false;}
    }
    if(!active())return;
    if(hits.length)accept((hits.find(r=>codeFromQR(r.text))||hits[0]).text);
    else if(!wasm||pass===5){
     const hit=jsQR(image.data,a,b,{inversionAttempts:'attemptBoth'});
     if(hit)accept(hit.data);
     else if(!pending&&performance.now()-started>3500)
      status.textContent='QR 6 · '+resolution+' · Move closer / ขยับเข้าใกล้ QR';
    }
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
