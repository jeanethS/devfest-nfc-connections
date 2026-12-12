import './reel.css';
import { createScene } from './cosmic-scene.js';

const chapters = [
  { start:0, end:9.2, beat:'boot', kicker:'UNA SEÑAL', lines:['Hay conversaciones','que merecen continuar.'], detail:'Todo empieza con un encuentro.' },
  { start:9.2, end:13.2, beat:'identity', kicker:'TU HISTORIA', lines:['Comparte lo que','te mueve.'], detail:'Dos intereses. Algo por descubrir.' },
  { start:13.2, end:17.2, beat:'channels', kicker:'EL MENSAJE', lines:['Un toque abre','la conversación.'], detail:'NFC, QR o un enlace.' },
  { start:17.2, end:21.2, beat:'compose', kicker:'ESCUCHAR · RECORDAR', lines:['Una pregunta.','Un siguiente paso.'], detail:'Gemini propone. Tú eliges las palabras.' },
  { start:21.2, end:25.6, beat:'union', kicker:'DOS PERSONAS · DOS SÍES', lines:['La conexión','la deciden ustedes.'], detail:'Un encuentro que ambos confirman.' },
  { start:25.6, end:30, beat:'ending', kicker:'DESPUÉS DEL TOQUE', lines:['Que la conversación','continúe.'], detail:'NFC + Firebase + Gemini · hecho por Jeaneth' }
];
const $=id=>document.getElementById(id), film=$('film'), ctx=film.getContext('2d'), stage=$('render-stage');
const dissolve=document.createElement('canvas').getContext('2d');
let controller, time=0, playing=false, recording=false, previous=0, raf=0;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};

