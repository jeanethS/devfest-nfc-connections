import * as T from 'three';
import { OPENING, transitionMs } from './story-timing.js';
import { createHands } from './cosmic-hand.js';

const tau = Math.PI * 2;
const point = (x, y, z = 0) => new T.Vector3(x, y, z);
const seed = i => T.MathUtils.euclideanModulo(Math.sin(i * 174.31 + .37) * 45113.73, 1);

function tube(points, radius, material, steps = 20) {
  const curve = new T.CatmullRomCurve3(points);
  return new T.Mesh(new T.TubeGeometry(curve, steps, radius, 5, false), material);
}

function ellipsoid(parent, center, scale, material) {
  const mesh = new T.Mesh(new T.SphereGeometry(1, 24, 16), material);
  mesh.position.copy(center);
  mesh.scale.copy(scale);
  parent.add(mesh);
  return mesh;
}

const noise = `
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise2(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}`;

function wingSurface(hind, material, rim, vein) {
  // Radial coordinates follow the veins from the hinge to the scalloped margin.
  const outline = hind
    ? [[.06,.00],[.64,.28],[1.20,.20],[1.54,-.08],[1.55,-.32],[1.41,-.47],[1.38,-.59],[1.23,-.65],[1.05,-.72],[.91,-1.08],[.86,-.79],[.66,-.83],[.42,-.7],[.22,-.47],[.04,-.24]]
    : [[.06,.17],[.32,.54],[.74,1.00],[1.32,1.43],[1.78,1.61],[1.94,1.64],[1.91,1.37],[1.81,1.04],[1.77,.91],[1.62,.65],[1.60,.55],[1.40,.34],[1.36,.26],[1.10,.15],[.78,.07],[.37,.04],[.06,.04]];
  const edge = new T.CatmullRomCurve3(outline.map(([x,y])=>point(x,y)));
  const hinge = hind ? -.14 : .13;
  function surface(r, t) {
    const v = edge.getPointAt(t);
    const bow = Math.sin(r * Math.PI) * (.16 + .06 * Math.sin(t * 9));
    return point(.045 + (v.x - .045)*r, hinge + (v.y-hinge)*r + .035*Math.sin(t*9)*Math.sin(r*Math.PI),
      bow + r*r*(.08*Math.cos(t*7) + .04*Math.sin(t*24)) + (hind ? -.08 : .02));
  }
  const group = new T.Group(), positions=[], uvs=[], indices=[];
  const rows=18, cols=80;
  for(let j=0;j<=rows;j++) for(let k=0;k<=cols;k++){
    const r=j/rows, t=k/cols, v=surface(r,t);
    positions.push(v.x,v.y,v.z); uvs.push(r,t);
    if(j && k){const n=j*(cols+1)+k; indices.push(n-cols-2,n-1,n,n-cols-2,n,n-cols-1);}
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  group.add(new T.Mesh(geometry,material));
  group.add(tube(Array.from({length:61},(_,i)=>surface(1,i/60)),.009,rim,100));
  // Merge raised vein tubes so the capillaries share a single draw call per wing.
  const veins=[];
  function trace(fn, radius) {
    const curve=new T.CatmullRomCurve3(Array.from({length:12},(_,i)=>fn(i/11)));
    const tubeGeo=new T.TubeGeometry(curve,16,radius,4,false).toNonIndexed();
    veins.push(...tubeGeo.attributes.position.array);
    tubeGeo.dispose();
  }
  for(let n=1;n<13;n++){
    const t=n/13;
    trace(r=>surface(r,t + .025*Math.sin(Math.PI*r)*Math.cos(t*7)),.0055);
    for(let b=0;b<3;b++){
      const start=.39+b*.16;
      trace(f=>surface(start+f*.19,t+f*.053),.0024);
    }
  }
  const veinsGeo=new T.BufferGeometry();
  veinsGeo.setAttribute('position',new T.Float32BufferAttribute(veins,3));
  group.add(new T.Mesh(veinsGeo,vein));
  // Deposits of scales along the vein tips scatter different colours as
  // each wing rolls. Mirror the geometry on the opposite side.
  const scales=[];
  for(let i=0;i<3400;i++){
    const t=seed(i+2);
    const r=i<1100 ? 1-.13*seed(i+11)**3 : Math.sqrt(seed(i+711));
    const v=surface(r,t);
    scales.push(v.x,v.y,v.z+.005+.018*seed(i+87));
  }
  const scalesGeo=new T.BufferGeometry();
  scalesGeo.setAttribute('position',new T.Float32BufferAttribute(scales,3));
  group.add(new T.Points(scalesGeo,new T.ShaderMaterial({
    uniforms:material.uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float time, detail, pixelRatio;
      varying vec4 ink;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        float sparkle=.5+.5*sin(time*2.+position.y*181.+position.x*153.);
        vec3 tint=mix(vec3(.47,.89,1.),vec3(1.,.56,.79),smoothstep(.1,1.85,position.x));
        ink=vec4(tint,(.17+.58*sparkle)*detail);
        gl_PointSize=pixelRatio*(.85+1.35*pow(sparkle,5.));
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`varying vec4 ink;
      void main(){vec2 d=gl_PointCoord-.5;gl_FragColor=vec4(ink.rgb,ink.a*exp(-dot(d,d)*12.));}`
  })));
  return group;
}

function butterfly(clock,pixelRatio,detail) {
  const foil = new T.ShaderMaterial({
    uniforms: { time:clock,pixelRatio,detail }, side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    vertexShader:`varying vec2 vUv; varying vec3 n; varying vec3 v;
    void main(){vUv=uv;vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}`,
    fragmentShader:`uniform float time; varying vec2 vUv; varying vec3 n; varying vec3 v;
    ${noise}
    void main(){
      float r=vUv.x,t=vUv.y;
      float tilt=abs(dot(normalize(n),normalize(v)));
      float grain=noise2(vec2(r*20.,t*39.))*.5+noise2(vec2(r*80.,t*93.))*.24;
      float lamella=sin(r*185.+noise2(vec2(r*9.,t*16.))*5.);
      float scales=hash(floor(vec2(r*220.+floor(t*210.)*.5,t*210.)));
      float band=.5+.5*cos(13.*r-8.*t+grain*6.+tilt*6.);
      float fringe=pow(1.-tilt,2.);
      vec3 hue=mix(vec3(.36,.09,.58),vec3(.98,.26,.68),band*.52+r*.47);
      float pearl=.5+.5*cos(7.*r+tilt*3.+t*8.+grain*2.);
      hue=mix(hue,vec3(.38,.78,1.),.57*pow(pearl,3.));
      hue=mix(hue,vec3(1.,.55,.59),.72*smoothstep(.78,1.,r)*tilt);
      hue=mix(hue,vec3(.40,.50,1.),smoothstep(.55,.84,grain+fringe*.35));
      float caustic=pow(max(0.,sin(r*12.+t*22.+grain*6.+tilt*6.+.3*sin(time*.45))),12.);
      float diffraction=pow(max(0.,cos(t*12.+tilt*8.+r*6.)),12.);
      hue=mix(hue,vec3(.46,.76,1.),diffraction*.38);
      float glints=smoothstep(.91,.995,scales)*(.35+band*.65);
      vec3 color=hue*(.44+grain*.7+lamella*.09)+caustic*vec3(.31,.18,.28)+glints*vec3(.72,.61,.77);
      color+=vec3(.5,.23,.47)*exp(-65.*(1.-r));
      gl_FragColor=vec4(color,.47+.24*band+.11*glints);
    }`
  });
  const rim=new T.MeshBasicMaterial({color:0xffd5ec});
  const vein=new T.MeshBasicMaterial({color:0xe89cce,transparent:true,opacity:.68,depthWrite:false});
  const shell=new T.MeshStandardMaterial({color:0xdba5ec,metalness:.42,roughness:.25,emissive:0x652846});
  const group=new T.Group(), wings=[];
  const front=wingSurface(false,foil,rim,vein), hind=wingSurface(true,foil,rim,vein);
  for(const side of [-1,1]){
    const pivot=new T.Group();
    pivot.scale.x=side;
    pivot.add(front.clone(),hind.clone());
    group.add(pivot); wings.push(pivot);
  }
  for(let i=0;i<8;i++){
    const w=.055*Math.sin((i+1)/10*Math.PI)+.022;
    ellipsoid(group,point(0,-.55+i*.068,.035),point(w,.083,w),shell);
  }
  ellipsoid(group,point(0,.11,.05),point(.092,.24,.125),shell);
  ellipsoid(group,point(0,.34,.075),point(.093,.091,.108),shell);
  for(const side of [-1,1]){
    ellipsoid(group,point(side*.082,.35,.13),point(.044,.056,.037),rim);
    const tip=point(side*.31,.91,.13);
    group.add(tube([point(side*.047,.39,.075),point(side*.10,.62,.12),point(side*.21,.84,.17),tip],.009,vein));
    ellipsoid(group,tip,point(.023,.038,.021),rim);
    for(let i=0;i<3;i++)group.add(tube([point(side*.05,.16-i*.09,.10),point(side*.17,.12-i*.12,.18),point(side*(.21+i*.027),-.02-i*.14,.13)],.009,shell));
  }
  return {group,wings};
}

function blackHole(clock,energy){
  const group=new T.Group();
  const core=new T.Mesh(new T.CircleGeometry(.55,96),new T.MeshBasicMaterial({color:0x030106}));
  group.add(core);
  const disk=new T.Mesh(new T.RingGeometry(.53,2.08,144,24),new T.ShaderMaterial({
    uniforms:{time:clock,energy},side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`varying vec2 disk;
      void main(){
        disk=position.xy;
        // Lens the far side of the accretion disk over the black core.
        float back=smoothstep(.02,.42,-disk.y);
        float lift=.49*back*exp(-1.75*disk.x*disk.x-1.22*abs(length(disk)-.65));
        vec3 curved=vec3(disk,-lift);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(curved,1.);
      }`,
    fragmentShader:`uniform float time,energy; varying vec2 disk; ${noise}
    void main(){float r=length(disk), a=atan(disk.y,disk.x);
      vec2 dir=disk/r; float swirl=time*(.24+r*-.06)+r*3.;
      vec2 flow=mat2(cos(swirl),-sin(swirl),sin(swirl),cos(swirl))*dir;
      float dust=noise2(flow*9.+vec2(r*6.,r*20.));
      float streak=.5+.5*cos(r*106.+dust*9.+sin(a*4.-time)*1.5);
      float fine=pow(streak,3.);float heat=exp(-2.5*abs(r-.68));
      float edge=smoothstep(.53,.63,r)*(1.-smoothstep(1.43,2.08,r));
      float strength=edge*(.17+1.16*heat)*(.55+fine*.72+dust*.61)*(1.+energy*.21);
      vec3 col=mix(vec3(.46,.18,.76),vec3(1.,.61,.72),heat*.77+fine*.21);
      gl_FragColor=vec4(col,min(.99,strength));
    }`
  }));
  disk.rotation.x=1.77; group.add(disk);
  const halo=new T.Mesh(new T.PlaneGeometry(2.4,2.4),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{time:clock},
    vertexShader:`varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float time;varying vec2 p;void main(){float r=length(p);
      float d=abs(r-.555);float ridge=exp(-d*127.)+.46*exp(-d*35.)+.24*exp(-d*9.);
      float a=atan(p.y,p.x);float arc=.70+.30*sin(a-.25);
      float echo=exp(-abs(r-.589)*230.)*.32*(.6+.4*sin(a*6.+time*.3));
      gl_FragColor=vec4(mix(vec3(.98,.36,.68),vec3(1.,.85,.82),exp(-d*85.)),(ridge+echo)*arc);}`
  }));
  halo.position.z=.018; group.add(halo);
  group.add(signalGlyphs(clock,energy));
  group.rotation.z=.12;
  group.position.set(0,-1.18,0);
  return group;
}

