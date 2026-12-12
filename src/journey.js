import { burst, setStoryBeat } from './motion.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const active = new Set();
reduced.addEventListener('change', () => {
  if (reduced.matches) for (const animation of active) animation.cancel();
});

function play(node, frames, duration, delay = 0) {
  if (!node?.animate || reduced.matches) return;
  const animation = node.animate(frames, {
    duration, delay, fill: 'backwards', easing: 'cubic-bezier(.2,.8,.25,1)'
  });
  active.add(animation);
  animation.onfinish = animation.oncancel = () => active.delete(animation);
}

// Split only display copy. Keep emphasis, line breaks and the spoken phrase intact.
function words(heading) {
  if (!heading.querySelector('.reveal-word')) {
    const phrase = heading.innerText.replace(/\s+/g, ' ').trim();
    if (phrase) heading.setAttribute('aria-label', phrase);
    const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      node.replaceWith(...node.data.split(/(\s+)/).map(text => {
        if (!text.trim()) return text;
        const span = document.createElement('span');
        span.className = 'reveal-word';
        span.textContent = text;
        return span;
      }));
    }
  }
  return heading.querySelectorAll('.reveal-word');
}

export function reveal(container) {
  if (reduced.matches || !container) return;
  const heading = container.querySelector('h1,h2');
  if (heading) words(heading).forEach((word, i) => {
    play(word, [
      { opacity: 0, transform: 'translateY(.48em) rotate(2deg)', filter: 'blur(6px)' },
      { opacity: 1, transform: 'none', filter: 'blur(0)' }
    ], 520, Math.min(i, 7) * 40);
  });
  const parts = container.querySelectorAll(
    '.question-description, .muted, .story-overlay-copy p, .answer-label, .answer, .editor-field, .topics, .scene-actions, .question-actions, .editor-actions, .role, .intro'
  );
  parts.forEach((node, i) => {
    if (node.closest('[hidden]') || node.contains(document.activeElement)) return;
    play(node, [
      { opacity: .12, transform: 'translateY(12px)' },
      { opacity: 1, transform: 'none' }
    ], 360, Math.min(i, 6) * 42 + 85);
  });
}

export function feedback(root) {
  root.addEventListener('focusin', ({target}) => {
    if (!target.matches('input,textarea,button,a')) return;
    // A fast tab or tap should never land on a faded control.
    for (const animation of active) {
      if (animation.effect.target.contains(target)) animation.finish();
    }
  });
  root.addEventListener('input', ({target}) => {
    if (target.hasAttribute('aria-invalid')) {
      target.removeAttribute('aria-invalid');
      target.removeAttribute('aria-describedby');
      document.getElementById(target.id + '-error')?.remove();
    }
  });
}

export function fieldError(field, message) {
  const id = field.id + '-error';
  let error = document.getElementById(id);
  if (!error) {
    error = document.createElement('small');
    error.id = id;
    error.className = 'field-error';
    error.setAttribute('role', 'alert');
    field.after(error);
  }
  error.textContent = message;
  field.setAttribute('aria-invalid', 'true');
  field.setAttribute('aria-describedby', id);
  field.focus();
  play(error, [{ opacity: 0, transform: 'translateY(-5px)' }, { opacity: 1, transform: 'none' }], 240);
}

