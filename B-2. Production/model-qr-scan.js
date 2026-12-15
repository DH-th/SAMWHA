'use strict';
// QR decoding stays in the browser. Only the chosen model enters production data.
(()=>{
 const $=id=>document.getElementById(id),panel=$('qr-model-panel'),status=$('qr-model-status');
 let reader=null,starting=null,cleanup=Promise.resolve(),generation=0;
 function codeFromQR(raw){
  const match=String(raw||'').match(/(?:^|[,\r\n])\s*Model\s*:\s*([^,\r\n]+)/i);
  return match?.[1].trim().replace(/^\*+|\*+$/g,'').trim()||'';
 }
 function release(){
  const instance=reader,pending=starting;reader=null;starting=null;
  cleanup=cleanup.then(async()=>{
   try{await pending;}catch{}
   if(!instance)return;
   try{if(instance.isScanning())await instance.stop();}catch{}
   try{await instance.clear();}catch{}
  });
  return cleanup;
 }
 function stop(){generation++;panel.hidden=true;return release();}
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
 async function open(){
  const token=++generation;
  panel.hidden=false;document.activeElement?.blur();status.textContent='QR Scan / สแกน QR';
  await release();
  if(token!==generation)return;
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){status.textContent='Camera unavailable. Use Camera Photo.';return;}
  if(typeof Html5Qrcode!=='function'){status.textContent='QR reader unavailable. Reload the page.';return;}
  try{
   const instance=new Html5Qrcode('qr-model-reader',{formatsToSupport:[Html5QrcodeSupportedFormats.QR_CODE],useBarCodeDetectorIfSupported:false},false);
   reader=instance;
   const preview=$('qr-model-reader'),width=preview.parentElement.clientWidth||360;
   preview.style.width='960px';preview.style.transform=`scale(${width/960})`;
   preview.parentElement.style.height=`${Math.round(900*width/1600)}px`;
   starting=instance.start({facingMode:'environment'},{fps:10,videoConstraints:{facingMode:'environment',width:{ideal:1920},height:{ideal:1080}}},raw=>{if(token===generation&&codeFromQR(raw))useQR(raw);},()=>{});
   await starting;
   if(token===generation)status.textContent='QR 가까이 / Move close to QR · ส่อง QR ใกล้ ๆ';
  }catch(error){
   if(token!==generation)return;
   status.textContent='Camera unavailable. Use Camera Photo.';
   await release();
  }
 }
 $('qr-model-open').onclick=()=>panel.hidden?open():stop();
 window.openModelQRScan=()=>{if(panel.hidden)open();};
 $('qr-model-close').onclick=stop;
 $('qr-model-read').onclick=()=>useQR($('qr-model-text').value);
 $('qr-model-text').onkeydown=event=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();useQR(event.target.value);}};
 async function readImage(event){
  const file=event.target.files?.[0];if(!file)return;
  status.textContent='Reading QR image…';let imageReader;
  try{
   imageReader=new Html5Qrcode('qr-model-file-reader',{formatsToSupport:[Html5QrcodeSupportedFormats.QR_CODE],useBarCodeDetectorIfSupported:false},false);
   const result=await imageReader.scanFileV2(file,false);useQR(result.decodedText);
  }catch(error){status.textContent='QR not found. Try a clearer Camera Photo.';}
  finally{try{await imageReader?.clear();}catch{}event.target.value='';}
 }
 $('qr-model-file').onchange=readImage;$('qr-model-capture').onchange=readImage;
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
})();
