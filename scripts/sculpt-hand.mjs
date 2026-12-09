// Rebuild the static hand with node scripts/sculpt-hand.mjs. Coordinates are in
// palm lengths, with the palm facing +Z and the thumb on the radial (+X) side.
import { writeFileSync } from 'node:fs';
import { surfaceNet } from 'three/examples/jsm/libs/surfaceNet.js';

const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
function blend(a, b, width) {
  const h = Math.max(width - Math.abs(a - b), 0) / width;
  return Math.min(a, b) - h * h * width * .25;
}
function ellipsoid(x, y, z, a, b, c) {
  const u = x / a, v = y / b, w = z / c;
  const length = Math.sqrt(u*u + v*v + w*w);
  return (length - 1) * length / Math.max(.000001, Math.hypot(u / a, v / b, w / c));
}

// Each row marks the center and width of a real phalanx or joint. The
// fingers flex toward the viewer by different amounts and fan at their bases.
const digits = [
  [[-.265,.195,.022,.085],[-.315,.335,.043,.078],[-.381,.499,.095,.067],[-.407,.575,.137,.065],[-.443,.639,.191,.058],[-.457,.681,.224,.059],[-.463,.726,.268,.051]],
  [[-.116,.268,-.018,.099],[-.146,.466,.010,.087],[-.185,.677,.053,.074],[-.199,.751,.091,.078],[-.206,.850,.150,.064],[-.213,.920,.193,.065],[-.207,.994,.258,.057]],
  [[.047,.285,-.041,.102],[.055,.491,-.019,.091],[.068,.708,.011,.079],[.081,.795,.041,.081],[.109,.934,.092,.068],[.125,1.009,.127,.069],[.155,1.109,.179,.060]],
  [[.209,.255,-.008,.100],[.251,.441,.011,.089],[.324,.623,.051,.075],[.351,.697,.080,.078],[.409,.808,.129,.067],[.438,.877,.158,.066],[.484,.948,.197,.058]],
  [[.142,-.342,.051,.152],[.236,-.214,.091,.142],[.342,-.114,.100,.112],[.435,-.008,.102,.094],[.536,.057,.115,.078],[.593,.091,.138,.080],[.690,.134,.174,.064]]
];
const bones = digits.map(joints => joints.slice(1).map(([x,y,z,r], i) => {
  const [ax,ay,az,ar] = joints[i];
  const dx=x-ax, dy=y-ay, dz=(z-az)*1.13;
  return { ax, ay, az, ar, dx, dy, dz, dr:r-ar, inverse:1/(dx*dx+dy*dy+dz*dz) };
}));

function segment(x, y, z, bone) {
  const {ax,ay,az,ar,dx,dy,dz,dr,inverse} = bone;
  const px=x-ax, py=y-ay, pz=(z-az)*1.13;
  const t=clamp((px*dx+py*dy+pz*dz)*inverse);
  return Math.hypot(px-dx*t,py-dy*t,pz-dz*t)-ar-t*dr;
}
function field(x,y,z) {
  // The ulna is slightly lower than the radius. The wrist narrows before
  // the heel of the palm and the forearm broadens toward the elbow.
  const forearm = clamp((-.59-y)/.93);
  const cx = -.037 - .17 * forearm;
  const cz = -.037 - .080 * forearm;
  let palm = ellipsoid(x+.012, y+.045, z+.035, .314, .474, .112);
  const width=.158+.083*forearm, depth=.103+.068*forearm;
  const wrist=Math.max((Math.hypot((x-cx)/width,(z-cz)/depth)-1)*depth, y+.48, -1.59-y);
  palm=blend(palm,wrist,.135);
  // Oblique thenar pad, hypothenar pad, and the arched transverse metacarpals.
  palm=blend(palm,ellipsoid(x-.108-.29*(y+.19),y+.19,z-.032,.139,.267,.092),.050);
  palm=blend(palm,ellipsoid(x+.156+.10*(y+.12),y+.12,z-.010,.124,.285,.088),.045);
  palm=blend(palm,ellipsoid(x+.004,y-.202,z+.016,.320,.176,.101),.066);
  for (let f=0;f<bones.length;f++) {
    const chain=bones[f], joints=digits[f];
    if(y<joints[0][1]-.23 || y>joints.at(-1)[1]+.13) continue;
    let digit=2;
    for(const bone of chain) digit=blend(digit,segment(x,y,z,bone),.014);
    palm=blend(palm,digit,f===4?.075:.044);
  }
  return palm;
}
const bounds=[[-.58,-1.63,-.34],[.80,1.23,.39]];
const dims=[86,176,47];
const volume=new Float32Array(dims[0]*dims[1]*dims[2]);
let offset=0;
for(let k=0;k<dims[2];k++) for(let j=0;j<dims[1];j++) for(let i=0;i<dims[0];i++){
  const p=[i,j,k].map((v,a)=>bounds[0][a]+v*(bounds[1][a]-bounds[0][a])/dims[a]);
  volume[offset++]=field(...p);
}
const mesh=surfaceNet(dims,(i,j,k)=>volume[i+dims[0]*(j+dims[1]*k)]);
const positions=mesh.positions.map(p=>p.map((v,a)=>bounds[0][a]+v*(bounds[1][a]-bounds[0][a])/dims[a]));

