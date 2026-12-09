import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import handUrl from './assets/cosmic-hand.glb?url';

const random = n => T.MathUtils.euclideanModulo(Math.sin(n*127.1+.76)*43758.545,1);

function particleGeometry(surface) {
  const positions=[], seeds=[];
  const vertices=surface.getAttribute('position'), normals=surface.getAttribute('normal');
  for(let i=0;i<2050;i++) {
    const index=Math.floor(random(i+11)*vertices.count);
    const halo=i<240 ? .015+.079*random(i+112) : .002;
    positions.push(vertices.getX(index)+normals.getX(index)*halo,
      vertices.getY(index)+normals.getY(index)*halo,vertices.getZ(index)+normals.getZ(index)*halo);
    seeds.push(random(i+74));
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('phase',new T.Float32BufferAttribute(seeds,1));
  return geometry;
}

function skinMaterial(time) {
  return new T.ShaderMaterial({
    uniforms:{time},transparent:true,depthWrite:true,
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
      // Fade subpixel filaments so they remain steady on small displays.
      float filament(float phase){
        float w=max(fwidth(phase),.035);
        float d=abs(fract(phase+.5)-.5);
        return (1.-smoothstep(.015,.05+w*.60,d))*(1.-smoothstep(.40,1.25,w));
      }
      void main(){
        vec3 N=normalize(n), V=normalize(eye);
        float facing=clamp(dot(N,V),0.,1.), rim=pow(1.-facing,1.7);
        float cloud=noise(p.xy*3.8+p.z*2.);
        float volume=max(dot(N,normalize(vec3(-.54,.68,.76))),0.);
        float cyan=clamp(.43-.56*N.x+.12*sin(4.2*p.y+2.1*p.x),0.,1.);
        vec3 edge=mix(vec3(.99,.24,.69),vec3(.25,.83,1.),cyan);
        float warp=noise(vec2(fibers.x*16.,p.y*4.));
        float flow=fibers.x+.018*sin(p.y*5.1+3.*p.z)+.012*warp;
        float fine=filament(flow*102.+.39*sin(p.y*15.+flow*23.)+1.9*p.z);
        float ribbon=filament(flow*39.+.81*warp+1.4*p.z);
        float bundle=noise(vec2(flow*91.,p.y*2.3+.08*time));
        float grain=noise(p.xy*145.+p.z*33.);
        vec3 base=mix(vec3(.060,.039,.19),vec3(.31,.23,.60),volume*.64+cloud*.30);
        base*=1.-.41*fibers.y;
        vec3 emission=mix(vec3(.50,.43,.96),edge,.65);
        base+=emission*((fine*.47+ribbon*.54)*(.30+.70*bundle)+.062*grain);
        base+=edge*(.82*rim+.11*pow(volume,4.));
        base+=vec3(.68,.72,1.)*pow(rim,3.)*.42;
        float fade=smoothstep(-1.56,-.89,p.y);
        gl_FragColor=vec4(base,(.68+.23*rim+.05*ribbon)*fade);
        if(gl_FragColor.a<.025) discard;
      }`
  });
}

function dustMaterial(time) {
  return new T.ShaderMaterial({
    uniforms:{time},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float time; attribute float phase; varying float light,shade,fade;
      void main(){
        light=.49+.51*sin(time*1.17+phase*58.+position.y*2.);
        shade=phase;fade=smoothstep(-1.58,-.88,position.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=.8+1.1*phase+1.6*pow(phase,11.)*light;
      }`,
    fragmentShader:`
      varying float light,shade,fade;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        float alpha=(1.-smoothstep(.04,1.,r))*(.10+.67*light)*fade;
        gl_FragColor=vec4(mix(vec3(.85,.59,1.),vec3(.63,.96,1.),shade),alpha);
      }`
  });
}

export async function createHands(time) {
  const gltf=await new GLTFLoader().loadAsync(handUrl);
  const surface=gltf.scene.children[0].geometry;
  surface.computeVertexNormals();
  const skin=skinMaterial(time), dust=dustMaterial(time), motes=particleGeometry(surface);
  return [-1,1].map(side=>{
    const rig=new T.Group();
    const model=new T.Group();
    model.scale.x=-side;
    model.add(new T.Mesh(surface,skin),new T.Points(motes,dust));
    rig.add(model);
    return rig;
  });
}
