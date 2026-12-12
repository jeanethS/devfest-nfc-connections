const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let controller, host, loading, beat = 'profile';

export function startMotion() {
  host = document.createElement('div');
  host.className = 'cosmic-stage';
  host.setAttribute('aria-hidden', 'true');
  reduced.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pointermove', event => {
    if (reduced.matches || event.pointerType === 'touch') return;
    controller?.aim(event.clientX / innerWidth * 2 - 1, 1 - event.clientY / innerHeight * 2);
  }, { passive: true });
  host.addEventListener('pointerdown', () => controller?.pulse(1.5));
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
  if (host.parentNode !== target) target.append(host);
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