// The first coordinate follows a continuous flow over the wrist, palm and
// phalanges. The second stores the palmar folds and the digital flexion creases.
const bell = x => Math.exp(-(x**4));
function paint(x,y,z) {
  const forearm=clamp((-.59-y)/.93);
  let flow=(x+.17*forearm)/(.88+.34*forearm);
  flow+=.021*Math.sin(6.4*y+x*5.5)+.013*Math.sin(12*y-x*9.2);
  flow+=.056*Math.exp(-((x-.12)**2/.025+(y+.14)**2/.050));
  let crease=0;
  function fold(distance,extent,width){
    crease=Math.max(crease,Math.exp(-(distance*distance)/(width*width))*extent);
  }
  fold(y-(.126-.11*x-.53*x*x),bell((x+.08)/.20),.012);
  fold(y-(-.005+.29*x+.58*x*x),bell((x+.024)/.225),.010);
  fold(x-(.058+.24*y+1.12*(y+.16)**2),bell((y+.16)/.237),.010);
  fold(y+.464+.028*Math.cos(10*x),bell((x+.031)/.155),.013);
  let weightSum=0, warped=0;
  for(let f=0;f<digits.length;f++){
    const joints=digits[f];
    if(y<joints[0][1] || y>joints.at(-1)[1]+.10) continue;
    let j=1;
    while(j<joints.length-1 && y>joints[j][1]) j++;
    const a=joints[j-1], b=joints[j];
    const t=clamp((y-a[1])/(b[1]-a[1]));
    const cx=a[0]+t*(b[0]-a[0]), cz=a[2]+t*(b[2]-a[2]), r=a[3]+t*(b[3]-a[3]);
    const dx=(x-cx)/r, dz=(z-cz)/r;
    const influence=Math.exp(-1.55*(dx*dx+.48*dz*dz))*clamp((y-joints[0][1])/.16);
    warped+=influence*(joints[0][0]+(x-cx)*(.085/r)+.012*dz);
    weightSum+=influence;
    for(const index of [3,5]){
      const joint=joints[index], localX=x-joint[0];
      const across=Math.exp(-((localX/(joint[3]*.91))**4));
      fold(y-joint[1]-.22*localX-.012*(localX/joint[3])**2,across,.008);
    }
  }
  const digitMix=clamp(weightSum*3);
  flow=flow*(1-digitMix)+digitMix*warped/Math.max(weightSum,1e-8);
  return [flow,crease*clamp((z+.022)/.091)];
}
const uv=new Float32Array(positions.flatMap(p=>paint(...p)));
const vertices=new Float32Array(positions.flat());
const indices=new Uint16Array(mesh.cells.flat());
const data=[Buffer.from(vertices.buffer),Buffer.from(uv.buffer),Buffer.from(indices.buffer)];
const buffers=data.map(b=>Buffer.concat([b,Buffer.alloc((4-b.length%4)%4)]));
const bin=Buffer.concat(buffers);
const gltf={
  asset:{version:'2.0',generator:'DevFest procedural hand sculpt'},scene:0,scenes:[{nodes:[0]}],
  nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0,TEXCOORD_0:1},indices:2}]}],
  buffers:[{byteLength:bin.length}],
  bufferViews:data.map((b,i)=>({buffer:0,byteOffset:buffers.slice(0,i).reduce((n,v)=>n+v.length,0),byteLength:b.length,target:i===2?34963:34962})),
  accessors:[
    {bufferView:0,componentType:5126,count:positions.length,type:'VEC3',min:[0,1,2].map(a=>Math.min(...positions.map(p=>p[a]))),max:[0,1,2].map(a=>Math.max(...positions.map(p=>p[a])))},
    {bufferView:1,componentType:5126,count:positions.length,type:'VEC2'},
    {bufferView:2,componentType:5123,count:indices.length,type:'SCALAR'}
  ]
};
const json=Buffer.from(JSON.stringify(gltf));
const jsonChunk=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
const uint=(...values)=>Buffer.from(new Uint32Array(values).buffer);
const output=Buffer.concat([uint(0x46546c67,2,28+jsonChunk.length+bin.length),uint(jsonChunk.length,0x4e4f534a),jsonChunk,uint(bin.length,0x004e4942),bin]);
writeFileSync(new URL('../src/assets/cosmic-hand.glb',import.meta.url),output);
console.log(positions.length+' vertices; '+indices.length/3+' triangles; '+output.length+' bytes');
