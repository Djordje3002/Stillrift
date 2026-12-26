// Used by the camera worker and the main-thread fallback.
async function createTracker() {
  const url='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const {FaceLandmarker,FilesetResolver}=await import(url+'/vision_bundle.mjs');
  const files=await FilesetResolver.forVisionTasks(url+'/wasm');
  return FaceLandmarker.createFromOptions(files,{
    baseOptions:{
      modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
      delegate:'CPU'
    },
    runningMode:'VIDEO',numFaces:1,minTrackingConfidence:.55
  });
}

function measure(points,aspect){
  if(!points)return null;
  // Use stable eye corners, not the pupils, so glancing around or blinking
  // doesn't pan the scene. Z is in the same units as normalized X.
  function span(i,j){
    const a=points[i],b=points[j];
    return Math.hypot(a.x-b.x,(a.y-b.y)*aspect,a.z-b.z);
  }
  const width=.63*span(127,356)+.37*span(33,263)*1.43;
  if(!(width>.065&&width<1.15))return null;
  const mid=k=>(points[33][k]+points[133][k]+points[362][k]+points[263][k])*.25;
  return {u:mid('x'),v:mid('y')*aspect,width};
}

if(typeof document==='undefined'){
  let tracker;
  self.onmessage=async({data:{frame,now}})=>{
    try {
      if(!frame){
        tracker=await createTracker();
        self.postMessage({ready:true});
      } else {
        const points=tracker.detectForVideo(frame,now).faceLandmarks[0];
        self.postMessage({pose:measure(points,frame.height/frame.width),now});
      }
    } catch {
      self.postMessage({failed:true});
    } finally {frame?.close()}
  };
}

// Calibrate over several observations. A velocity-sensitive low-pass
// filter suppresses still-frame noise without penalizing deliberate motion.
class HeadMotion {
  constructor(){
    this.origin=null;
    this.samples=[];
    this.last=null;
    this.state={};
  }
  filter(axis,value,dt){
    const s=this.state[axis]??={raw:value,out:value,velocity:0};
    const alpha=hz=>1-Math.exp(-2*Math.PI*hz*dt);
    const speed=(value-s.raw)/dt;
    s.raw=value;
    s.velocity+=alpha(3.2)*(speed-s.velocity);
    const hz=axis==='lean' ? .72+Math.abs(s.velocity)*5:1.06+Math.abs(s.velocity)*3.6;
    s.out+=alpha(Math.min(13,hz))*(value-s.out);
    return s.out;
  }
  update(p,now){
    if(!p)return null;
    const gap=now-this.last;
    if(gap>250){this.state={};this.samples=[]}
    this.last=now;
    if(!this.origin){
      this.samples.push(p);
      if(this.samples.length<7)return null;
      const median=k=>this.samples.map(a=>a[k]).sort((a,b)=>a-b)[3];
      this.origin={u:median('u'),v:median('v'),width:median('width')};
      this.samples=[];
    }
    const dt=Math.max(.008,Math.min(.1,gap/1000));
    const {u,v,width}=this.origin;
    // Convert image-space displacements to head widths at the current
    // distance. Soft limits keep motion continuous near the frame edges.
    const x=Math.tanh(1.75*(u-p.u)/p.width);
    const y=Math.tanh(2.19*(p.v-v)/p.width);
    const lean=.17*Math.tanh(3.7*(1-width/p.width));
    return {
      x:this.filter('x',x,dt),
      y:this.filter('y',y,dt),
      lean:this.filter('lean',lean,dt)
    };
  }
}

// Exact critically damped response for a fixed target between observations.
function follow(eye,velocity,target,dt,tracking,reduced){
  for(const k of ['x','y','lean','z']){
    const rate=tracking?(k==='lean'?23:38):16;
    const delta=eye[k]-target[k];
    const a=velocity[k]+rate*delta;
    const decay=reduced?0:Math.exp(-rate*dt);
    eye[k]=target[k]+(delta+a*dt)*decay;
    velocity[k]=(velocity[k]-a*rate*dt)*decay;
  }
}
