import * as T from 'three';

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
  return group;
}

function butterfly(clock) {
  const foil = new T.ShaderMaterial({
    uniforms: { time:clock }, side:T.DoubleSide,transparent:true,depthWrite:false,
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
      vec3 hue=mix(vec3(.39,.027,.22),vec3(.98,.23,.69),band);
      hue=mix(hue,vec3(.40,.50,1.),smoothstep(.55,.84,grain+fringe*.35));
      float caustic=pow(max(0.,sin(r*12.+t*22.+grain*6.+tilt*6.+.3*sin(time*.45))),12.);
      float diffraction=pow(max(0.,cos(t*12.+tilt*8.+r*6.)),12.);
      hue=mix(hue,vec3(.46,.76,1.),diffraction*.38);
      float glints=smoothstep(.91,.995,scales)*(.35+band*.65);
      vec3 color=hue*(.44+grain*.7+lamella*.09)+caustic*vec3(.56,.36,.52)+glints*vec3(.72,.61,.77);
      color+=vec3(.5,.23,.47)*exp(-65.*(1.-r));
      gl_FragColor=vec4(color,.59+.25*band+.12*glints);
    }`
  });
  const rim=new T.MeshBasicMaterial({color:0xffaee9});
  const vein=new T.MeshBasicMaterial({color:0xd878bb});
  const shell=new T.MeshStandardMaterial({color:0x562448,metalness:.55,roughness:.29,emissive:0x240817});
  const group=new T.Group(), wings=[];
  const front=wingSurface(false,foil,rim,vein), hind=wingSurface(true,foil,rim,vein);
  for(const side of [-1,1]){
    const pivot=new T.Group();
    pivot.scale.x=side;
    pivot.add(front.clone(),hind.clone());
    group.add(pivot); wings.push(pivot);
  }
  for(let i=0;i<8;i++){
    const w=.082*Math.sin((i+1)/10*Math.PI)+.022;
    ellipsoid(group,point(0,-.55+i*.068,.035),point(w,.083,w),shell);
  }
  ellipsoid(group,point(0,.11,.05),point(.12,.24,.125),shell);
  ellipsoid(group,point(0,.34,.075),point(.113,.112,.108),shell);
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
  const core=new T.Mesh(new T.SphereGeometry(.54,64,40),new T.MeshBasicMaterial({color:0x030106}));
  group.add(core);
  const disk=new T.Mesh(new T.RingGeometry(.53,2.08,160,12),new T.ShaderMaterial({
    uniforms:{time:clock,energy},side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`varying vec2 disk; void main(){disk=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float time,energy; varying vec2 disk; ${noise}
    void main(){float r=length(disk), a=atan(disk.y,disk.x);
      vec2 dir=disk/r; float swirl=time*(.24+r*-.06)+r*3.;
      vec2 flow=mat2(cos(swirl),-sin(swirl),sin(swirl),cos(swirl))*dir;
      float dust=noise2(flow*9.+vec2(r*6.,r*20.));
      float streak=.5+.5*cos(r*146.+dust*9.+sin(a*4.-time)*1.5);
      float fine=pow(streak,3.);float heat=exp(-2.5*abs(r-.68));
      float edge=smoothstep(.53,.63,r)*(1.-smoothstep(1.43,2.08,r));
      float strength=edge*(.14+.84*heat)*(.48+fine*.90+dust*.6)*(1.+energy*.28);
      vec3 col=mix(vec3(.62,.17,.67),vec3(1.,.77,.81),heat*.77+fine*.21);
      gl_FragColor=vec4(col,min(.99,strength));
    }`
  }));
  disk.rotation.x=1.23; disk.rotation.z=.19; group.add(disk);
  const halo=new T.Mesh(new T.PlaneGeometry(2.4,2.4),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{time:clock},
    vertexShader:`varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float time;varying vec2 p;void main(){float r=length(p);
      float d=abs(r-.555);float ridge=exp(-d*146.)+.31*exp(-d*40.)+.12*exp(-d*12.);
      float a=atan(p.y,p.x);float arc=.70+.30*sin(a-.25);
      float echo=exp(-abs(r-.589)*230.)*.32*(.6+.4*sin(a*6.+time*.3));
      gl_FragColor=vec4(mix(vec3(.98,.36,.68),vec3(1.,.85,.82),exp(-d*85.)),(ridge+echo)*arc);}`
  }));
  halo.position.z=.018; group.add(halo);
  group.rotation.z=.12;
  group.position.set(0,-1.18,0);
  return group;
}

// Elliptical cross-sections give the palm, wrist and articulated digits a shared surface language.
function taperedSurface(stations, widthAxis) {
  const centerline=new T.CatmullRomCurve3(stations.map(([x,y,z])=>point(x,y,z)));
  const pos=[],uv=[],idx=[];
  // Denser sections keep the fingers round even when the hand fills a phone screen.
  // About seven times as many surface vertices as the first hand mesh.
  const rings=(stations.length-1)*14, sides=40;
  function radius(k,f,axis){
    const p0=stations[Math.max(0,k-1)][axis],p1=stations[k][axis];
    const p2=stations[k+1][axis],p3=stations[Math.min(stations.length-1,k+2)][axis];
    const f2=f*f,f3=f2*f;
    return Math.max(.005,.5*(2*p1+(-p0+p2)*f+(2*p0-5*p1+4*p2-p3)*f2+(-p0+3*p1-3*p2+p3)*f3));
  }
  function sample(u,a){
    const center=centerline.getPoint(u);
    const tangent=centerline.getTangent(u);
    const normal=widthAxis.clone().addScaledVector(tangent,-widthAxis.dot(tangent)).normalize();
    const depth=tangent.clone().cross(normal).normalize();
    const k=Math.min(stations.length-2,Math.floor(u*(stations.length-1))), f=u*(stations.length-1)-k;
    const w=radius(k,f,3),h=radius(k,f,4);
    return center.addScaledVector(normal,w*Math.cos(a)).addScaledVector(depth,h*Math.sin(a));
  }
  for(let j=0;j<=rings;j++){
    const u=j/rings;
    for(let i=0;i<=sides;i++){
      const a=i/sides*tau;
      const v=sample(u,a);
      pos.push(v.x,v.y,v.z);uv.push(u,i/sides);
      if(i&&j){const n=j*(sides+1)+i;idx.push(n-sides-2,n-1,n,n-sides-2,n,n-sides-1);}
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);geo.computeVertexNormals();geo.userData.sample=sample;return geo;
}

function hand(side,clock){
  const rig=new T.Group(), tint=new T.Color(side<0?0xba90ff:0xf38acb);
  const skin=new T.ShaderMaterial({
    uniforms:{tint:{value:tint},time:clock},side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`varying vec3 localPoint,n,v;void main(){localPoint=position;vec4 mv=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-mv.xyz;gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`varying vec3 localPoint,n,v;uniform vec3 tint;uniform float time;${noise}
    void main(){
      vec3 normal=normalize(n), eye=normalize(v);
      float facing=abs(dot(normal,eye));
      float rim=pow(1.-facing,1.7);
      float fine=noise2(localPoint.xy*185.+localPoint.z*39.);
      float cloud=noise2(localPoint.xy*9.+vec2(time*.07,-time*.035));
      float threads=pow(.5+.5*sin(localPoint.y*175.+localPoint.x*29.+cloud*6.),13.);
      float pearl=smoothstep(.986,1.,hash(floor(localPoint.xy*245.)))*(.25+.5*fine);
      vec3 lilac=mix(tint,vec3(.68,.77,1.),.29+.29*cloud);
      vec3 aurora=mix(vec3(.67,.30,.83),vec3(.39,.73,.98),smoothstep(.23,.75,cloud));
      vec3 color=lilac*(.26+.25*fine)+aurora*(.16+.15*cloud)+vec3(.66,.84,1.)*threads*.27;
      color+=vec3(.93,.69,1.)*rim*(.48+.31*cloud);
      color+=vec3(.75,.92,1.)*pearl*.43;
      float alpha=.24+.16*cloud+.39*rim+.07*threads;
      gl_FragColor=vec4(color,min(alpha,.83));}`
  });
  const palm=[
    [-.79,-.13,-.03,.19,.12],[-.46,-.07,0,.165,.105],[-.24,-.035,0,.22,.13],
    [.02,0,0,.28,.14],[.20,.017,0,.263,.12],[.33,.027,0,.205,.085],[.36,.03,0,.035,.035]
  ];
  const digits=[
    [[.20,.20,.01,.083,.074],[.45,.26,.035,.078,.069],[.69,.33,.07,.065,.056],[.92,.39,.09,.046,.046],[1.00,.40,.09,.008,.009]],
    [[.27,.084,.012,.082,.080],[.51,.11,.05,.075,.072],[.65,.045,.12,.067,.059],[.72,-.03,.14,.044,.043],[.735,-.07,.13,.012,.012]],
    [[.28,-.046,.008,.075,.069],[.47,-.053,.07,.069,.064],[.57,-.13,.16,.057,.052],[.57,-.23,.17,.037,.039],[.55,-.25,.15,.012,.012]],
    [[.23,-.155,0,.065,.062],[.38,-.17,.06,.055,.053],[.44,-.25,.12,.045,.041],[.41,-.32,.13,.031,.034],[.385,-.33,.115,.009,.009]],
    [[-.13,.13,.06,.11,.105],[.05,.28,.11,.093,.091],[.21,.38,.16,.077,.07],[.34,.405,.22,.061,.056],[.40,.38,.24,.015,.017]]
  ];
  const strands=[],strandColors=[],motes=[];
  for(const [sectionIndex,section] of [palm,...digits].entries()){
    const geometry=taperedSurface(section,point(0,1,0));
    rig.add(new T.Mesh(geometry,skin));
    const sample=geometry.userData.sample, count=sectionIndex?16:34;
    for(let i=0;i<count;i++){
      const angle=.11*Math.PI+.78*Math.PI*(i+.5)/count;
      const phase=seed(i+sectionIndex*79)*tau;
      const glow=new T.Color().setRGB(.65+.24*seed(i+14),.45+.40*seed(i+41),.91);
      for(let j=0;j<29;j++){
        for(const step of [j,j+1]){
          const u=.018+step/29*.95;
          const a=angle+.055*Math.sin(u*8.+phase);
          const v=sample(u,a);v.z+=.0025;
          strands.push(v.x,v.y,v.z);
          const light=.58+.40*Math.sin(u*Math.PI)+.17*Math.sin(u*18.+phase+clock.value);
          strandColors.push(glow.r*light,glow.g*light,glow.b*light);
        }
      }
    }
    const total=sectionIndex?210:540;
    for(let i=0;i<total;i++){
      const u=.03+.94*seed(i*3+sectionIndex*991);
      const a=tau*seed(i*7+sectionIndex*223);
      const v=sample(u,a);v.z+=.003;
      motes.push(v.x,v.y,v.z);
    }
  }
  const fiberGeo=new T.BufferGeometry();
  fiberGeo.setAttribute('position',new T.Float32BufferAttribute(strands,3));
  fiberGeo.setAttribute('color',new T.Float32BufferAttribute(strandColors,3));
  rig.add(new T.LineSegments(fiberGeo,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.62,depthWrite:false,blending:T.AdditiveBlending})));
  const moteGeo=new T.BufferGeometry();moteGeo.setAttribute('position',new T.Float32BufferAttribute(motes,3));
  rig.add(new T.Points(moteGeo,new T.ShaderMaterial({
    uniforms:{time:clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`uniform float time;varying float sparkle;void main(){sparkle=.5+.5*sin(time*1.6+position.x*47.+position.y*83.);vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=1.1+2.0*sparkle;}`,
    fragmentShader:`varying float sparkle;void main(){float d=length(gl_PointCoord-.5)*2.;float a=(1.-smoothstep(.18,1.,d))*(.18+.57*sparkle);gl_FragColor=vec4(.78,.81,1.,a);}`
  })));
  const spark=new T.MeshBasicMaterial({color:side<0?0xb4faff:0xffc4ec,transparent:true,opacity:.62,depthWrite:false});
  ellipsoid(rig,point(.965,.399,.095),point(.044,.029,.035),spark);
  rig.scale.x=-side;
  rig.rotation.z=side<0?.12:-.23;
  rig.rotation.x=side<0?-.40:.26;
  return rig;
}