function draw(){
  const ch=chapters.find(c=>time<c.end)||chapters.at(-1), age=time-ch.start;
  const w=film.width,h=film.height,portrait=h>w, square=h===w;
  const outgoing=chapters[chapters.indexOf(ch)-1];
  const blend=outgoing?smooth(age/.40):1;
  const grad=ctx.createRadialGradient(w*.5,h*.37,0,w*.5,h*.4,h*.8);
  grad.addColorStop(0,'#201329');grad.addColorStop(.45,'#0d0a17');grad.addColorStop(1,'#06060b');
  ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
  const artH=portrait?h*.66:square?h*.67:h*.91;
  // Both poses come from the requested time, even on a backwards seek.
  // Add premultiplied colours on a transparent layer before the backdrop.
  const source=controller.seek(age,ch.beat);
  let art=source;
  if(blend<1){
    const layer=dissolve.canvas;
    if(layer.width!==source.width||layer.height!==source.height){
      layer.width=source.width;layer.height=source.height;
    }
    dissolve.globalCompositeOperation='copy';
    dissolve.globalAlpha=blend;
    dissolve.drawImage(source,0,0);
    dissolve.globalCompositeOperation='lighter';
    dissolve.globalAlpha=1-blend;
    dissolve.drawImage(controller.seek(time-outgoing.start,outgoing.beat),0,0);
    art=layer;
  }
  ctx.drawImage(art,portrait||square?0:w*.41,portrait?h*.08:0,portrait||square?w:w*.59,artH);
  ctx.save();
  const fade=smooth(age/.6)*smooth((ch.end-time)/.35);
  ctx.globalAlpha=fade;
  const unit=w/1080, left=portrait||square?w*.08:w*.065;
  const baseline=portrait?h*.76:square?h*.76:h*.40;
  let size=portrait?76*unit:square?61*unit:62*unit;
  const textWidth=w*((portrait||square) ? .84 : .35);
  ctx.font=`600 ${size}px 'Space Grotesk', sans-serif`;
  const measured=Math.max(...ch.lines.map(line=>ctx.measureText(line).width));
  if(measured>textWidth)size*=textWidth/measured;
  ctx.textAlign='left';ctx.fillStyle='#9de9db';ctx.font=`600 ${22*unit}px 'Space Grotesk', sans-serif`;
  ctx.fillText(ch.kicker,left,baseline-size*.95);
  ctx.font=`600 ${size}px 'Space Grotesk', sans-serif`;
  ch.lines.forEach((line,i)=>{ctx.fillStyle=i?'#dcaaff':'#faf5ff';ctx.fillText(line,left,baseline+i*size*1.13);});
  ctx.fillStyle='#c9bed3';ctx.font=`400 ${portrait?27*unit:24*unit}px 'Space Grotesk', sans-serif`;
  ctx.fillText(ch.detail,left,baseline+size*2.05);
  ctx.restore();
  ctx.fillStyle='#a7e6da';ctx.font=`500 ${20*unit}px 'Space Grotesk', sans-serif`;
  ctx.fillText('✳  NFC CONNECTION',w*.08,h*.05);
  ctx.fillStyle='#b4a5c7';ctx.font=`400 ${18*unit}px 'Space Grotesk', sans-serif`;
  ctx.fillText('UNA CONEXIÓN QUE CONTINÚA',w*.08,h*.94);
  $('seek').value=time; $('time').textContent=`00:${String(Math.floor(time)).padStart(2,'0')} / 00:30`;
}
function tick(now){
  raf=0;
  if(!playing)return;
  if(previous)time=Math.min(30,time+(now-previous)/1000);
  previous=now;draw();
  if(time>=30){playing=false;$('play').textContent='Reproducir';previous=0;return;}
  raf=requestAnimationFrame(tick);
}
function start(){if(time>=30)time=0;playing=true;previous=0;$('play').textContent='Pausar';cancelAnimationFrame(raf);raf=requestAnimationFrame(tick);}
function pause(){playing=false;previous=0;cancelAnimationFrame(raf);$('play').textContent='Reproducir';}
function resize(){
  const f=$('format').value;
  [film.width,film.height]=f==='vertical'?[1080,1920]:f==='square'?[1080,1080]:[1920,1080];
  stage.style.width=`${f==='landscape'?1132:1080}px`;
  stage.style.height=`${f==='vertical'?1267:f==='square'?724:983}px`;
  // The next manual seek uses the new stage dimensions.
  requestAnimationFrame(()=>requestAnimationFrame(()=>controller&&draw()));
}
$('format').onchange=resize;
$('play').onclick=()=>playing?pause():start();
$('restart').onclick=()=>{pause();time=0;draw();};
$('seek').oninput=()=>{pause();time=Number($('seek').value);draw();};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!recording)pause();});
$('export').onclick=async()=>{
  if(!window.MediaRecorder||!film.captureStream){$('status').textContent='Este navegador no permite grabar el lienzo. Usa grabación de pantalla.';return;}
  const mime=['video/mp4;codecs=avc1.42E01E','video/webm;codecs=vp9','video/webm;codecs=vp8'].find(t=>MediaRecorder.isTypeSupported(t));
  if(!mime){$('status').textContent='No hay un formato de grabación compatible. Usa grabación de pantalla.';return;}
  pause();time=0;draw();
  const stream=film.captureStream(30),chunks=[];
  let recorder;
  try{recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:9000000});}
  catch{stream.getTracks().forEach(t=>t.stop());$('status').textContent='No se pudo iniciar la grabación. Prueba en Chrome.';return;}
  recording=true;document.querySelectorAll('button,select,input').forEach(el=>el.disabled=true);
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  recorder.onstop=()=>{
    clearInterval(watch);stream.getTracks().forEach(t=>t.stop());recording=false;
    document.querySelectorAll('button,select,input').forEach(el=>el.disabled=false);
    const url=URL.createObjectURL(new Blob(chunks,{type:recorder.mimeType})),a=document.createElement('a');
    a.href=url;a.download=`una-senal-${$('format').value}.${recorder.mimeType.includes('mp4')?'mp4':'webm'}`;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    $('status').textContent='Video listo. Añade música y voz en tu editor antes de publicarlo.';
  };
  recorder.start(1000);$('status').textContent='Grabando 30 segundos. Mantén esta pestaña visible.';start();
  const watch=setInterval(()=>{if(time>=30)recorder.stop();},100);
};
try{
  resize();await document.fonts.ready;
  controller=await createScene(stage,{manual:true});draw();
  document.querySelectorAll('button').forEach(el=>el.disabled=false);
  $('status').textContent=reduced?'Pulsa reproducir para ver la animación; tu preferencia de movimiento reducido está activa.':'Listo. Reproduce, revisa el recorrido o graba una versión.';
}catch(error){$('status').textContent='No se pudo preparar WebGL. Prueba en otro navegador.';console.error(error);}
