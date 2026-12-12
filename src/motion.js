const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let controller, host, loading, beat = 'profile';

export function startMotion() {
  host = document.createElement('div');
  host.className = 'cosmic-stage';
  host.setAttribute('aria-hidden', 'true');
  reduced.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', refresh);
  function touchLight(event) {
    if (!controller || reduced.matches || !event.isPrimary || beat === 'boot') return;
    if (event.target.tagName !== 'CANVAS') return;
    const rect = event.target.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    controller.aim(2 * x - 1, 1 - 2 * y, event.type === 'pointerdown');
  }
  host.addEventListener('pointermove', touchLight, { passive: true });
  host.addEventListener('pointerdown', touchLight, { passive: true });
  host.addEventListener('pointerleave', () => controller?.center());
  host.addEventListener('pointercancel', () => controller?.center());
}

function refresh() {
  const boot = document.getElementById('boot');
  const transition = document.getElementById('transition');
  const profile = document.querySelector('.scene-profile');
  const onboarding = document.querySelector('.scene-onboarding');
  const editor = document.getElementById('editor');
  const match = document.querySelector('.scene-match');
  const ending = document.querySelector('.scene-ending');
  if (!host) return;
  const inBoot = boot && !boot.hidden && !boot.classList.contains('done');
  if (!profile && !inBoot) return;
  const inTransition = transition?.classList.contains('show');
  const inEnding = ending && !ending.hidden;
  const inMatch = match && !match.hidden;
  const inEditor = editor && !editor.hidden;
  const inOnboarding = onboarding && !onboarding.hidden;
  const target = inBoot ? boot : inTransition ? transition : inEditor ? editor : inEnding ? ending : inMatch ? match : inOnboarding ? onboarding : profile;
  if (host.parentNode !== target) {
    controller?.center(true);
    target.append(host);
  }
  host.classList.toggle('still', reduced.matches);
  const active = (inBoot || inTransition || inEditor || inOnboarding || inEnding || inMatch || !profile.hidden) && !document.hidden && !reduced.matches;
  if (active && !loading) {
    loading = import('./cosmic-scene.js').then(async ({ createScene }) => {
      controller = await createScene(host);
      controller.setBeat(beat);
      refresh();
    }).catch(() => {
      host.classList.remove('rendered');
      window.dispatchEvent(new CustomEvent('cosmic:unavailable'));
    });
  }
  controller?.setActive(active);
}

export function setStoryBeat(next, intensity = .8) {
  beat = next;
  refresh();
  controller?.setBeat(next);
  if (!reduced.matches) controller?.pulse(intensity);
}

export function syncMotion() { refresh(); }

export function burst(multiplier = 1) {
  refresh();
  if (!reduced.matches) controller?.pulse(multiplier);
}
