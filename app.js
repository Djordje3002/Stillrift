const $=s=>document.querySelector(s);
const tiles=Array.from(document.querySelectorAll('.tile'));
const images=tiles.map(button=>button.firstElementChild);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const touch=matchMedia('(pointer:coarse)');
const canvas=$('#room'), dust=$('#dust'), ctx=dust.getContext('2d');
const clamp=(n,min=-1,max=1)=>Math.min(max,Math.max(min,n));
const mix=(a,b,m)=>a+(b-a)*m;
const smooth=t=>t*t*(3-2*t);
const waitForImage=i=>images[i].decode().catch(()=>{if(!images[i].naturalWidth)throw Error('Image unavailable')});
let paint;
function prepare() {
  try {paint=buildSpace(canvas,images)} catch {paint=null}
  canvas.hidden=!paint;
  $('#flat').hidden=!!paint;
  if (!paint) paint=cssSpace($('#flat'),images);
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();canvas.hidden=true;$('#flat').hidden=false;paint=cssSpace($('#flat'),images)});
canvas.addEventListener('webglcontextrestored',prepare);
function size(){
  const scale=Math.min(devicePixelRatio,2,Math.sqrt(4200000/(innerWidth*innerHeight)));
  canvas.width=Math.round(innerWidth*scale);
  canvas.height=Math.round(innerHeight*scale);
  const gl=canvas.hidden?null:canvas.getContext('webgl2');
  gl?.viewport(0,0,canvas.width,canvas.height);
  dust.width=innerWidth;dust.height=innerHeight;
}
const target={x:0,y:0,z:0}, eye={x:reduced.matches ? 0 : -.39,y:0,z:0};
let last=0,elapsed=0,scene=0,requested=0,transition=null,controlled=false;
let active=false,deviceAim=null;
const hint=()=>$('#hint').textContent=active?'Lean to explore':touch.matches?'Drag to explore':'Move to explore';
hint();
touch.addEventListener('change',hint);
let statusTimer;
function notify(message,ms=3500){
  clearTimeout(statusTimer);
  $('#status').textContent=message;
  if (ms) statusTimer=setTimeout(()=>$('#status').textContent='',ms);
}
function reset(){
  controlled=true;
  Object.assign(target,{x:0,y:0,z:0});
}
function point(e){
  if(active||$('dialog').open||e.target.closest('button')) return;
  controlled=true;
  target.x=clamp(e.clientX/innerWidth*2-1);
  target.y=clamp(e.clientY/innerHeight*2-1);
}
addEventListener('pointermove',point);
addEventListener('pointerdown',point);
addEventListener('wheel',e=>{
  if(active||$('dialog').open||e.ctrlKey)return;
  controlled=true;
  target.z=clamp(target.z+e.deltaY*(e.deltaMode ? .045 : .00057),0,.43);
},{passive:true});
addEventListener('resize',size);
async function select(i){
  i=(i+tiles.length)%tiles.length;
  if(i===requested)return;
  requested=i;
  try {await waitForImage(i)}
  catch {requested=scene;notify('Could not load the scene. Please try again.');return}
  if(i!==requested)return;
  transition={i,start:elapsed,changed:false};
  if(!active)reset();
}
function swap(i) {
  scene=i;
  tiles.forEach((button,n)=>button.setAttribute('aria-current',String(n===i)));
  $('#num').textContent='0'+(i+1);
  const name=document.createElement('span');
  name.textContent=tiles[i].getAttribute("aria-label");
  $('h1').replaceChildren(name);
  tone();
}
tiles.forEach((button,i)=>button.onclick=()=>select(i));
$('#next').onclick=()=>select(requested+1);
function fullscreen(){
  if(document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(()=>notify('Fullscreen is unavailable in this window.'));
}
$('#expand').hidden=!document.fullscreenEnabled;
$('#expand').onclick=fullscreen;
document.onfullscreenchange=()=>$('#expand').setAttribute('aria-pressed',String(!!document.fullscreenElement));
addEventListener('keydown',e=>{
  if($('dialog').open||e.altKey||e.metaKey||e.ctrlKey)return;
  if(e.key==='ArrowRight') select(requested+1);
  if(e.key==='ArrowLeft') select(requested-1);
  if(e.key.toLowerCase()==='f'&&document.fullscreenEnabled)fullscreen();
  if(e.key==='Escape'&&active)stopCamera();
  if(e.key==='Home'){reset();deviceAim=null}
  if(!active&&['ArrowUp','ArrowDown'].includes(e.key)){
    controlled=true;
    target.z=clamp(target.z+(e.key==='ArrowUp' ? .07 : -.07),0,.43);
  }
});

// Airborne particles occupy independent depths in front of the room.
const motes=Array.from({length:155},()=>[Math.random(),Math.random(),Math.random(),Math.random()*6.28]);
function atmosphere(t,x,y,z){
  const W=dust.width,H=dust.height;
  ctx.clearRect(0,0,W,H);
  if(reduced.matches)return;
  ctx.fillStyle=['#ffe9bd','#ffffcc','#ff9e79'][scene];
  for(const [u,v,d,phase] of motes){
    const speed=.007+.012*d;
    const px=((u+.024*Math.sin(t*speed*4+phase)+x*(.15-d*.29))%1+1)%1;
    const py=((v-t*speed*.5+y*(.1-d*.2))%1+1)%1;
    const light=scene===0?px+.46*py-.96:scene===1?px-.29:px-.5;
    ctx.globalAlpha=(.09+.49*Math.exp(-22*light*light))*(.68+.32*Math.sin(phase+t));
    ctx.beginPath();
    ctx.arc(W*(.5+(px-.5)/(1-d*z)),H*(.5+(py-.5)/(1-d*z)),.38+1.19*d*d,0,Math.PI*2);
    ctx.fill();
  }
}
function tick(now){
  requestAnimationFrame(tick);
  const dt=Math.min(.06,(now-last)/1000);
  last=now;
  elapsed+=dt;
  if(!controlled&&!reduced.matches){
    target.x=.32*Math.sin(elapsed*.47);
    target.y=.084*Math.sin(elapsed*.82);
  }
  const amount=reduced.matches?1:1-Math.exp(-dt*(active?13:8.3));
  for(const k of ['x','y','z'])eye[k]=mix(eye[k],target[k],amount);
  let dive=0;
  if(transition){
    const p=reduced.matches?1:clamp((elapsed-transition.start)/1.28,0,1);
    if(p>=.5&&!transition.changed){ swap(transition.i);transition.changed=true }
    dive=smooth(1-Math.abs(2*p-1));
    $('#stage').style.opacity=1-dive**3;
    if(p===1)transition=null;
  }
  const intro=reduced.matches?0:Math.exp(-elapsed*1.34);
  const ratio=innerWidth/innerHeight/plateRatio;
  const x=eye.x*Math.min(1,ratio*1.32)*(1-dive);
  const y=eye.y*(1-dive);
  const z=mix(eye.z,.46,dive);
  const zoom=1.134+intro*.13+dive**2*.56;
  paint(scene,x,y,z,zoom,reduced.matches?0:elapsed);
  atmosphere(elapsed,x,y,z);
}
waitForImage(0).then(()=>{
  prepare();size();requestAnimationFrame(tick);
}).catch(()=>notify('The space could not load. Refresh to try again.',0));

// Optional on-device face detection. Neither the detector nor the camera
// is touched on page load. A session token invalidates slow permission flows.
const video=document.createElement('video');
video.muted=true;video.playsInline=true;
const track=$('#track'),modal=$('dialog');
let session=0,detectorPromise,frameId;
const vision='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
async function loadDetector(){
  const {FaceDetector,FilesetResolver}=await import(vision+'/vision_bundle.mjs');
  const files=await FilesetResolver.forVisionTasks(vision+'/wasm');
  return FaceDetector.createFromOptions(files,{
    baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite'},
    runningMode:'VIDEO',minDetectionConfidence:.52
  });
}
function stopCamera(message=''){
  session++;
  active=false;
  cancelAnimationFrame(frameId);
  video.srcObject?.getTracks().forEach(t=>t.stop());
  video.srcObject=null;
  track.setAttribute('aria-pressed','false');
  track.querySelector('span').textContent='Head tracking';
  deviceAim=null;
  reset();hint();notify(message);
}
function faceView(box,w,h) {
  // Mirror webcam X so the vanishing point follows physical head motion.
  const u=(box.originX+box.width*.5)/w, v=(box.originY+box.height*.43)/h;
  const scale=box.width/w;
  if(!deviceAim)deviceAim={u,v,scale};
  const size=Math.max(.145,deviceAim.scale);
  target.x=clamp((deviceAim.u-u)*1.57/size);
  target.y=clamp((v-deviceAim.v)*1.83/size);
  target.z=clamp(.083+.56*(scale/size-1),0,.43);
}
async function startCamera(){
  modal.close();
  if(!navigator.mediaDevices?.getUserMedia){
    notify('Camera unavailable. Try the HTTPS site or use pointer controls.');return;
  }
  const code=++session;
  active=true;reset();hint();
  track.setAttribute('aria-pressed','true');
  track.querySelector('span').textContent='Stop tracking';
  notify('Allow camera access to start tracking',0);
  try {
    const stream=await navigator.mediaDevices.getUserMedia({
      video:{facingMode:'user',width:{ideal:480},height:{ideal:360}},audio:false
    });
    if(session!==code){stream.getTracks().forEach(t=>t.stop());return}
    stream.getVideoTracks()[0].onended=()=>{if(code===session)stopCamera('Camera disconnected')};
    video.srcObject=stream;
    notify('Loading on-device tracking…',0);
    await video.play();
    if(code!==session)return;
    detectorPromise??=loadDetector().catch(e=>{detectorPromise=null;throw e});
    const detector=await detectorPromise;
    if(code!==session)return;
    let prev=-100,seen=-1000,locked=false;
    notify('Sit centered and face the camera',0);
    function detect(now){
      if(code!==session)return;
      if(now-prev>40&&video.readyState>=2) {
        prev=now;
        try{
          const box=detector.detectForVideo(video,now).detections[0]?.boundingBox;
          if(box){
            faceView(box,video.videoWidth,video.videoHeight);
            if(!locked)notify('Tracking on · Lean to explore',2100);
            locked=true;seen=now;
          } else if(locked&&now-seen>850){
            locked=false;reset();notify('Move back into view',0);
          }
        } catch {stopCamera('Tracking interrupted. Pointer controls are on.');return}
      }
      frameId=requestAnimationFrame(detect);
    }
    frameId=requestAnimationFrame(detect);
  } catch(error){
    if(session!==code)return;
    stopCamera(error.name==='NotAllowedError'?'Camera access declined. Pointer controls are on.':
      'Could not start tracking. Check your camera and connection.');
  }
}
track.onclick=()=>active?stopCamera():modal.showModal();
$('#start').onclick=startCamera;
$('#close').onclick=()=>modal.close();
modal.onclick=e=>{if(e.target===modal){const b=modal.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)modal.close()}};
addEventListener('pagehide',()=>{if(active)stopCamera()});

