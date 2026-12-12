// A decorative star atlas for the empty graph. No invented contacts or lines.
export function drawOrbit(canvas) {
  const c = canvas.getContext('2d');
  if (!c) return;
  canvas.width = canvas.height = 1200;
  c.translate(600,600);
  c.globalCompositeOperation = 'lighter';
  let seed = 46;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const tau = Math.PI * 2;
  const normal = () => Math.sqrt(-2*Math.log(rand())) * Math.cos(tau*rand());
  function glow(x,y,r,color) {
    const g = c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);
    g.addColorStop(1,'transparent');
    c.fillStyle = g;
    c.fillRect(x-r,y-r,2*r,2*r);
  }
  function star(x,y,r) {
    glow(x,y,r*2.8,'#ae66ee60');
    glow(x,y,r*.74,'#c4faffcc');
    c.fillStyle = '#fff';
    c.beginPath();
    c.moveTo(x,y-r*1.45);
    for (const [a,b] of [[1,0],[0,1.45],[-1,0],[0,-1.45]]) c.quadraticCurveTo(x,y,x+a*r,y+b*r);
    c.fill();
  }
  glow(0,0,580,'#36145495');
  glow(-125,90,285,'#4863cc55');
  glow(160,-72,240,'#aa399653');
  for(let i=0;i<3200;i++){
    const a=rand()*tau, r=Math.sqrt(rand())*584;
    const s=rand()**6*2.3+.5;
    c.fillStyle = i%2 ? '#b8ffff88' : '#f2d4ff77';
    c.fillRect(Math.cos(a)*r,Math.sin(a)*r,s,s);
  }
  c.save();
  c.rotate(-.48);
  for(let i=0;i<41000;i++){
    const arm=i%3, t=rand();
    const a=arm*tau/3 + t*5.6 + normal()*(.12+t*.13);
    const radius=55 + t*414 + normal()*(6+t*24);
    const x=radius*Math.cos(a), y=radius*Math.sin(a)*.64 + normal()*(6+t*17);
    const s=.65 + rand()**4*2.1;
    c.fillStyle=['#64caff','#f092f8','#a989ff'][arm];
    c.globalAlpha=(.14+rand()*.7)*(1-t**3);
    c.fillRect(x,y,s,s);
  }
  c.restore();
  c.globalAlpha=1;
  for(const [rx,ry,tilt,phase] of [[529,177,-.5,2.92],[412,280,.62,5.25],[472,400,-.75,.65],[362,350,0,1.65]]){
    c.save();
    c.rotate(tilt);
    c.beginPath();
    c.ellipse(0,0,rx,ry,0,0,tau);
    c.strokeStyle='#d5bcff66';
    c.lineWidth=1.25;
    c.stroke();
    c.restore();
    for(let j=0;j<3;j++){
      const angle=phase+j*2.26;
      const x=rx*Math.cos(angle), y=ry*Math.sin(angle);
      star(x*Math.cos(tilt)-y*Math.sin(tilt),x*Math.sin(tilt)+y*Math.cos(tilt),j===0 ? 22 : 8);
    }
  }
  glow(0,0,190,'#9548d2bb');
  glow(0,0,94,'#89afffee');
  star(0,0,62);
}
