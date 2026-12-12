import { setStoryBeat, syncMotion } from './motion.js';
import { reveal } from './journey.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const flights = new WeakMap();
const origins = new WeakMap();
const tau = Math.PI * 2;

function origin(trigger) {
  const rect = trigger?.getBoundingClientRect();
  if (!rect?.width || rect.bottom <= 0 || rect.top >= innerHeight) return [.5, .52];
  return [(rect.left + rect.width / 2) / innerWidth, (rect.top + rect.height / 2) / innerHeight];
}

// Clip the live surface itself. Only the glowing rim and the wake need a bitmap.
function fly(panel, reverse, finish) {
  const previous = flights.get(panel);
  if (previous?.reverse === reverse) return;
  previous?.stop();
  if (reduced.matches || !panel.isConnected || document.hidden) return finish();
  const canvas = document.createElement('canvas');
  canvas.className = 'portal-wake';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return finish();
  const w = innerWidth, h = innerHeight;
  const scale = Math.min(devicePixelRatio, 1.5, 1800 / Math.max(w, h));
  canvas.width = w * scale;
  canvas.height = h * scale;
  ctx.scale(scale, scale);
  panel.append(canvas);
  const [ox, oy] = origins.get(panel) || [.5, .5];
  const rays = Array.from({length: w < 700 ? 290 : 550}, () => ({
    angle: Math.random() * tau, depth: Math.random(), seed: Math.random()
  }));
  const start = performance.now();
  const from = previous?.progress ?? (reverse ? 1 : 0);
  const duration = reverse ? Math.max(100,480 * from) : 810;
  let frame;
  function stop() {
    cancelAnimationFrame(frame);
    canvas.remove();
    panel.style.removeProperty('clip-path');
    flights.delete(panel);
    reduced.removeEventListener('change', end);
    document.removeEventListener('visibilitychange', end);
    window.removeEventListener('resize', end);
  }
  function end() { stop(); finish(); }
  const flight = { reverse, stop, progress: from };
  flights.set(panel, flight);
  reduced.addEventListener('change', end);
  document.addEventListener('visibilitychange', end);
  window.addEventListener('resize', end);
  function paint(now) {
    if (!panel.isConnected) return stop();
    const u = Math.max(0, (now - start) / duration);
    if (u >= 1) return end();
    const t = flight.progress = reverse ? from * (1-u) : from + (1-from) * u;
    const travel = 1 - (1 - t) ** 3;
    const x = w * (ox + (.5 - ox) * travel), y = h * (oy + (.5 - oy) * travel);
    const size = Math.hypot(w,h);
    const radius = size * (.012 + .61 * t * t * (3 - 2*t));
    const edge = a => radius * (1 + .034*Math.sin(5*a + t*5) + .018*Math.sin(13*a-t*8) + .009*Math.cos(29*a+t*11));
    const points = [];
    ctx.clearRect(0,0,w,h);
    ctx.beginPath();
    for (let i = 0; i < 144; i++) {
      const a = i*tau/144, r = edge(a);
      const px = Math.round(x + Math.cos(a)*r), py = Math.round(y + Math.sin(a)*r);
      points.push(px+'px '+py+'px');
      ctx.lineTo(px,py);
    }
    panel.style.clipPath = 'polygon(' + points.join(',') + ')';
    ctx.closePath();
    ctx.save();
    ctx.shadowColor = '#ac6bff';
    ctx.shadowBlur = 22;
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#e4bdff';
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.restore();
    const fog = ctx.createRadialGradient(x,y,0,x,y,radius);
    fog.addColorStop(0,'#08051200');
    fog.addColorStop(.7,'#44228644');
    fog.addColorStop(1,'#ac77ff99');
    ctx.globalAlpha = Math.min(1, (1-t)*3);
    ctx.fillStyle = fog;
    ctx.fillRect(0,0,w,h);
    const pixel = w < 700 ? 3 : 5;
    for (const {angle, depth, seed} of rays) {
      const a = angle + .32 * t;
      const dx = Math.cos(a), dy = Math.sin(a);
      const color = seed < .25 ? '#92fff4' : seed < .65 ? '#eac5ff' : '#fff';
      const d = edge(a) - depth ** 2 * radius * .28;
      ctx.globalAlpha = (.85 - depth*.7) * Math.min(1,(1-t)*5);
      ctx.fillStyle = color;
      ctx.fillRect(Math.round((x+d*dx)/pixel)*pixel, Math.round((y+d*dy)/pixel)*pixel, pixel, pixel);
      if (seed > .48) continue;
      const z = (depth + t * .48) % 1;
      const r = radius * z*z;
      ctx.globalAlpha = Math.sin(t*Math.PI) * z;
      ctx.strokeStyle = color;
      ctx.lineWidth = .45 + seed;
      ctx.beginPath();
      ctx.moveTo(x+r*dx,y+r*dy);
      ctx.lineTo(x+r*dx*(1-seed*.4), y+r*dy*(1-seed*.4));
      ctx.stroke();
    }
    frame = requestAnimationFrame(paint);
  }
  paint(start);
}

export function arrive(panel, trigger, animate = true) {
  origins.set(panel, origin(trigger));
  if (animate) fly(panel, false, () => {});
}

export function depart(panel, finish) {
  fly(panel, true, finish);
}

export function openPanel(panel, trigger = document.activeElement) {
  if (panel.open) return;
  panel.showModal();
  panel.scrollTop = 0;
  if (panel.querySelector('.panel-art')) setStoryBeat(panel.id === 'quick-match' ? 'channels' : 'identity');
  else syncMotion();
  panel.oncancel = event => { event.preventDefault(); closePanel(panel); };
  panel.querySelector('.dialog-head button').onclick = () => closePanel(panel);
  arrive(panel, trigger);
  reveal(panel);
}

export function closePanel(panel, after) {
  if (!panel.open) return;
  depart(panel, () => {
    panel.close();
    if (panel.querySelector('.panel-art') && !document.querySelector('#editor:not([hidden])')) setStoryBeat('profile');
    else syncMotion();
    after?.();
  });
}
