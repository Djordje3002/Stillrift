// Each room is reconstructed in the coordinates of its reference camera.
// The outer edge of each side wall has inverse depth 1. The smaller
// rectangle at the back has inverse depth "end".
const rooms = [
  {x:.492, y:.569, roof:1.02, floor:.382, end:.134},
  {x:.5,   y:.591, roof:.714, floor:.446, end:.117},
  {x:.5,   y:.684, roof:.945, floor:.115, end:.087}
];
const plateRatio = 1672 / 941;
function roomMesh(r, lamps) {
  const vertices = [];
  const quad = (a,b,c,d) => vertices.push(...a,...b,...c,...a,...c,...d);
  const ring = k => [[0,-r.roof],[1,-r.roof],[1,r.floor],[0,r.floor]].map(
    ([x,y]) => [r.x+(x-r.x)*k,r.y+y*k,k,0]);
  const back = ring(r.end), front = ring(1);
  quad(...back);
  for (let i=0; i<4; i++) {
    const j=(i+1)%4;
    quad(front[i],front[j],back[j],back[i]);
  }
  // Continue the ground below the near corners in low-angle rooms.
  const extra=ring((1-r.y)/r.floor);
  if (extra[2][2]>1) quad(front[3],front[2],extra[2],extra[3]);
  if (lamps) {
    // The pendant lights hang at a fixed depth, separate from the ceiling.
    function pendant(depth, rows) {
      let prev;
      for (const [y,l,h] of rows) {
        const a=[l/1672,y/941,depth,1], b=[h/1672,y/941,depth,1];
        if (prev) quad(prev[0],prev[1],b,a);
        prev=[a,b];
      }
    }
    pendant(.337,[[210,824,831],[318,824,830],[323,820,834],[331,820,834],
      [336,810,844],[344,806,848],[348,811,843],[351,824,831]]);
    pendant(.526,[[30,829,842],[36,831,839],[123,831,839],[131,824,846],
      [148,822,848],[153,818,854],[164,803,869],[182,791,880],
      [190,792,879],[196,807,863],[199,826,847]]);
  }
  return new Float32Array(vertices);
}
const vertexSource = `#version 300 es
in vec4 point;
uniform vec3 eye;
uniform vec2 fit;
uniform vec2 center;
out vec2 uv;
out float fixture;
void main(){
  uv = point.xy;
  fixture = point.w;
  float d = point.z;
  // Project the eye through a stationary screen. The near plane stays
  // anchored and the vanishing point follows the viewer.
  float w = 1.0-eye.z*min(d,1.35);
  vec2 p = uv-center + (center-.5)*w + eye.xy*(1.0-min(d,1.35));
  gl_Position = vec4(p*fit*vec2(2.,-2.),0.,w);
}`;
const fragmentSource = `#version 300 es
precision highp float;
in vec2 uv;
in float fixture;
uniform sampler2D plate;
uniform int room;
uniform float time;
out vec4 color;
void main(){
  vec2 q=uv;
  if(room==0 && fixture<.5){
    // Sample the adjacent concrete behind the hanging fixtures.
    vec2 p=uv*vec2(1672.,941.);
    if(p.y>29. && p.y<201. && abs(p.x-835.) < (p.y<121.?7.:p.y<150.?16.:48.)) q.x+=.064;
    if(p.y>201. && p.y<352. && abs(p.x-827.) < (p.y<318.?5.:23.)) q.x-=.035;
  }
  if(room==2){
    float water = smoothstep(.703,.84,uv.y-.17*abs(uv.x-.5));
    float wave = sin(uv.y*320.+time*1.15+sin(uv.x*28.))+sin(uv.y*217.-time*.83+uv.x*13.);
    q += water*wave*vec2(.00062,.00115);
  }
  vec3 rgb=texture(plate,q).rgb;
  if(room==2) rgb.r*=.99+.025*sin(time*1.5);
  color=vec4(rgb,1.);
}`;

function buildSpace(canvas, images) {
  if(location.protocol==='file:') return null;
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false});
  if(!gl) return null;
  const program=gl.createProgram();
  for(const [kind,src] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]) {
    const shader=gl.createShader(kind);
    gl.shaderSource(shader,src);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) {
    console.warn(gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);
  const u = Object.fromEntries(['eye','fit','center','room','time'].map(name=>
    [name,gl.getUniformLocation(program,name)]));
  const loc=gl.getAttribLocation(program,'point');
  gl.enableVertexAttribArray(loc);
  const meshes=rooms.map((r,i)=>{
    const mesh=roomMesh(r,i===0);
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);
    return {buffer,count:mesh.length/4};
  });
  return function draw(i,x,y,z,zoom,t) {
    const mesh=meshes[i],r=rooms[i];
    if(!mesh.texture) {
      mesh.texture=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,mesh.texture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,images[i]);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    const ratio=canvas.width/canvas.height/plateRatio;
    gl.bindTexture(gl.TEXTURE_2D,mesh.texture);
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);
    gl.vertexAttribPointer(loc,4,gl.FLOAT,false,0,0);
    gl.uniform3f(u.eye,x*.211,y*(i===2?.043:.111),z);
    gl.uniform2f(u.fit,Math.max(1,1/ratio)*zoom,Math.max(1,ratio)*zoom);
    gl.uniform2f(u.center,r.x,r.y);
    gl.uniform1i(u.room,i);
    gl.uniform1f(u.time,t);
    gl.drawArrays(gl.TRIANGLES,0,mesh.count);
  };
}

// CSS compositor fallback for direct file previews and non-WebGL browsers.
// Clip the same five planes and transform them in homogeneous coordinates.
function cssSpace(root,images) {
  let last=-1,planes=[];
  return (i,x,y,z,zoom)=>{
    const r=rooms[i];
    const eyeX=x*.211,eyeY=y*(i===2?.043:.111);
    if(last!==i){
      last=i;
      root.replaceChildren();
      const depths=[[-1/r.x,0,1],[0,-1/r.roof,r.y/r.roof],[1/(1-r.x),0,-r.x/(1-r.x)],
        [0,1/r.floor,-r.y/r.floor],[0,0,r.end]];
      const ring=d=>[[-r.x,-r.roof],[1-r.x,-r.roof],[1-r.x,r.floor],[-r.x,r.floor]]
        .map(([a,b])=>100*(r.x+a*d)+'% '+100*(r.y+b*d)+'%');
      const f=ring(3),b=ring(r.end);
      planes=depths.map(([a,beta,c],k)=>{
        const el=document.createElement('div');
        const prev=(k+3)%4;
        const clip=k===4?b:[b[prev],b[k],f[k],f[prev]];
        el.style.cssText='position:absolute;inset:0;transform-origin:0 0;background:center/100% 100% url('+images[i].src+');clip-path:polygon('+clip.join(',')+')';
        root.append(el);
        return {el,a,b:beta,c};
      });
      root.style.backgroundImage='url('+images[i].src+')';
    }
    const W=Math.max(innerWidth,innerHeight*plateRatio)*zoom,H=W/plateRatio;
    root.style.width=W+'px';root.style.height=H+'px';
    root.style.inset=(innerHeight-H)/2+'px auto auto '+(innerWidth-W)/2+'px';
    const dx=eyeX+r.x*z,dy=eyeY+r.y*z;
    for(const {el,a,b,c} of planes){
      el.style.transform='matrix3d('+[1-dx*a,-dy*a*H/W,0,-z*a/W,
        -dx*b*W/H,1-dy*b,0,-z*b/H,0,0,1,0,(eyeX-dx*c)*W,(eyeY-dy*c)*H,0,1-z*c].join(',')+')';
    }
  };
}
