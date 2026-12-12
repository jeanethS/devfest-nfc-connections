import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import handUrl from './assets/cosmic-hand.glb?url';
import { armCenter, digits } from './hand-anatomy.js';

const random = n => T.MathUtils.euclideanModulo(Math.sin(n*127.1+.76)*43758.545,1);
const luminous = { transparent:true, depthWrite:false, blending:T.AdditiveBlending };

// Bundle the light around the same joints used to sculpt the skin. Each strand
// has its own azimuth, depth and phase, so the bundles separate in profile.
function lightPaths(time, energy, detail) {
  const vertices=[], phases=[];
  digits.forEach((joints,finger)=>{
    const [x,y,z]=joints[0];
    for(let k=0;k<26;k++){
      const id=finger*26+k;
      const angle=random(5+id)*Math.PI*2, radius=.42+.68*random(205+id);
      const armAngle=(finger-2)*.53+Math.sin(angle)*.48;
      const sign=Math.sign(Math.cos(angle));
      const path=[1,.72,.43,.18,0].map(u=>{
        const [cx,cz]=armCenter(u);
        const a=armAngle+.26*Math.sin(u*6+id*.17);
        return new T.Vector3(cx+Math.sin(a)*(.16+.078*u)*radius,-.53-u*1.06,
          cz+sign*Math.cos(a)*(.12+.06*u)*radius);
      });
      path.push(new T.Vector3(x*.55-.038+.084*Math.sin(angle),-.29,
        .034+.10*sign*radius));
      if(finger!==4)path.push(new T.Vector3(x*.91+.095*Math.sin(angle),-.036,
        z+sign*.114*radius));
      joints.forEach(([px,py,pz,r],j)=>{
        const a=angle+.33*Math.sin(j*.76+id*.18);
        path.push(new T.Vector3(px+r*Math.sin(a)*radius,py-.038*Math.cos(a)*j/6,pz+r*Math.cos(a)*radius*.95));
      });
      const samples=new T.CatmullRomCurve3(path).getPoints(62);
      for(let j=1;j<samples.length;j++){
        for(const i of [j-1,j]){
          vertices.push(...samples[i].toArray());
          phases.push(i/62,random(id+507));
        }
      }
    }
  });
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('phase',new T.Float32BufferAttribute(phases,2));
  return new T.LineSegments(g,new T.ShaderMaterial({
    ...luminous, uniforms:{time,energy,detail},
    vertexShader:`
      attribute vec2 phase; uniform float time, energy, detail; varying vec4 ink;
      void main() {
        float u=phase.x,s=phase.y;
        float d=fract(.48*time-u*1.48+s*.68)-.5;
        float pulse=exp(-d*d*138.)*(.50+energy);
        vec3 color=mix(vec3(1.,.47,.70),vec3(.33,.73,1.),s);
        float weight=.06+.19*pow(s,3.)+.46*pulse;
        ink=vec4(color+vec3(.33*pulse),detail*weight*smoothstep(-1.44,-.76,position.y));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec4 ink; void main(){gl_FragColor=ink;}`
  }));
}

function skinMaterial(time) {
  return new T.ShaderMaterial({
    ...luminous, uniforms:{time},
    vertexShader:`
      varying vec3 p, n, eye; varying vec2 fibers;
      void main(){
        p=position; fibers=uv;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        n=normalMatrix*normal; eye=-mv.xyz;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying vec3 p,n,eye; varying vec2 fibers; uniform float time;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p) {
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec3 N=normalize(n), V=normalize(eye);
        float rim=pow(1.-clamp(dot(N,V),0.,1.),1.55);
        float volume=max(dot(N,normalize(vec3(-.54,.68,.76))),0.);
        float cyan=smoothstep(.10,.79,.46+.37*N.x+.24*sin(5.*p.y+2.1*p.x));
        vec3 edge=mix(vec3(1.,.35,.65),vec3(.30,.76,1.),cyan);
        float flow=fibers.x+.025*sin(p.y*4.+p.z*8.)+.054*p.z;
        float silk=noise(vec2(flow*122.,p.y*3.8-.24*time));
        float ribbon=noise(vec2(flow*29.,p.y*2.1-.18*time));
        float grain=hash(floor((p.xy+p.z*.58)*238.));
        vec3 base=mix(vec3(.11,.071,.32),vec3(.51,.36,.67),volume*.7+ribbon*.3);
        base*=1.-.46*fibers.y;
        base+=mix(vec3(.58,.49,1.),edge,.65)*(.52*pow(silk,3.)+.18*grain);
        base+=edge*(.89*rim+.15*pow(volume,4.));
        base+=vec3(.78,.88,1.)*pow(rim,4.)*.64;
        gl_FragColor=vec4(base,(.46+.31*rim)*smoothstep(-1.44,-.76,p.y));
      }`
  });
}

function particles(surface,time,pixelRatio,detail,wave) {
  const positions=[], seeds=[];
  const vertices=surface.getAttribute('position'), normals=surface.getAttribute('normal');
  for(let i=0;i<10600;i++) {
    const index=Math.floor(random(i+11)*vertices.count);
    const halo=i<3000 ? .01+.133*random(i+112)**2 : .001;
    positions.push(vertices.getX(index)+normals.getX(index)*halo,
      vertices.getY(index)+normals.getY(index)*halo,vertices.getZ(index)+normals.getZ(index)*halo);
    seeds.push(random(i+74),i<520 ? 1 : 0);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('phase',new T.Float32BufferAttribute(seeds,2));
  return new T.Points(geometry,new T.ShaderMaterial({
    ...luminous,uniforms:{time,pixelRatio,detail,wave},
    vertexShader:`
      uniform vec4 wave; uniform float time,pixelRatio,detail; attribute vec2 phase; varying vec4 ink;
      void main(){
        float s=phase.x, mist=phase.y;
        float light=.52+.48*sin(time*1.17+s*58.+position.y*2.);
        float fade=smoothstep(-1.44,-.76,position.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        vec2 delta=gl_Position.xy/gl_Position.w-wave.xy;
        float r=length(delta*vec2(wave.w,1.));
        float pulse=wave.z*(1.-smoothstep(0.,.13,abs(r-.58*(.92-.85*wave.z))));
        gl_Position.xy+=delta*pulse*.22*gl_Position.w;
        light+=pulse*1.4;
        gl_PointSize=pixelRatio*mix(.7+.8*s+2.3*pow(s,18.)*light,(34.+44.*s)*detail,mist);
        vec3 tint=mix(vec3(.98,.42,.83),vec3(.40,.76,1.),s);
        ink=vec4(tint,fade*detail*mix(.10+.69*light,.012+.025*light,mist));
      }`,
    fragmentShader:`
      varying vec4 ink;
      void main(){
        vec2 d=gl_PointCoord-.5;
        gl_FragColor=vec4(ink.rgb,ink.a*exp(-dot(d,d)*18.));
      }`
  }));
}

export async function createHands(time, energy, pixelRatio, detail, wave) {
  const gltf=await new GLTFLoader().loadAsync(handUrl);
  const surface=gltf.scene.children[0].geometry;
  surface.computeVertexNormals();
  const model=new T.Group();
  const skinDust=particles(surface,time,pixelRatio,detail,wave);
  model.add(new T.Mesh(surface,skinMaterial(time)),skinDust,lightPaths(time,energy,detail));
  const left=new T.Group(), right=new T.Group();
  left.add(model);
  const reflection=model.clone();
  reflection.scale.x=-1;
  right.add(reflection);
  return {hands:[left,right],skinDust};
}
