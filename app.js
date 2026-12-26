const $=s=>document.querySelector(s);
const sceneToggle=$('#scenes'), sceneList=$('#scene-list');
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
const target={x:0,y:0,z:0,lean:0},velocity={...target},eye={lean:0,x:reduced.matches ? 0 : -.39,y:0,z:0};
let last=0,elapsed=0,scene=0,requested=0,transition=null,controlled=false;
let active=false,preview=false,previewTime=0;
const hint=()=>$('#hint').textContent=preview?'Tracking preview':active?'Lean to explore':touch.matches?'Drag to explore':'Move to explore';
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
  Object.assign(target,{x:0,y:0,z:0,lean:0});
}
function point(e){
  if(active||$('dialog').open||sceneToggle.getAttribute('aria-expanded')==='true'||e.target.closest('button')) return;
  controlled=true;
  target.x=clamp(e.clientX/innerWidth*2-1);
  target.y=clamp(e.clientY/innerHeight*2-1);
}
addEventListener('pointermove',point);
addEventListener('pointerdown',point);
addEventListener('wheel',e=>{
  if(active||$('dialog').open||sceneToggle.getAttribute('aria-expanded')==='true'||e.ctrlKey)return;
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
function setScenes(open,returnFocus=false){
  sceneToggle.setAttribute('aria-expanded',String(open));
  sceneList.toggleAttribute('inert',!open);
  if(returnFocus)sceneToggle.focus({preventScroll:true});
}
sceneToggle.onclick=()=>setScenes(sceneList.hasAttribute('inert'));
tiles.forEach((button,i)=>button.onclick=()=>{
  setScenes(false,true);
  select(i);
});
function dismissScenes(event){
  if(!sceneList.hasAttribute('inert')&&!event.target.closest('.identity'))setScenes(false);
}
document.addEventListener('pointerdown',dismissScenes);
document.addEventListener('focusin',dismissScenes);
function fullscreen(){
  if(document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(()=>notify('Fullscreen is unavailable in this window.'));
}
$('#expand').hidden=!document.fullscreenEnabled;
$('#expand').onclick=fullscreen;
document.onfullscreenchange=()=>$('#expand').setAttribute('aria-pressed',String(!!document.fullscreenElement));
addEventListener('keydown',e=>{
  if($('dialog').open||e.altKey||e.metaKey||e.ctrlKey)return;
  if(!sceneList.hasAttribute('inert')){
    if(e.key==='Escape'){
      e.preventDefault();
      setScenes(false,true);
      return;
    }
    if(['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key)){
      e.preventDefault();
      const index=tiles.indexOf(document.activeElement);
      const step=e.key==='ArrowRight'||e.key==='ArrowDown'?1:-1;
      tiles[index<0?scene:(index+step+tiles.length)%tiles.length].focus();
    }
    return;
  }
  if(e.key==='ArrowRight') select(requested+1);
  if(e.key==='ArrowLeft') select(requested-1);
  if(e.key.toLowerCase()==='f'&&document.fullscreenEnabled)fullscreen();
  if(e.key==='Escape'&&active)stopCamera();
  if(e.key==='Home'||e.key.toLowerCase()==='r'){reset();motion=new HeadMotion();if(active&&!preview)notify('Hold still to recenter',1100)}
  if(!active&&['ArrowUp','ArrowDown'].includes(e.key)){
    controlled=true;
    target.z=clamp(target.z+(e.key==='ArrowUp' ? .07 : -.07),0,.43);
  }
});

// Airborne particles occupy independent depths in front of the room.
const motes=Array.from({length:155},()=>[Math.random(),Math.random(),Math.random(),Math.random()*6.28]);
function atmosphere(t,x,y,z,lean){
  const W=dust.width,H=dust.height;
  ctx.clearRect(0,0,W,H);
  if(reduced.matches)return;
  ctx.fillStyle=['#ffe9bd','#ffffcc','#ff9e79'][scene];
  for(const [u,v,d,phase] of motes){
    const speed=.007+.012*d;
    const px=(u+.024*Math.sin(t*speed*4+phase)+1)%1;
    const py=(v-t*speed*.5%1+1)%1;
    const light=scene===0?px+.46*py-.96:scene===1?px-.29:px-.5;
    ctx.globalAlpha=(.09+.49*Math.exp(-22*light*light))*(.68+.32*Math.sin(phase+t));
    ctx.beginPath();
    const depth=.18+d*.94;
    const w=1-depth*(z+lean);
    const sx=(px-.5)*(1-lean)+x*.24*(1-depth);
    const sy=(py-.5)*(1-lean)+y*.11*(1-depth);
    ctx.arc(W*(.5+sx/w),H*(.5+sy/w),(.38+1.19*d*d)/w,0,Math.PI*2);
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
  if(preview){
    // A repeatable, camera-free pass through the same tracking pipeline.
    const t=(elapsed-previewTime)%10;
    const keys=[[0,0,0,1],[.55,0,0,1],[3,.66,-.08,1.03],[3.65,.66,-.08,1.03],
      [5.9,-.62,.12,1.08],[7,-.56,.16,1.42],[8,-.51,.1,1.06],[9.7,0,0,1],[10,0,0,1]];
    const j=keys.findIndex(k=>k[0]>t),a=keys[j-1],b=keys[j];
    const at=k=>mix(a[k],b[k],smooth((t-a[0])/(b[0]-a[0])));
    const width=.23*at(3);
    const sample=motion.update({u:.5-width*at(1),v:.36+width*at(2),width},now);
    if(sample)Object.assign(target,sample);
  }
  follow(eye,velocity,target,dt,active,reduced.matches);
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
  const lean=eye.lean*(1-dive);
  const zoom=1.15+.55*Math.max(0,lean)+intro*.13+dive**2*.56;
  paint(scene,x,y,z,zoom,reduced.matches?0:elapsed,lean);
  atmosphere(elapsed,x,y,z,lean);
}
waitForImage(0).then(()=>{
  prepare();size();requestAnimationFrame(tick);
}).catch(()=>notify('The space could not load. Refresh to try again.',0));

// One frame in flight. Obsolete frames are dropped rather than queued.
// A session number prevents a late permission result from restarting video.
const video=document.createElement('video');
video.muted=true;video.playsInline=true;
const track=$('#track'),modal=$('dialog');
let session=0,worker,detector,frameId,deadline;
let motion=new HeadMotion();
function stopCamera(message=''){
  session++;
  active=false;preview=false;
  clearTimeout(deadline);
  if(video.cancelVideoFrameCallback)video.cancelVideoFrameCallback(frameId);
  else cancelAnimationFrame(frameId);
  worker?.terminate();worker=null;
  detector?.close();detector=null;
  video.srcObject?.getTracks().forEach(t=>t.stop());
  video.srcObject=null;
  track.setAttribute('aria-pressed','false');
  track.setAttribute('aria-label','Head tracking');
  track.querySelector('span').textContent='Head tracking';
  reset();hint();notify(message);
}
function enterMode(label){
  modal.close();active=true;reset();hint();
  motion=new HeadMotion();
  track.setAttribute('aria-pressed','true');
  track.setAttribute('aria-label',label);
  track.querySelector('span').textContent=label;
}
function scheduleFrame(fn){
  if(video.requestVideoFrameCallback){
    frameId=video.requestVideoFrameCallback((t,meta)=>fn(t,meta.mediaTime));
  }else frameId=requestAnimationFrame(t=>fn(t,video.currentTime));
}

async function startCamera(){
  if(!navigator.mediaDevices?.getUserMedia){
    modal.close();notify('Camera unavailable. Try the HTTPS site or use pointer controls.');return;
  }
  const code=++session;
  enterMode('Stop tracking');
  notify('Allow camera access to start tracking',0);
  const valid=()=>code===session;
  const fail=()=>{if(valid())stopCamera('Tracking interrupted. Pointer controls are on.')};
  try {
    const stream=await navigator.mediaDevices.getUserMedia({
      video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:30}},audio:false
    });
    if(!valid()){stream.getTracks().forEach(t=>t.stop());return}
    stream.getVideoTracks()[0].onended=()=>{if(valid())stopCamera('Camera disconnected')};
    video.srcObject=stream;
    notify('Loading on-device tracking…',0);
    deadline=setTimeout(fail,35000);
    await video.play();
    if(!valid())return;
    let seen=0,locked=false,media=-1,fallback=false;
    function result(pose,now){
      if(!valid())return;
      const view=motion.update(pose,now);
      if(view){
        Object.assign(target,view);
        if(!locked)notify('Tracking on · Lean to explore',1700);
        locked=true;seen=now;
      }else if(locked&&now-seen>950){
        // Brief occlusions hold the last pose. Ease back if the face leaves.
        locked=false;reset();notify('Move back into view',0);
      }
      scheduleFrame(sample);
    }
    function ready(){
      clearTimeout(deadline);
      notify('Look straight ahead for a moment',0);
      scheduleFrame(sample);
    }
    async function runLocal(){
      if(fallback||!valid())return;
      fallback=true;
      worker?.terminate();worker=null;
      try{
        const local=await createTracker();
        if(!valid()){local.close();return}
        detector=local;
        ready();
      }catch{fail()}
    }
    async function sample(now,stamp){
      if(!valid())return;
      if(video.readyState<2||stamp===media){scheduleFrame(sample);return}
      media=stamp;
      const current=worker;
      try{
        if(current){
          const frame=await createImageBitmap(video);
          if(!valid()||worker!==current){frame.close();return}
          current.postMessage({frame,now},[frame]);
        }else{
          const points=detector.detectForVideo(video,now).faceLandmarks[0];
          result(measure(points,video.videoHeight/video.videoWidth),now);
        }
      }catch{if(current)runLocal();else fail()}
    }
    if(typeof Worker==='undefined'||!window.createImageBitmap||!window.OffscreenCanvas){
      runLocal();return;
    }
    try{
      worker=new Worker('tracking.js?v=2');
      worker.onerror=e=>{e.preventDefault();runLocal()};
      worker.onmessage=({data})=>{
        if(!valid()||fallback)return;
        if(data.failed)runLocal();
        else if(data.ready)ready();
        else result(data.pose,data.now);
      };
      worker.postMessage({});
    }catch{runLocal()}
  } catch(error){
    if(!valid())return;
    stopCamera(error.name==='NotAllowedError'?'Camera access declined. Pointer controls are on.':
      'Could not start tracking. Check your camera and connection.');
  }
}
track.onclick=()=>active?stopCamera():modal.showModal();
$('#start').onclick=startCamera;
$('#preview').onclick=()=>{
  preview=true;
  previewTime=elapsed;
  enterMode('Stop preview');
};
$('#close').onclick=()=>modal.close();
modal.onclick=e=>{
  if(e.target!==modal)return;
  const b=modal.getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)modal.close();
};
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