// Small additive patch. All three shaders use units of canvas height.
function lightWave(time, wave) {
  const material = new T.ShaderMaterial({
    uniforms: { time, wave }, transparent: true, depthTest: false, depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform vec4 wave;
      varying vec2 p;
      void main(){
        p=position.xy;
        gl_Position=vec4(wave.xy+.58*p/vec2(wave.w,1.),0.,1.);
      }`,
    fragmentShader: `
      uniform vec4 wave;
      uniform float time;
      varying vec2 p;
      void main(){
        float radius=length(p);
        float a=atan(p.y,p.x)+time*.9;
        float silk=.032*sin(3.*a+radius*11.)+.016*cos(7.*a-radius*9.);
        float d=radius*(1.+silk)-(1.-wave.z)*.85-.07;
        float crest=exp(-abs(d)*72.)+.38*exp(-abs(d+.075)*48.);
        float halo=.22*exp(-radius*radius*9.)+.21*exp(-abs(d)*12.);
        vec3 ink=mix(vec3(.47,.96,1.),vec3(1.,.44,.88),.5+.5*sin(a*2.+radius*6.));
        gl_FragColor=vec4(ink,(.56*crest+halo)*wave.z*(1.-smoothstep(.80,1.,radius)));
      }`
  });
  const plane = new T.Mesh(new T.PlaneGeometry(2,2), material);
  plane.frustumCulled = false;
  return plane;
}

function dustField(clock,energy,wave){
  const vertices=[],props=[];
  for(let i=0;i<440;i++){
    const a=seed(i*8)*tau, r=.65+seed(i*5+1)*2.35;
    if(i<230)vertices.push(Math.cos(a)*r,-1.15+Math.sin(a)*r*.19+.15*seed(i),Math.sin(a)*r);
    else vertices.push((seed(i)-.5)*5.8,(seed(i+51)-.5)*4.7,(seed(i+617)-.6)*3);
    props.push(seed(i+8),seed(i+123));
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('aSeed',new T.Float32BufferAttribute(props,2));
  const mat=new T.ShaderMaterial({
    uniforms:{time:clock,energy,wave},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`uniform vec4 wave;attribute vec2 aSeed;uniform float time,energy;varying vec2 s;void main(){s=aSeed;
      vec3 p=position;float spin=time*(.018+.03*s.x)+energy*.09;
      p.xz=mat2(cos(spin),-sin(spin),sin(spin),cos(spin))*p.xz;
      p.y+=.035*sin(time*.48+12.*s.y);p.xy*=1.+energy*.045;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      vec2 delta=gl_Position.xy/gl_Position.w-wave.xy;
      float light=wave.z*(1.-smoothstep(0.,.62,length(delta*vec2(wave.w,1.))));
      gl_Position.xy+=vec2(delta.y/wave.w,-delta.x*wave.w)*light*gl_Position.w;
      gl_PointSize=(1.3+3.6*pow(s.x,4.))*(1.+energy*.5+light*3.);}`,
    fragmentShader:`varying vec2 s;uniform float time;void main(){float d=length(gl_PointCoord-.5)*2.;
      float alpha=(1.-smoothstep(.1,1.,d))*(.22+.49*s.x)*(.8+.2*sin(time+s.y*55.));
      gl_FragColor=vec4(mix(vec3(.63,.52,1.),vec3(1.,.54,.82),s.y),alpha);}`
  });
  return new T.Points(geo,mat);
}

// Typeset once; bend the two streams around the event horizon in the vertex
// shader. The surface recedes into depth and scrolls toward the same centre.
function signalGlyphs(clock,energy){
  const sheet=document.createElement('canvas');
  sheet.width=1024; sheet.height=256;
  const ctx=sheet.getContext('2d');
  ctx.font='500 20px monospace';
  ctx.fillStyle='#fff';
  const phrases=['HOLA  /  DEVFEST  ·  0101  /  IDEA  +  ENCUENTRO   ',
    '↳   CONTACTO   ·   1010   /   HISTORIA   ✳   SEÑAL   '];
  for(let i=0;i<9;i++)ctx.fillText(phrases[i%2].repeat(3),-Math.floor(seed(i)*520),24+i*28);
  const words=new T.CanvasTexture(sheet);
  words.wrapS=T.RepeatWrapping;
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,blending:T.AdditiveBlending,
    uniforms:{time:clock,energy,words:{value:words}},
    vertexShader:`
      varying vec2 vUv; uniform float time,energy;
      void main(){
        vUv=uv;
        float x=position.x, y=position.y;
        float bend=exp(-abs(x)*1.83);
        float arch=.35+.65*smoothstep(-.22,.24,y);
        y*=.58+.21*abs(x);
        y+=bend*(1.70*arch-.51)+.042*sin(x*2.+time*.38);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(x,y,-.24-.25*abs(x),1.);
      }`,
    fragmentShader:`
      uniform sampler2D words; uniform float time,energy; varying vec2 vUv;
      void main(){
        float side=sign(vUv.x-.5);
        float x=abs(vUv.x-.5)*2.;
        float a=texture2D(words,vec2(vUv.x*2.+side*time*.031,vUv.y)).a;
        float fade=smoothstep(.08,.28,x)*(1.-smoothstep(.65,1.,x));
        fade*=sin(3.14159*vUv.y);
        vec3 tint=mix(vec3(.44,.62,1.),vec3(1.,.43,.69),vUv.x);
        gl_FragColor=vec4(tint,a*fade*(.51+.12*energy));
      }`
  });
  return new T.Mesh(new T.PlaneGeometry(5.6,.94,90,16),material);
}

const ease = value => {
  const x=T.MathUtils.clamp(value,0,1);
  return x*x*(3-2*x);
};
const ramp=(time,start,end)=>ease((time-start)/(end-start));

// Control points in fractions of the camera's half-width and half-height.
// Z stays in world space. The second curve turns toward the lens, then hands
// the path off to a moving target on the actual sculpt, not a screen position.
function flightPoint(out,t,frame,palm) {
  const {enter,turn,approach,land}=OPENING;
  let x,y,z;
  if(t<turn){
    const u=Math.max(0,(t-enter)/(turn-enter));
    x=-1.35+2.12*(u+Math.sin(Math.PI*u*.5)*.65)/1.65;
    y=.22+.16*Math.sin(tau*u-.36)+.22*u;
    z=-.86+1.1*Math.sin(Math.PI*u)+.49*u;
  }else if(t<approach){
    const u=(t-turn)/(approach-turn);
    x=.77+.66*u*(1-u)*(1-u)-.69*ease(u);
    y=.384+.60*u*(1-u)*(1-u)-.174*ease(u);
    z=-.37+2.36*ease(u);
  }else{
    const u=ramp(t,approach,land);
    x=.08-.11*Math.sin(u*Math.PI);
    y=.21+.24*Math.sin(u*Math.PI);
    z=1.99-.38*u;
  }
  const perspective=1-z/frame.distance;
  out.set(x*frame.width*perspective,y*frame.height*perspective,z);
  if(t>=approach)out.lerp(palm,ramp(t,approach,land));
  return out;
}

// Evaluate the recent path at the requested instant. Sampling it analytically
// keeps the same curl and taper when scrubbing backwards or dropping frames.
function flightTrail(pixelRatio){
  const count=128, strands=6;
  const geometry=new T.BufferGeometry();
  const positions=new T.BufferAttribute(new Float32Array(count*strands*3),3);
  const seeds=[];
  positions.setUsage(T.DynamicDrawUsage);
  for(let i=0;i<count*strands;i++)seeds.push(Math.floor(i/strands)/count,seed(i+174));
  geometry.setAttribute('position',positions);
  geometry.setAttribute('phase',new T.Float32BufferAttribute(seeds,2));
  const fade={value:1};
  const material=new T.ShaderMaterial({
    uniforms:{pixelRatio,fade},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec2 phase;uniform float pixelRatio,fade;varying vec4 ink;
      void main(){
        float age=phase.x,glint=phase.y;
        float light=(1.-age)*(1.-age);
        ink=vec4(mix(vec3(.5,.77,1.),vec3(1.,.38,.73),glint),(.14+.74*glint)*light*fade);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=pixelRatio*(1.6+3.7*pow(glint,5.)+1.2*light);
      }`,
    fragmentShader:`
      varying vec4 ink;
      void main(){vec2 d=gl_PointCoord-.5;gl_FragColor=vec4(ink.rgb,ink.a*exp(-dot(d,d)*15.));}
    `
  });
  const cloud=new T.Points(geometry,material);
  cloud.frustumCulled=false;
  const p=point(0,0);
  function update(t,frame,palm){
    fade.value=1-ramp(t,OPENING.land-.38,OPENING.land+.30);
    for(let i=0;i<count;i++){
      const age=i/count;
      flightPoint(p,t-.88*age,frame,palm);
      for(let j=0;j<strands;j++){
        const k=i*strands+j;
        const a=t*3-age*9+j*2.39;
        const radius=(.019+.14*age)*(.32+seeds[k*2+1]);
        positions.setXYZ(k,p.x+Math.sin(a)*radius,p.y+Math.cos(a)*radius-.16*age*age,p.z+radius*.4);
      }
    }
    positions.needsUpdate=true;
  }
  return {cloud,update};
}