// Quiet procedural room tone, generated from filtered noise.
let sound;
function tone(){
  if(!sound)return;
  const {ac,low,air}=sound;
  low.frequency.setTargetAtTime([108,224,67][scene],ac.currentTime,.4);
  air.frequency.setTargetAtTime([520,1700,310][scene],ac.currentTime,.5);
}
function volume(){
  if(!sound)return;
  const {ac,gain,on}=sound;
  gain.gain.setTargetAtTime(on&&!document.hidden ? .19 : 0,ac.currentTime,.13);
}
$('#sound').onclick=async()=>{
  if(!sound){
    const ac=new AudioContext(),gain=ac.createGain();
    gain.gain.value=0;gain.connect(ac.destination);
    const buffer=ac.createBuffer(1,ac.sampleRate*6,ac.sampleRate);
    const data=buffer.getChannelData(0);
    for(let k=0;k<data.length;k++)data[k]=Math.random()*2-1;
    const src=ac.createBufferSource();
    src.buffer=buffer;src.loop=true;
    function band(width,level){
      const filter=ac.createBiquadFilter(),scale=ac.createGain();
      filter.type='bandpass';filter.Q.value=width;
      scale.gain.value=level;
      src.connect(filter).connect(scale).connect(gain);
      return filter;
    }
    sound={ac,gain,on:false,low:band(1.6,2.7),air:band(.95,.22)};
    tone();src.start();
  }
  await sound.ac.resume();
  sound.on=!sound.on;
  $('#sound').setAttribute('aria-pressed',String(sound.on));
  $('#soundText').textContent=sound.on?'Sound on':'Sound off';
  volume();
};
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&active)stopCamera();
  volume();
});