const topics = ['IA', 'Diseño', 'Música', 'Datos', 'Web', 'Comunidades'];
export const onboarding = `
  <div class="onboarding-content">
    <div class="scene-topline">
      <span class="eyebrow">Tu historia <span id="story-count">01 / 03</span></span>
      <div class="progress" aria-hidden="true"><span class="active"></span><span></span><span></span></div>
    </div>
    <form id="onboarding-form" novalidate>
      <div class="story-step" data-beat="questionnaire">
        <h1 id="onboarding-title" class="question-title" tabindex="-1">Antes del toque,<br><em>¿quién eres tú?</em></h1>
        <p class="question-description">Empecemos por el nombre con el que quieres presentarte.</p>
        <label class="answer-label" for="onboard-name">¿Cómo te llamas?</label>
        <input id="onboard-name" class="answer" required maxlength="80" autocomplete="name" enterkeyhint="next" placeholder="Tu nombre">
      </div>
      <div class="story-step" data-beat="project" hidden>
        <h1 id="role-title" class="question-title" tabindex="-1">¿Qué estás<br><em>construyendo?</em></h1>
        <p class="question-description">Puede ser un proyecto, una comunidad o una idea que apenas empieza.</p>
        <label class="answer-label" for="onboard-role">A qué te dedicas (opcional)</label>
        <input id="onboard-role" class="answer" maxlength="100" autocomplete="organization-title" enterkeyhint="next" placeholder="Por ejemplo, diseño de producto">
      </div>
      <div class="story-step" data-beat="topics" hidden>
        <h1 id="interests-title" class="question-title" tabindex="-1">¿De qué quieres<br><em>conversar?</em></h1>
        <p class="question-description">Elige o escribe dos temas. Para buscar coincidencias usaremos los dos primeros.</p>
        <label class="answer-label" for="onboard-interests">Temas separados por coma (opcional)</label>
        <input id="onboard-interests" class="answer" maxlength="240" placeholder="IA, música">
        <div class="topics" role="group" aria-label="Sugerencias de temas">
          ${topics.map(topic => `<button type="button" aria-pressed="false">${topic}</button>`).join('')}
        </div>
      </div>
      <div class="scene-actions"><button id="story-back" class="text-button" type="button" hidden>← Volver</button>
        <button class="primary" type="submit">Continuar ✳</button></div>
    </form>
    <p class="help">Tus respuestas se quedan en este navegador hasta que decidas publicar tu perfil.</p>
    <details class="workshop-entry"><summary>Mostrar QR para entrar al taller</summary><div class="qr-sharing"><img id="workshop-qr" alt="QR para abrir el taller sin NFC"><p>Proyecta este QR para que todas las personas puedan crear su perfil, tengan NFC o no.</p></div></details>
  </div>`;

function topicChoices(form) {
  const input = form.querySelector('#onboard-interests');
  const buttons = form.querySelectorAll('.topics button');
  const items = () => input.value.split(/[,;]+/).map(value => value.trim()).filter(Boolean);
  const matches = (a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }) === 0;
  function sync() {
    const values = items();
    for (const button of buttons) {
      const selected = values.some(value => matches(value, button.textContent));
      const full = values.length >= 2 || [...values, button.textContent].join(', ').length > input.maxLength;
      button.setAttribute('aria-pressed', String(selected));
      button.setAttribute('aria-disabled', String(!selected && full));
    }
  }
  input.addEventListener('input', sync);
  for (const button of buttons) {
    button.onclick = () => {
      if (button.getAttribute('aria-disabled') === 'true') return;
      const values = items(), index = values.findIndex(value => matches(value, button.textContent));
      if (index === -1) values.push(button.textContent);
      else values.splice(index, 1);
      input.value = values.join(', ');
      sync();
      burst(.42);
      play(button, [{ transform: 'scale(.93)' }, { transform: 'scale(1.04)', offset: .45 }, { transform: 'none' }], 340);
    };
  }
  sync();
}

export function bindStory(form, finish) {
  const steps = form.querySelectorAll('.story-step');
  const scene = form.closest('.scene');
  const back = form.querySelector('#story-back');
  const next = form.querySelector('.primary');
  const name = form.querySelector('#onboard-name');
  let step = Array.from(steps).findIndex(node => !node.hidden);
  if (!form.onsubmit) topicChoices(form);
  function show(index, move = true) {
    step = index;
    steps.forEach((node, i) => { node.hidden = i !== step; });
    scene.querySelectorAll('.progress span').forEach((node, i) => node.classList.toggle('active', i <= step));
    scene.querySelector('#story-count').textContent = `0${step + 1} / 03`;
    scene.setAttribute('aria-labelledby', steps[step].querySelector('h1').id);
    back.hidden = step === 0;
    next.textContent = step === steps.length - 1 ? 'Crear mi identidad digital ✳' : 'Continuar ✳';
    if (!move) return;
    setStoryBeat(steps[step].dataset.beat, .38);
    steps[step].querySelector('h1').focus({ preventScroll: true });
    if (form.getBoundingClientRect().top < 0) scene.scrollIntoView({ behavior: 'instant' });
    reveal(steps[step]);
  }
  show(step, false);
  back.onclick = () => show(step - 1);
  form.onsubmit = event => {
    event.preventDefault();
    if (!name.value.trim()) {
      if (step !== 0) show(0);
      return fieldError(name, 'Escribe tu nombre para continuar.');
    }
    if (step < steps.length - 1) show(step + 1);
    else finish();
  };
}