export async function createScene(host,{manual=false}={}){
  const renderer=new T.WebGLRenderer({
    antialias:true,alpha:true,powerPreference:'low-power',preserveDrawingBuffer:manual
  });
  renderer.setClearColor(0x000000,0);
  renderer.outputColorSpace=T.SRGBColorSpace;
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(31,1,.1,48);
  const time={value:0}, energy={value:0};
  const pixelRatio={value:1}, detail={value:1};
  const insect=butterfly(time,pixelRatio,detail), portal=blackHole(time,energy);
  const handDetail={value:1};
  const wave={value:new T.Vector4(0,0,0,1)};
  const ripple=manual ? null : lightWave(time,wave);
  if(ripple)scene.add(ripple);
  const {hands,skinDust}=await createHands(time,energy,pixelRatio,handDetail,wave);
  const dust=dustField(time,energy,wave), trail=flightTrail(pixelRatio);
  scene.add(insect.group,portal,...hands,dust,trail.cloud,new T.HemisphereLight(0xffddff,0x5c3467,1.55));
  const key=new T.DirectionalLight(0xffdcff,3);key.position.set(-2,4,5);scene.add(key);
  host.append(renderer.domElement);
  const target=new T.Vector2(),aim=new T.Vector2(),palm=point(0,0),foot=point(0,0);
  const frameSize={width:0,height:0,distance:0};
  const cast=[...hands,insect.group,portal];
  let active=false,inView=true,lost=false,raf=0,last=0,compact=false,beat='',beatAt=0;
  let previous=null,canvasWidth=0,canvasHeight=0,ready=false;

  function resize(){
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    canvasWidth=w;canvasHeight=h;
    compact=!manual&&matchMedia('(max-width:740px)').matches;
    pixelRatio.value=manual ? 1 : Math.min(devicePixelRatio||1,compact?1.5:1.8,Math.sqrt(1450000/(w*h)));
    renderer.setPixelRatio(pixelRatio.value);
    renderer.setSize(w,h,false);
    skinDust.geometry.setDrawRange(0,compact ? 5900 : Infinity);
    detail.value=T.MathUtils.clamp(Math.min(w,h)/580,.50,1.24);
    camera.aspect=w/h;wave.value.w=camera.aspect;camera.updateProjectionMatrix();
    schedule();
  }

  function pose(t,age){
    const boot=beat==='boot', project=beat==='project', topics=beat==='topics';
    const solo=beat==='questionnaire'||beat==='identity'||project||topics;
    const flight=beat==='channels', letter=beat==='compose';
    const bonded=beat==='union'||beat==='ending';
    const passage=ramp(age,0,transitionMs(beat)*.001);
    const arc=Math.sin(passage*Math.PI);
    const joined=beat==='ending'?1:beat==='union'?ramp(age,.16,1.40):0;
    const touchdown=boot?ramp(age,OPENING.approach,OPENING.land):letter?ramp(age,.32,1.48):0;
    const contact=boot?OPENING.land:1.48;
    const rest=(boot||letter)?ramp(age,contact-.16,contact+.47):0;
    const closeup=boot?ramp(age,OPENING.approach+.40,OPENING.land+.24):0;
    const e=energy.value, aspect=camera.aspect;
    const framing=solo?Math.max(7.52,4.95/aspect):
      flight?Math.max(7.65,8.25/aspect):Math.max(7.40,9.02/aspect);
    const distance=framing*(1-.22*closeup)-.10*e-.23*joined;
    const viewHeight=framing*Math.tan(T.MathUtils.degToRad(camera.fov/2));
    frameSize.width=viewHeight*aspect;
    frameSize.height=Math.min(3.23,viewHeight);
    frameSize.distance=framing;
    handDetail.value=detail.value*(solo?1:boot?.78:.60);
    if(boot){
      // Reframe only after the wide pass. The hands stay planted in world
      // space as the camera follows the final descent onto the left palm.
      const pan=-Math.min(2.14,frameSize.width*.425)*closeup;
      camera.position.set(pan,.03,distance);
      camera.lookAt(pan,0,0);
    }else{
      camera.position.set(aim.x*.34+.14*Math.sin(t*.37),.12+aim.y*.23,distance);
      camera.lookAt(0,-.04,0);
    }

    const reach=beat==='depart'?-.21*passage:beat==='hop'?.16*arc:letter?.20*passage:bonded?.94*joined:.05;
    for(let i=0;i<2;i++){
      const side=i?1:-1, hand=hands[i];
      if(boot){
        const rise=ramp(age,i*.16,1.18+i*.16);
        const catchLight=i?0:touchdown;
        const withdraw=i?Math.max(1.55,frameSize.width*.70)*closeup:0;
        const spread=Math.min(2.56,frameSize.width*.555);
        const size=Math.min(1.29,.96+.10*frameSize.width);
        hand.position.set(side*(spread+.25*(1-rise)+withdraw), -.56-.28*(1-rise)+.10*catchLight+.028*Math.sin(t*1.55+i),.15);
        hand.rotation.set(-.19-.25*catchLight,-side*(.51-1.51*catchLight),
          side*(.65+.17*rise+.51*catchLight)+.028*Math.sin(t*.81+i),'ZYX');
        hand.scale.setScalar(size);
      }else{
        hand.position.set(side*(1.49-reach*.57-e*.04),-.63+.41*joined+side*.025+.025*Math.sin(.9*t+i),.49);
        hand.rotation.set(-.12+.035*Math.sin(t*.65+i)-(!i?.31*touchdown:0),-side*.54+aim.x*.12-(!i?1.41*touchdown:0),
          side*(.68+.23*reach)+.03*Math.sin(t*.56+i)-(!i?.56*touchdown:0),'ZYX');
        hand.scale.setScalar(flight||(solo&&i)?0:.81);
      }
    }
    if(solo){
      const focus=beat==='identity'?passage:project?.7:topics?1.35:0;
      hands[0].position.set(-.25+.04*Math.sin(t*.68),.06+.025*Math.sin(t*.81),.68);
      hands[0].rotation.set(-.16+.04*Math.sin(t*.49),.74+.07*Math.sin(t*.53)-focus*.39+aim.x*.09,
        -.27-.045*Math.sin(t*.65)-.13*focus,'ZYX');
      hands[0].scale.setScalar(1.44+.045*focus);
    }

    let x=.08*Math.sin(t*.61),y=.41+.055*Math.sin(t*1.35),z=.24;
    let scale=.60,bank=-.12,pitch=-.13+.04*Math.sin(t),yaw=-.21+.09*Math.sin(t*.57)+aim.x*.11;
    if(boot){
      const turn=ramp(age,OPENING.turn-.58,OPENING.turn+.61);
      bank=(-.74+1.29*turn+.12*Math.sin(age*3.1))*(1-touchdown)-.26*touchdown;
      yaw=.41*Math.cos(age*1.54)*(1-touchdown)-.51*touchdown;
      pitch=-.25+.15*touchdown;
      scale=.385;
    }else if(beat==='depart'){
      x+=(frameSize.width+1.19)*passage;y+=.21*passage+.48*arc;z-=.82*passage;
      scale-=.22*passage;bank-=.59*arc;
    }else if(beat==='hop'){
      x+=.89*Math.sin(passage*Math.PI*1.45);
      y+=.30*arc;z+=.32*arc;scale-=.12*arc;bank-=.44*arc;
    }else if(letter){
      x+=.43-.36*arc; y+=.36*arc;
      scale-=.315*touchdown;pitch+=.03*touchdown;bank-=.14*touchdown;yaw-=.30*touchdown;
    }else if(flight){
      x+=.09*Math.sin(t*.85);y=-.22+.095*Math.sin(t*1.2);
      scale=.91;bank=-.15+.07*Math.sin(t*.8);
    }else if(bonded){
      y+=.54*joined;scale-=.28*joined;
    }
    const flyer=insect.group;
    if(topics){
      x=.66+.13*Math.sin(t*.72); y=.71+.17*Math.cos(t*1.31); z=1.12;
      scale=.32;bank=-.32+.13*Math.sin(t);
    }
    flyer.scale.setScalar(solo&&!topics?0:scale);
    flyer.rotation.set(pitch,yaw,bank+.041*Math.sin(t*.70));
    flyer.position.set(x,y,z);
    if(boot||letter){
      // The rear feet straddle this spot on the hypothenar side of the palm.
      // Bind the contact point after posing the hand, so breathing never
      // slides the insect across the skin once it lands.
      hands[0].updateMatrixWorld(true);
      palm.set(-.24,.29,.125).applyMatrix4(hands[0].matrixWorld);
      palm.addScaledVector(foot.set(0,.30,-.13).applyQuaternion(flyer.quaternion),scale);
      if(boot)flightPoint(flyer.position,age,frameSize,palm);
      else flyer.position.lerp(palm,touchdown);
    }

    // Analytic wing phase avoids accumulated frame error during video export.
    const fast=boot||letter||beat==='depart'||beat==='hop';
    const wingPhase=(fast?10.81:3.03)*age+.48*Math.sin(age);
    const flap=(.54+(fast?.45:.32)*Math.sin(wingPhase))*(1-rest)+(.75+.09*Math.sin(age*2.21))*rest;
    insect.wings.forEach((wing,i)=>{
      wing.rotation.y=(i?-1:1)*flap;
      wing.children[1].rotation.y=-.105*Math.cos(wingPhase)*(1-rest);
    });
    trail.cloud.visible=boot&&age>OPENING.enter&&age<OPENING.land+.30;
    if(trail.cloud.visible)trail.update(age,frameSize,palm);
    // The horizon appears only after the hands have come together.
    const opening=beat==='ending'?1:beat==='union'?ramp(age,1.26,2.13):0;
    portal.scale.setScalar(1.17*opening);
    portal.position.y=-1.02+.16*joined;
    portal.rotation.z=.12+.024*Math.sin(t*.53);
    const mix=ramp(age,0,.50);
    cast.forEach((actor,i)=>{
      if(previous && mix<1){
        const from=previous[i];
        actor.scale.lerp(from.scale,1-mix);
        actor.position.lerp(from.position,1-mix);
        actor.quaternion.slerp(from.quaternion,1-mix);
      }
      actor.visible=actor.scale.x>.012;
    });
    if(mix===1)previous=null;
    renderer.render(scene,camera);
    if(!ready){
      ready=true;
      host.classList.add('rendered');
      if(!manual)window.dispatchEvent(new CustomEvent('cosmic:ready'));
    }
    return renderer.domElement;
  }
  function schedule(){if(!manual&&active&&inView&&!lost&&!raf)raf=requestAnimationFrame(frame);}
  function frame(now){
    raf=0;
    if(!active||!inView||lost)return;
    const interval=compact?1000/30:1000/60;
    if(last&&now-last<interval-1){schedule();return;}
    const dt=last?(now-last)/1000:0;last=now;
    energy.value*=Math.exp(-dt*2.8);
    aim.lerp(target,1-Math.exp(-dt*4));
    wave.value.z=Math.max(0,wave.value.z-dt*1.18);
    ripple.visible=wave.value.z>0;
    time.value+=dt;
    pose(time.value,time.value-beatAt);
    schedule();
  }
  if(!manual){
    const observer=new ResizeObserver(resize);observer.observe(host);
    const visibility=new IntersectionObserver(([entry])=>{
      inView=entry.isIntersecting;last=0;schedule();
    });
    visibility.observe(host);
  }
  renderer.domElement.addEventListener('webglcontextlost',event=>{
    event.preventDefault();lost=true;host.classList.remove('rendered');
  });
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    lost=false;last=0;host.classList.add('rendered');resize();
  });
  resize();
  return {
    aim(x,y,pressed){
      if(manual||!active)return;
      target.set(x,y);
      const w=wave.value;
      if(pressed||w.z<.78){
        w.x=x; w.y=y; w.z=pressed?1:.76;
      }
      if(pressed)energy.value=Math.min(2,energy.value+.5);
    },
    center(reset=false){
      target.set(0,0);
      if(reset)wave.value.z=0;
    },
    pulse(amount){energy.value=Math.min(2,energy.value+amount);},
    setBeat(next){
      if(beat!==next){
        if(beat)previous=cast.map(actor=>({
          scale:actor.scale.clone(),position:actor.position.clone(),quaternion:actor.quaternion.clone()
        }));
        beat=next;beatAt=time.value;
        if(beat!=='boot')energy.value=Math.min(2,energy.value+.5);
      }
      schedule();
    },
    // One frame keeps the previous scene in place behind an expanding portal.
    snapshot(){
      if(lost || !ready) return null;
      renderer.render(scene,camera);
      const canvas=renderer.domElement.cloneNode();
      canvas.getContext('2d')?.drawImage(renderer.domElement,0,0);
      return canvas;
    },
    seek(seconds,next='boot'){
      if(!manual)throw new Error('Use createScene(host,{manual:true}) for frame capture.');
      if(canvasWidth!==host.clientWidth||canvasHeight!==host.clientHeight)resize();
      beat=next;previous=null;energy.value=0;
      time.value=Math.max(0,seconds);
      return pose(time.value,time.value);
    },
    setActive(value){active=value;if(value)schedule();else{cancelAnimationFrame(raf);raf=0;last=0;}}
  };
}