function dustField(clock,energy){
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
    uniforms:{time:clock,energy},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`attribute vec2 aSeed;uniform float time,energy;varying vec2 s;void main(){s=aSeed;
      vec3 p=position;float spin=time*(.018+.03*s.x)+energy*.09;
      p.xz=mat2(cos(spin),-sin(spin),sin(spin),cos(spin))*p.xz;
      p.y+=.035*sin(time*.48+12.*s.y);p.xy*=1.+energy*.045;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);gl_PointSize=(1.3+3.6*pow(s.x,4.))*(1.+energy*.5);}`,
    fragmentShader:`varying vec2 s;uniform float time;void main(){float d=length(gl_PointCoord-.5)*2.;
      float alpha=(1.-smoothstep(.1,1.,d))*(.22+.49*s.x)*(.8+.2*sin(time+s.y*55.));
      gl_FragColor=vec4(mix(vec3(.63,.52,1.),vec3(1.,.54,.82),s.y),alpha);}`
  });
  return new T.Points(geo,mat);
}

function signalGlyphs(){
  const strokes=[];
  // Paired brackets and binary marks sit along short perspective streams.
  for(let i=0;i<46;i++){
    const side=i%2?1:-1, u=seed(i+14);
    const x=side*(.79+1.45*u), y=-1.22+(seed(i+88)-.5)*(.25+.69*u);
    const z=-.3-u, h=.025+u*.034, w=h*.47;
    const path=i%3===0?[[w,h],[0,h],[0,0],[w,0],[w,h]]:i%3===1?[[0,h],[w/2,h*1.17],[w/2,0]]:[[w,h],[0,h/2],[w,0]];
    for(let j=1;j<path.length;j++){
      for(const [dx,dy] of [path[j-1],path[j]])strokes.push(x+dx,y+dy,z);
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(strokes,3));
  return new T.LineSegments(g,new T.LineBasicMaterial({color:0xb695ef,transparent:true,opacity:.34}));
}

export function createScene(host){
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
  renderer.setClearColor(0x000000,0);
  renderer.outputColorSpace=T.SRGBColorSpace;
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(31,1,.1,40);
  const time={value:0}, energy={value:0};
  const insect=butterfly(time), portal=blackHole(time,energy);
  insect.group.scale.setScalar(.91);
  const hands=[hand(-1,time),hand(1,time)];
  const dust=dustField(time,energy);
  scene.add(insect.group,portal,...hands,dust,signalGlyphs(),new T.HemisphereLight(0xffddff,0x5c3467,1.55));
  const key=new T.DirectionalLight(0xffdcff,3);key.position.set(-2,4,5);scene.add(key);
  host.append(renderer.domElement);
  const target=new T.Vector2(),aim=new T.Vector2();
  let active=false,inView=true,lost=false,raf=0,last=0,compact=false,beat='profile',beatAt=0;
  const ease = value => { const x=T.MathUtils.clamp(value,0,1); return x*x*(3-2*x); };
  function resize(){
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    compact=matchMedia('(max-width:740px)').matches;
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,compact?1.5:1.8));
    renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    schedule();
  }
  function schedule(){if(active && inView && !lost && !raf)raf=requestAnimationFrame(frame);}
  function frame(now){
    raf=0;
    if(!active||!inView||lost)return;
    const interval=compact?1000/30:1000/55;
    if(last&&now-last<interval-1){schedule();return;}
    const dt=last?Math.min((now-last)/1000,.05):.02;last=now;
    const t=time.value+=dt;
    const passage=ease((t-beatAt)/1.5);
    const theatrical=host.parentElement?.id==='boot'||host.parentElement?.id==='transition';
    energy.value*=Math.exp(-dt*2.8);
    const e=energy.value;
    aim.lerp(target,1-Math.exp(-dt*4));
    const distance=Math.max(theatrical?6.1:7.5,(theatrical?6.9:8.05)/camera.aspect);
    camera.position.set(aim.x*.36+Math.sin(t*.22)*(beat==='boot'?.16:0),.14+aim.y*.23,distance-e*.10);
    camera.lookAt(0,-.04,0);
    const fast=['depart','hop','compose'].includes(beat);
    const flap=.53+.33*Math.sin(t*(fast?5.6:2.7)+.39*Math.sin(t*.8))+.13*e;
    insect.wings[0].rotation.y=flap;
    insect.wings[1].rotation.y=-flap;
    let butterflyX=.05*Math.sin(t*.61),butterflyY=.44+.09*Math.sin(t*1.35)+e*.065,butterflyZ=.30;
    let handReach=0,portalScale=1,butterflyScale=.91;
    const singleHand=beat==='questionnaire'||beat==='identity';
    insect.group.visible=!singleHand;
    portal.visible=!singleHand && beat!=='channels';
    hands[1].visible=!singleHand && beat!=='channels';
    hands[0].visible=beat!=='channels';
    if(beat==='boot'){
      butterflyX+=.22*Math.sin(t*.55);butterflyY+=.18*Math.sin(t*.8);
      handReach=.12+.12*Math.sin(t*.75);
    } else if(beat==='depart'){
      butterflyX+=1.35*passage;butterflyY+=.8*passage;butterflyZ+=.5*passage;
      handReach=-.20*passage;portalScale+=.24*passage;
    } else if(beat==='hop'){
      butterflyX+=1.1*Math.sin(passage*Math.PI*1.3);
      butterflyY+=.4*Math.sin(passage*Math.PI);handReach=.18*Math.sin(passage*Math.PI);
    } else if(beat==='compose'){
      butterflyX-=1.0*passage;butterflyY-=.22*passage;
      handReach=.38*passage;portalScale+=.13*passage;
    } else if(beat==='channels'){
      butterflyX-=.25+.16*Math.sin(t*.85);
      butterflyY-=.35+.10*Math.cos(t*1.2);
      butterflyScale=1.25;
    } else if(beat==='union'||beat==='ending'){
      const join=beat==='ending'?1:passage;
      butterflyY-=.7*join;butterflyZ-=.28*join;
      handReach=1.03*join;portalScale+=.56*join;
      butterflyScale*=1-.3*join;
    }
    insect.group.scale.setScalar(butterflyScale);
    insect.group.position.set(butterflyX,butterflyY,butterflyZ);
    insect.group.rotation.set(-.16+.05*Math.sin(t),-.38+.12*Math.sin(t*.57)+aim.x*.11,-.23+.046*Math.sin(t*.70));
    for(let i=0;i<2;i++){
      const side=i?1:-1;
      hands[i].position.set(side*(1.78-handReach-e*.14),-.70+(i?.09:-.06)+.034*Math.sin(.9*t+i),.53);
      hands[i].rotation.y=side*.12+aim.x*.05;
    }
    if(singleHand){
      hands[0].position.set(-.75+.24*Math.sin(t*.75)+(beat==='identity'?.55*passage:0),-.28+.11*Math.sin(t*.9),.85);
      hands[0].rotation.y=-.18+.18*Math.sin(t*.55)+(beat==='identity'?.5*passage:0);
      hands[0].rotation.z=.12+.09*Math.sin(t*.72);
      hands[0].scale.setScalar(beat==='identity'?1.55:1.4);
    } else hands[0].scale.setScalar(1);
    portal.scale.setScalar(portalScale);
    portal.rotation.z=.12+.016*Math.sin(t*.53);
    renderer.render(scene,camera);
    host.classList.add('rendered');
    schedule();
  }
  const observer=new ResizeObserver(resize);observer.observe(host);
  const visibility=new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;last=0;schedule();});
  visibility.observe(host);
  renderer.domElement.addEventListener('webglcontextlost',event=>{
    event.preventDefault();lost=true;host.classList.remove('rendered');
  });
  renderer.domElement.addEventListener('webglcontextrestored',()=>{lost=false;last=0;resize();});
  resize();
  return {
    aim(x,y){target.set(x,y);},
    pulse(amount){energy.value=Math.min(2,energy.value+amount);},
    setBeat(next){if(beat!==next){beat=next;beatAt=time.value;energy.value=Math.min(2,energy.value+.5);}schedule();},
    setActive(value){active=value;if(value)schedule();else{cancelAnimationFrame(raf);raf=0;last=0;}}
  };
}
