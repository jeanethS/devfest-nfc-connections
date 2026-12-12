import { BOOT_MS, transitionMs } from './story-timing.js';
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { getFirestore, doc, getDoc, setDoc, collection, query, where, limit, getDocs, updateDoc, serverTimestamp } from 'firebase/firestore';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, getToken as getAppCheckToken } from 'firebase/app-check';
import { getAI, getGenerativeModel, GoogleAIBackend } from 'firebase/ai';
import { startMotion, setStoryBeat, syncMotion, burst } from './motion.js';
import { publicGithub, commonGround, conversationIdeas } from './connection-agent.js';
import { prepareTag, issuedTags, tagRecord, claimTag, tagURL, activationURL, activationQR } from './tag-flow.js';
import { editorIdentity } from './editor-identity.js';
import { onboarding, bindStory, feedback, fieldError, reveal } from './journey.js';
import { arrive, depart, openPanel, closePanel } from './portal.js';
import { drawOrbit } from './orbit.js';
import './style.css';
import './panels.css';

const env = import.meta.env;
const configured = Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID);
const stationEmails = ['jeaneth.hernandez.rios@gmail.com'];
const example = {
  name: '', role: '', intro: '',
  interests: '', offer: '', seek: '', github: '',
  whatsapp: '', whatsappGreeting: 'Hola {nombre}, escaneé tu NFC en {lugar}. Me gustaría seguir en contacto :)',
  email: '', instagram: '', linkedin: '', x: ''
};
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const input = (id, label, value = '', hint = '') => `<label class="editor-field"><span>${label}</span><input id="${id}" value="${esc(value)}" ${hint ? `placeholder="${esc(hint)}"` : ''}></label>`;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
function localPreview() {
  try { return JSON.parse(localStorage.getItem('devfest-nfc-preview')) || example; }
  catch { return example; }
}

let auth, db, ai, appCheck, user = null, profile = configured ? example : localPreview();
let photo = null, audio = null, recorder = null, scene = 'profile', question = 0, message = '', switching = false;
let myProfile = null, mySlug = '', matchEvidence = null, matchQuestions = [], matchBusy = false;
let nextStepProposal = '';
const initialParams = new URLSearchParams(location.search);
let slug = initialParams.get('p') || '';
let tagId = initialParams.get('t') || '';
let claimId = initialParams.get('claim') || '';
const startsAtQuestionnaire = !slug && !tagId && !claimId;
if (startsAtQuestionnaire) scene = 'onboarding';
let claimCode = new URLSearchParams(location.hash.slice(1)).get('code') || '';
if (claimCode) history.replaceState(null, '', `${location.pathname}?${initialParams}`);
let profileLoaded = (!slug && !tagId) || !configured;
const appEl = document.getElementById('app');
const transition = document.getElementById('transition');
const boot = document.getElementById('boot');
feedback(appEl);
appEl.inert = true;
startMotion();
setStoryBeat('boot', 0);

function endBoot() {
  if (boot.classList.contains('done')) return;
  clearTimeout(bootTimer);
  boot.classList.add('done');
  boot.inert = true;
  boot.setAttribute('aria-hidden', 'true');
  appEl.inert = false;
  setStoryBeat(currentBeat(), .3);
  if (claimId) openClaim();
  else reveal(activePage());
  setTimeout(() => { boot.hidden = true; syncMotion(); }, 620);
}
reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) endBoot(); });
document.getElementById('skip-boot').onclick = endBoot;
let bootTimer;
window.addEventListener('cosmic:ready', () => {
  if (!boot.classList.contains('done')) bootTimer = setTimeout(endBoot, reducedMotion.matches ? 100 : BOOT_MS);
}, { once: true });
if (reducedMotion.matches) bootTimer = setTimeout(endBoot, 250);
window.addEventListener('cosmic:unavailable', () => { bootTimer = setTimeout(endBoot, 700); }, { once: true });
setTimeout(endBoot, 16000);

if (configured) {
  const app = initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID, appId: env.VITE_FIREBASE_APP_ID,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID
  });
  if (env.VITE_APPCHECK_SITE_KEY) {
    appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(env.VITE_APPCHECK_SITE_KEY),
      isTokenAutoRefreshEnabled: true
    });
    ai = getAI(app, { backend: new GoogleAIBackend() });
  }
  auth = getAuth(app); db = getFirestore(app);
  onAuthStateChanged(auth, async current => {
    if (user?.uid !== current?.uid) { myProfile = null; mySlug = ''; }
    user = current;
    if ($('#editor') && !$('#editor').hidden) {
      if (current && slug && profile.ownerUid !== current.uid) {
        try {
          const own = await getOwnProfile();
          if (user?.uid !== current.uid) return;
          if (own) {
            setEditorVisible(false);
            render();
            toast('Tu perfil ya existe. Estás viendo el perfil de esta persona; pulsa «¿Qué tenemos en común?» para conectar.');
            return;
          }
          fillEditorIdentity(example, '', false);
        } catch { toast('No pude cargar tu perfil; reintenta antes de publicar.'); }
      }
      if (!$('#editor') || $('#editor').hidden) return render();
      $('#signin').textContent = current ? `Conectada como ${current.email || 'Google'}` : 'Entrar con Google';
      $('#signout').hidden = !current;
      const stationButton = $('#open-station');
      if (stationEmails.includes(current?.email) && !stationButton) {
        const button = document.createElement('button');
        button.id = 'open-station'; button.className = 'header-button'; button.type = 'button';
        button.textContent = 'Preparar NFC'; button.onclick = openStation;
        $('#open-graph').before(button);
      } else if (!stationEmails.includes(current?.email)) stationButton?.remove();
    } else render();
  });
}

function toast(text) {
  const panel = $('dialog[open]');
  let target = $('#toast');
  if (panel && target) {
    if (!panel.querySelector('.panel-toast')) {
      const copy = target.cloneNode();
      copy.removeAttribute('id');
      copy.classList.add('panel-toast');
      panel.append(copy);
    }
    target = panel.querySelector('.panel-toast');
  }
  if (!target) return;
  target.textContent = text; target.hidden = false;
  if (toast.previous && toast.previous !== target) toast.previous.hidden = true;
  toast.previous = target;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { if (target) target.hidden = true; }, 6000);
}
function cleanHandle(value) { return (value || '').trim().replace(/^@/, ''); }
function publicSearchLinks(person) {
  const links = [];
  const linkedin = safeLinkedIn(person.linkedin);
  if (linkedin) {
    const path = new URL(linkedin).pathname.replace(/^\/+|\/+$/g, '');
    if (path) links.push(['Buscar titulares de LinkedIn', `"${path}" site:linkedin.com`]);
  }
  if (person.instagram) links.push(['Buscar publicaciones públicas de Instagram', `"${cleanHandle(person.instagram)}" site:instagram.com`]);
  if (person.name && person.name !== 'Tú') links.push(['Buscar artículos y charlas', `"${person.name}" ${person.github ? `"${cleanHandle(person.github)}"` : (person.role || 'tecnología')}`]);
  return links.map(([label, search]) => `<a href="https://www.google.com/search?q=${encodeURIComponent(search)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`).join('');
}
function verifiedPublicClue(person, id) {
  return `<div class="public-clue"><p class="match-kicker">${esc(person.name)} · PISTA PÚBLICA</p>${input(`${id}-title`,'Titular o tema visible','','Título del resultado')}${input(`${id}-url`,'Enlace al resultado','','https://…')}</div>`;
}
function calendarFollowup(name) {
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const after = new Date(tomorrow); after.setDate(after.getDate() + 1);
  const day = date => `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
  const params = new URLSearchParams({ action: 'TEMPLATE', text: `Retomar la conversación con ${name}`, dates: `${day(tomorrow)}/${day(after)}`, details: `Recordar la conversación con ${name} después de DevFest y escribirle por el canal que eligió compartir.` });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
function textFallback(name, where, detail, nextStep = '') {
  return `Hola ${profile.name}, soy ${name}. Nos conocimos en ${where}${detail ? ` y me quedé pensando en ${detail}` : ''}. Me encantó conversar contigo.${nextStep ? ` Te propongo esto: ${nextStep}. ¿Cómo lo ves?` : ' ¿Seguimos la conversación?'}`;
}
function quickGreeting(where = 'DevFest') {
  const template = profile.whatsappGreeting || example.whatsappGreeting;
  return template.replaceAll('{nombre}', profile.name).replaceAll('{lugar}', where || 'DevFest');
}
function safeLinkedIn(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && (url.hostname === 'linkedin.com' || url.hostname.endsWith('.linkedin.com')) ? url.href : null;
  } catch { return null; }
}
function publicContactLinks() {
  const where = $('#where')?.value.trim() || 'DevFest';
  const links = [];
  if (profile.whatsapp) links.push(['WhatsApp', `https://wa.me/${profile.whatsapp}?text=${encodeURIComponent(quickGreeting(where))}`]);
  if (profile.email) links.push(['Email', `mailto:${encodeURIComponent(profile.email)}?subject=${encodeURIComponent('Hola desde DevFest')}&body=${encodeURIComponent(quickGreeting(where))}`]);
  if (profile.instagram) links.push(['Instagram', `https://www.instagram.com/${encodeURIComponent(cleanHandle(profile.instagram))}/`]);
  if (safeLinkedIn(profile.linkedin)) links.push(['LinkedIn', safeLinkedIn(profile.linkedin)]);
  if (profile.x) links.push(['X', `https://x.com/${encodeURIComponent(cleanHandle(profile.x))}`]);
  if (profile.github) links.push(['GitHub', `https://github.com/${encodeURIComponent(cleanHandle(profile.github))}`]);
  return links;
}
function linkMarkup(links) {
  return links.map(([label, url]) => `<a class="channel-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`).join('');
}

function render() {
  const identity = editorIdentity({ viewed: profile, viewedSlug: slug, userUid: user?.uid, own: myProfile, ownSlug: mySlug, empty: example });
  const editorProfile = identity.data;
  const editorSlug = identity.slug;
  const ownerLabel = identity.existing ? 'Editar mi perfil' : 'Crear mi perfil';
  const claiming = Boolean(claimId);
  const claimWasOpen = !$('#reopen-claim') || $('#claim-dialog')?.open;
  // An authentication refresh can arrive partway through a question. Keep
  // the actual fields, their caret positions and the current step in memory.
  const storyForm = scene === 'onboarding' && $('#onboarding-form');
  const resumeFocus = storyForm && storyForm.contains(document.activeElement) && document.activeElement;
  appEl.innerHTML = `
    <header class="site-header"><a class="brand" href="#" id="home"><span class="brand-mark" aria-hidden="true">✳</span> DEVFEST / NFC CONNECTION</a>
      <div class="header-right"><span class="header-index">UNA CONEXIÓN QUE CONTINÚA / 001</span>${stationEmails.includes(user?.email) ? '<button id="open-station" class="header-button" type="button">Preparar NFC</button>' : ''}<button id="open-graph" class="header-button" type="button">Mi constelación</button><button id="edit" class="header-button" type="button">${ownerLabel}</button></div></header>
    <main class="journey">
      <section id="onboarding-scene" class="scene scene-onboarding" aria-labelledby="onboarding-title" hidden>
        ${onboarding}
      </section>
      <section id="profile-scene" class="scene scene-profile" aria-labelledby="profile-title">
        <div class="profile-content">
          <span class="eyebrow">${claiming ? 'UNA SEÑAL POR ACTIVAR' : 'ENCONTRASTE UNA SEÑAL'}</span>
          <h1 id="profile-title" class="profile-title" tabindex="-1">${claiming ? 'Esta señal<br><em>espera por ti.</em>' : slug ? `Hola, soy<br><em>${esc(profile.name)}</em>.` : 'Una conexión<br><em>empieza contigo.</em>'}</h1>
          <p class="role">${claiming ? 'Tu NFC puede llevar a un perfil que seguirá creciendo contigo.' : esc(profile.role)}</p><p class="intro">${claiming ? 'Activa tu etiqueta con el código que recibiste junto a ella.' : esc(profile.intro)}</p>
          <div class="scene-actions">${claiming ? '<button id="reopen-claim" class="primary" type="button">Activar esta etiqueta ✳</button>' : ''}<button id="discover" class="primary" type="button" ${claiming ? 'hidden' : ''}>¿Qué tenemos en común? ✳</button><button id="start" class="secondary" type="button" ${claiming ? 'hidden' : ''}>Dejar un mensaje</button>
            ${!slug ? '<button id="create-inline" class="secondary" type="button">Crear mi perfil NFC</button>' : ''}</div>
          <div class="direct-contact" ${claiming ? 'hidden' : ''}><p class="mini-label">O ELIGE UN CANAL DIRECTO</p><div id="quick-channels" class="channel-list">${linkMarkup(publicContactLinks()) || '<span class="help">Los canales aparecerán cuando se publique el perfil.</span>'}</div></div>${slug ? '<details class="workshop-entry"><summary>Mostrar QR de este perfil</summary><div class="qr-sharing"><img id="profile-qr-public" alt="QR para abrir este perfil"><p>Compártelo en persona cuando no tengan NFC.</p></div></details>' : ''}
        </div><span class="scene-counter">MUEVE TU CURSOR · LA CONEXIÓN RESPONDE</span>
      </section>
      <section id="match-scene" class="scene scene-match" aria-labelledby="match-title" hidden>
        <div class="match-content"><span class="eyebrow">DOS SEÑALES / UN PUNTO DE PARTIDA</span><h2 id="match-title" class="message-title" tabindex="-1">Hablemos de<br><em>lo que nos une.</em></h2><p class="question-description">Estas pistas vienen de lo que ambas personas eligieron compartir. Úsalas para empezar la charla que ya está sucediendo.</p><div id="match-results" class="match-results" role="status">Buscando señales en común…</div>${env.VITE_AGENT_API_URL ? `<div class="affinity-card next-step-card"><label class="answer-label" for="agent-memory">¿Qué recuerdas de la conversación? (opcional)</label><textarea id="agent-memory" class="answer" maxlength="500" rows="3" placeholder="Una idea o detalle que escuchaste de verdad"></textarea><label class="agent-consent"><input id="agent-github" type="checkbox"> También consultar nuestros repos públicos de GitHub</label><small class="help">Al pulsar, tu nota y los datos públicos de ambos perfiles se envían a Cloud Run y Gemini para preparar una propuesta. Revisa todo antes de usarlo; nada se envía a la otra persona automáticamente.</small><div class="editor-actions"><button id="agent-plan" class="secondary" type="button">Preparar seguimiento con el agente ✳</button></div><div id="agent-result" role="status"></div></div>` : ''}<div class="affinity-card next-step-card"><label class="answer-label" for="proposed-step">Nuestro siguiente paso (opcional)</label><input id="proposed-step" class="answer" maxlength="160" value="${esc(nextStepProposal)}" placeholder="Por ejemplo: compartirnos el repo mañana"><small class="help">Propón algo concreto después de hablar. La otra persona lo verá al decidir si confirma el encuentro.</small></div><div class="scene-actions"><button id="match-save" class="primary" type="button">Proponer encuentro ✳</button><button id="match-message" class="secondary" type="button">Escribir después</button><button id="match-back" class="text-button" type="button">← Volver al perfil</button></div><small class="help">El agente prepara propuestas editables, no deduce amistad ni analiza cuentas privadas. La otra persona confirma antes de que el encuentro aparezca en el grafo.</small></div>
      </section>
      <section id="encounter-scene" class="scene scene-encounter" aria-label="Recordemos el encuentro" hidden>
        <div class="scene-topline"><span class="eyebrow">EL ENCUENTRO / <span id="step-count">01</span> DE 03</span><div id="progress" class="progress" aria-label="Progreso de preguntas"><span></span><span></span><span></span></div></div>
        <div class="question" data-question="0"><h2 class="question-title">Primero,<br><em>¿cómo te llamas?</em></h2><p class="question-description">Toda buena conexión empieza por un nombre.</p>
          <label class="answer-label" for="visitor">Tu nombre</label><input id="visitor" class="answer" maxlength="80" autocomplete="name" placeholder="Escribe tu nombre"></div>
        <div class="question" data-question="1" hidden><h2 class="question-title">¿Dónde nos<br><em>conocimos?</em></h2><p class="question-description">Una charla, un taller, un stand… ubica el momento.</p>
          <label class="answer-label" for="where">El lugar o evento</label><input id="where" class="answer" maxlength="120" value="DevFest" placeholder="¿En dónde fue?"></div>
        <div class="question" data-question="2" hidden><h2 class="question-title">¿Qué vale la pena<br><em>recordar?</em></h2><p class="question-description">Recuerda algo que escuchaste, con tus palabras. Gemini puede transcribir una nota de voz corta; revisa lo que entendió.</p>
          <label class="answer-label" for="detail">Lo que escuché (editable)</label><textarea id="detail" class="answer" maxlength="500" placeholder="La idea que me contó y quiero retomar…"></textarea>
          <label class="answer-label" for="next-step">Siguiente paso que propongo (opcional)</label><input id="next-step" class="answer" maxlength="160" value="${esc(nextStepProposal)}" placeholder="Compartirle un repo, tomar un café…">
          <div class="attachments"><label class="upload">＋ Añadir foto<input id="photo" type="file" accept="image/*" capture="environment" hidden></label><button id="record" class="upload" type="button">◉ Dictar recuerdo (20 s)</button><button id="transcribe" class="upload" type="button" hidden>✳ Transcribir con Gemini</button></div>
          <span id="media-status" class="help">La grabación queda en tu teléfono. Solo se envía a Gemini si eliges transcribirla; compartirla después es otra decisión.</span></div>
        <div class="question-actions"><button id="back" class="secondary" type="button">Volver</button><button id="next" class="primary" type="button">Continuar <span aria-hidden="true">✳</span></button><button id="simple" class="secondary" type="button" hidden>Mensaje sencillo</button></div>
      </section>
      <section id="message-scene" class="scene scene-message" aria-labelledby="message-title" hidden>
        <span class="eyebrow">LA CONEXIÓN ESTÁ LISTA / 04</span><h2 id="message-title" class="message-title" tabindex="-1">Tu mensaje,<br><em>a tu manera.</em></h2>
        <p class="question-description">Este es solo un borrador. Hazlo sonar como tú antes de compartirlo.</p>
        <div class="message-body"><label class="answer-label" for="message">Edita tu mensaje</label><textarea id="message" class="answer" maxlength="900" rows="5">${esc(message)}</textarea>
          <div class="message-controls"><button id="copy" class="secondary" type="button">Copiar mensaje</button><button id="share" class="secondary" type="button">Compartir foto o audio</button></div></div>
        <div class="message-channels"><p class="mini-label">ELIGE CÓMO CONTINUAR</p><div id="channels" class="channel-list"></div><small class="help">WhatsApp y email abren un texto preparado. Las redes abren el perfil; pega allí tu mensaje. Nada se envía automáticamente.</small></div>
        <div class="question-actions"><button id="edit-answers" class="text-button" type="button">← Editar lo que conté</button></div>
      </section>
      <section id="ending-scene" class="scene scene-ending" aria-labelledby="ending-title" hidden>
        <div class="ending-content"><span class="eyebrow">LA SEÑAL ENCONTRÓ SU CAMINO / 05</span><h2 id="ending-title" class="message-title" tabindex="-1">Un encuentro.<br><em>Una conexión que continúa.</em></h2><p>La mariposa llevó tus palabras; ahora el siguiente paso es tuyo. Puedes volver a tu mensaje o comenzar otra historia.</p><div class="scene-actions"><button id="review-message" class="primary" type="button">Ver mi mensaje ✳</button><button id="restart" class="secondary" type="button">Volver al inicio</button></div><small class="help">Tu foto y audio solo se comparten si tú eliges enviarlos desde tu teléfono.</small></div>
      </section>
    </main>
    <footer class="site-footer"><span>HECHO PARA ENCUENTROS CON INTENCIÓN</span><span>FIREBASE · NFC · GEMINI</span></footer>
    <p id="toast" class="toast status" role="status" hidden></p>
    <section id="editor" role="dialog" aria-modal="true" class="editor-screen" aria-label="Crear o editar perfil NFC" hidden><form id="profile-form"><div class="dialog-head"><span class="eyebrow">TU IDENTIDAD DIGITAL</span><button id="close" type="button" aria-label="Cerrar">×</button></div>
      <div class="editor-page" data-editor-page="0"><h2>Hazlo <em>tuyo.</em></h2><p class="muted">${configured ? 'Inicia sesión con Google para publicar tu perfil y obtener una URL estable para tu NFC.' : 'Vista previa local: tus cambios solo se verán en este navegador.'}</p>
        ${configured ? `<button id="signin" class="secondary" type="button">${user ? `Conectada como ${esc(user.email || 'Google')}` : 'Entrar con Google'}</button>` : ''}
        ${configured ? input('slug','URL corta (3–32 letras, números o guiones)',editorSlug,'ej. jeaneth-devfest') : ''}
        ${configured && identity.existing ? `<div class="nfc-link-panel"><span class="mini-label">COMPARTE TU PERFIL · NFC, QR O ENLACE</span><div class="qr-sharing"><img id="profile-qr" alt="QR para abrir tu perfil público"><p>Muéstrale este QR a la otra persona. También funciona sin NFC.</p></div><label class="editor-field"><span>URL completa de tu perfil publicado</span><input id="nfc-url" value="${esc(`${location.origin}/?p=${encodeURIComponent(editorSlug)}`)}" readonly></label><div class="editor-actions">${'NDEFReader' in window && window.isSecureContext ? '<button id="write-nfc" class="primary" type="button">Grabar mi NFC desde esta web</button>' : ''}<button id="copy-nfc" class="secondary" type="button">Copiar enlace de mi perfil</button><a class="secondary" href="${esc(`${location.origin}/?p=${encodeURIComponent(editorSlug)}`)}" target="_blank" rel="noopener noreferrer">Abrir mi perfil ↗</a></div><small id="nfc-help" class="help">${'NDEFReader' in window && window.isSecureContext ? 'En Chrome para Android: pulsa Grabar y acerca una etiqueta NDEF que se pueda escribir. El navegador solicitará permiso; esta acción reemplaza su contenido anterior.' : 'Este navegador no permite escribir etiquetas desde una web. Puedes grabar la URL con un Android compatible o pedir ayuda en el taller. Después, un iPhone compatible podrá tocar la etiqueta y abrir tu perfil sin instalar nada.'}</small></div>` : `<p class="help">Al publicar tu perfil aparecerá aquí el enlace completo para grabar en tu NFC.</p>`}
        ${input('name','Nombre',editorProfile.name)}${input('role','A qué te dedicas',editorProfile.role)}
        <label class="editor-field"><span>Tu intro</span><textarea id="intro" maxlength="300">${esc(editorProfile.intro)}</textarea></label>
        <label class="editor-field"><span>Dos intereses para conversar · separados por coma</span><textarea id="interests" maxlength="240" placeholder="IA, música">${esc(editorProfile.interests || '')}</textarea><small class="help">La comparación usa los dos primeros intereses que escribas.</small></label>
        ${input('offer','Puedo compartir (opcional)',editorProfile.offer || '','Por ejemplo: revisar tu repo de React')}
        ${input('seek','Me gustaría aprender (opcional)',editorProfile.seek || '','Por ejemplo: cómo organizas tu comunidad')}
        <div class="editor-actions"><button id="editor-next" class="primary" type="button">Elegir canales</button></div></div>
      <div class="editor-page" data-editor-page="1" hidden><h2>¿Cómo te <em>encuentran?</em></h2><p class="muted">Elige solo los canales que quieras mostrar públicamente. Puedes dejarlos vacíos.</p>
        ${input('whatsapp','WhatsApp con código de país, solo números',editorProfile.whatsapp,'5215512345678')}
        <label class="editor-field"><span>Saludo rápido · usa {nombre} y {lugar}</span><textarea id="whatsappGreeting" maxlength="240">${esc(editorProfile.whatsappGreeting || example.whatsappGreeting)}</textarea></label>
        ${input('email','Email',editorProfile.email)}${input('instagram','Usuario de Instagram',editorProfile.instagram)}
        ${input('linkedin','URL pública de LinkedIn',editorProfile.linkedin)}${input('x','Usuario de X',editorProfile.x)}${input('github','GitHub público (opcional)',editorProfile.github,'usuario')}
        <div class="editor-actions"><button id="editor-back" class="secondary" type="button">Volver</button><button type="submit" class="primary">${configured ? 'Publicar perfil' : 'Guardar vista previa'}</button></div></div>
      <p id="profile-status" role="status"></p><button id="signout" class="text-button" type="button" ${user ? '' : 'hidden'}>Salir de Google</button>
    </form></section>
    <dialog id="quick-match" aria-label="Tu señal para encontrar coincidencias"><div class="dialog-head"><span class="eyebrow">TU SEÑAL</span><button id="quick-close" type="button" aria-label="Cerrar">×</button></div><div class="panel-layout"><div class="panel-intro"><h2>¿Qué te mueve?</h2><p class="muted">Tu señal rápida no se guarda en Firestore ni se comparte con la otra persona. Si eliges continuar, los datos que escribas y los repos públicos consultados se usan para pedir preguntas a Gemini; el usuario de GitHub se consulta en GitHub.</p><div class="panel-art"></div></div><form id="quick-match-form">${input('quick-name','Tu nombre','','Tu nombre')}<label class="editor-field"><span>Intereses · separados por comas</span><textarea id="quick-interests" maxlength="240" placeholder="IA, música, startups…"></textarea></label>${input('quick-offer','Puedo compartir (opcional)','','Una idea, proyecto o experiencia')}${input('quick-seek','Quiero aprender (opcional)','','Una pregunta que me mueve')}${input('quick-github','GitHub público (opcional)','','usuario')}<div class="editor-actions"><button type="submit" class="primary">Encontrar coincidencias</button></div></form></div></dialog>
    <dialog id="graph-dialog" aria-label="Mi constelación"><div class="dialog-head"><span class="eyebrow">MIS CONEXIONES CONFIRMADAS</span><button id="graph-close" type="button" aria-label="Cerrar">×</button></div>
      <div class="panel-layout">
        <div class="panel-intro">
          <h2>Mi<br><em>constelación.</em></h2>
          <p class="muted">Cada línea une a dos personas que confirmaron su encuentro. Solo tú puedes ver tu mapa.</p>
          <div id="graph-entry" ${user ? 'hidden' : ''}>
            <button type="button" class="primary" id="graph-profile">Ir a mi perfil ✳</button>
            <p class="help">Entra con Google desde tu perfil para ver tus conexiones.</p>
          </div>
          <details class="graph-howto"><summary>¿Cómo confirmo un encuentro?</summary>
            <ol><li>Publiquen sus perfiles con Google.</li><li>Abre el perfil de la otra persona por NFC, QR o enlace. En «¿Qué tenemos en común?», elige «Proponer encuentro».</li><li>Quien recibió la propuesta abre «Mi constelación» y elige «Confirmar encuentro».</li></ol>
            <p>Solo ustedes pueden ver la solicitud. La señal rápida sin cuenta sirve para conversar.</p>
          </details>
        </div>
        <div id="graph-content" role="status"></div>
      </div></dialog>
    <dialog id="claim-dialog" aria-label="Activar etiqueta NFC"><div class="dialog-head"><span class="eyebrow">ESTA SEÑAL TE ESPERA</span><button id="claim-close" type="button" aria-label="Cerrar">×</button></div><div class="panel-layout"><div class="panel-intro"><h2>Activa <em>tu NFC.</em></h2><p class="muted">El código viene en la tarjeta entregada junto a esta etiqueta. La URL grabada en el chip no lo contiene.</p><div class="panel-art"></div></div><div class="panel-controls"><label class="editor-field"><span>Código de activación</span><input id="claim-code" value="${esc(claimCode)}" maxlength="32" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="text" placeholder="12 caracteres de la tarjeta"></label><label class="editor-field"><span>Perfil al que quieres vincularla</span><select id="claim-profile" disabled><option>Entra con Google para ver tus perfiles</option></select></label><p id="claim-status" role="status">${user ? 'Comprobando tu perfil…' : 'Entra con Google y publica tu perfil para vincular la etiqueta.'}</p><div class="editor-actions"><button id="claim-signin" class="secondary" type="button" ${user ? 'hidden' : ''}>Entrar con Google</button><button id="claim-create-profile" class="secondary" type="button">Crear mi perfil</button><button id="claim-activate" class="primary" type="button" disabled>Vincular a mi perfil</button></div></div></div></dialog>
    <dialog id="station-dialog" aria-label="Preparar señales NFC o QR"><div class="dialog-head"><span class="eyebrow">ESTACIÓN NFC / DEVFEST</span><button id="station-close" type="button" aria-label="Cerrar">×</button></div><h2>Prepara las <em>señales.</em></h2><p class="muted">Cada señal tiene una URL pública que puedes grabar en NFC o compartir como QR. La tarjeta de activación lleva un código privado: entrégala solo a la persona que recibirá esa señal. Imprime ambos tipos por separado.</p><label class="editor-field"><span>Señales nuevas por preparar (1–100)</span><input id="station-count" type="number" min="1" max="100" value="100"></label><div class="editor-actions"><button id="station-prepare" class="primary" type="button">Crear señales</button><button id="station-print-public" class="secondary" type="button">Imprimir QR públicos</button><button id="station-print" class="secondary" type="button">Imprimir tarjetas privadas</button></div><p id="station-status" role="status"></p><div id="station-list" class="station-list"></div></dialog>`;
  if (storyForm) $('#onboarding-form').replaceWith(storyForm);
  bind();
  refreshSharingCodes();
  if (claimId && claimWasOpen) {
    if (boot.classList.contains('done')) openClaim();
    else endBoot();
  }
  showScene(scene, false);
  setQuestion(question, false);
  if (resumeFocus) resumeFocus.focus({ preventScroll: true });
  if (message) refreshChannels();
}

async function refreshSharingCodes() {
  for (const [selector, url] of [['#workshop-qr', `${location.origin}/`], ['#profile-qr', $('#nfc-url')?.value || ''], ['#profile-qr-public', slug ? `${location.origin}/?p=${encodeURIComponent(slug)}` : '']]) {
    const image = $(selector);
    if (!image || !url) continue;
    try {
      image.src = await activationQR(url);
      const download = document.createElement('a');
      download.className = 'secondary qr-download';
      download.href = image.src;
      download.download = selector === '#workshop-qr' ? 'devfest-entrada-qr.png' : `perfil-${new URL(url).searchParams.get('p')}-qr.png`;
      download.textContent = 'Descargar QR';
      image.parentElement.append(download);
    }
    catch { image.alt = 'No se pudo crear el QR. Copia el enlace para compartirlo.'; }
  }
}

function showScene(next, focus = true) {
  scene = next; document.body.dataset.scene = next;
  for (const name of ['onboarding', 'profile', 'match', 'encounter', 'message', 'ending']) {
    const section = $('#' + name + '-scene');
    section.hidden = name !== next;
  }
  burst(next === 'message' ? 1.6 : 1);
  if (focus && !switching) enterPage();
}
function activePage() {
  if (!$('#editor')?.hidden) return $('.editor-page:not([hidden])');
  if (scene === 'onboarding') return $('.story-step:not([hidden])');
  if (scene === 'encounter') return $('.question:not([hidden])');
  return $('#' + scene + '-scene');
}
function enterPage() {
  const page = activePage();
  const target = scene === 'encounter' && $('#editor').hidden
    ? page.querySelector('.answer') : page.querySelector('h1,h2');
  if ($('#editor').hidden) window.scrollTo({ top: 0, behavior: 'instant' });
  else $('#editor').scrollTop = 0;
  if (target?.matches('h1,h2')) target.tabIndex = -1;
  target?.focus({ preventScroll: true });
  reveal(page);
}
function setQuestion(index, focus = true) {
  question = index;
  document.querySelectorAll('.question').forEach((node, i) => { node.hidden = i !== index; });
  document.querySelectorAll('#progress span').forEach((node, i) => node.classList.toggle('active', i <= index));
  $('#step-count').textContent = String(index + 1).padStart(2, '0');
  $('#next').innerHTML = index === 2 ? '✳ Crear mensaje con Gemini' : 'Continuar <span aria-hidden="true">✳</span>';
  $('#simple').hidden = index !== 2;
  if (focus && !switching) enterPage();
}
const beatDescription = {
  identity: 'Una mano te acompaña mientras tu señal toma forma.',
  channels: 'La mariposa lleva tu señal hacia nuevas personas.',
  depart: 'La mariposa sale a buscar una nueva historia.',
  hop: 'Un recuerdo más viaja con la mariposa.',
  compose: 'Las palabras toman forma mientras la mariposa se acerca a la mano.',
  union: 'Dos manos se encuentran y el vínculo toma forma.',
  return: 'El camino sigue abierto.'
};
async function withTransition(label, action, beat = 'hop') {
  if (switching) return;
  switching = true;
  appEl.inert = true;
  const duration = transitionMs(beat);
  const title = $('#transition-label');
  title.removeAttribute('aria-label');
  title.textContent = label.toLocaleLowerCase('es').replace(/[a-záéíóúñ]/, initial => initial.toLocaleUpperCase('es'));
  $('#transition-description').textContent = beatDescription[beat] || beatDescription.hop;
  transition.dataset.beat = beat;
  transition.style.setProperty('--story-duration', `${duration}ms`);
  transition.classList.add('show');
  transition.setAttribute('aria-hidden', 'false');
  setStoryBeat(beat, 1.4);
  reveal(transition);
  try {
    if (!reducedMotion.matches) {
      await new Promise(resolve => {
        function finish() {
          clearTimeout(timer);
          reducedMotion.removeEventListener('change', finish);
          resolve();
        }
        const timer = setTimeout(finish, duration);
        reducedMotion.addEventListener('change', finish);
      });
    }
    await action();
  } finally {
    transition.classList.remove('show');
    transition.setAttribute('aria-hidden', 'true');
    switching = false;
    appEl.inert = false;
    setStoryBeat(currentBeat(), .3);
    enterPage();
  }
}
function currentBeat() {
  if ($('#editor') && !$('#editor').hidden) return document.querySelector('[data-editor-page="1"]')?.hidden ? 'identity' : 'channels';
  if (scene === 'onboarding') return activePage()?.dataset.beat || 'questionnaire';
  return scene === 'ending' ? 'ending' : 'profile';
}
function setEditorVisible(visible) {
  $('#editor').hidden = !visible;
  document.body.dataset.editor = visible ? 'open' : 'closed';
  for (const el of document.querySelectorAll('.site-header, .journey, .site-footer')) el.inert = visible;
  if (visible) $('#editor').scrollTop = 0;
  syncMotion();
}
function showEditorPage(index) {
  document.querySelectorAll('.editor-page').forEach((page, i) => { page.hidden = i !== index; });
}
function fillEditorIdentity(data, ownSlug = '', existing = false) {
  for (const key of ['name','role','intro','interests','offer','seek','whatsapp','whatsappGreeting','email','instagram','linkedin','x','github']) {
    const field = $('#' + key);
    if (field) field.value = data[key] || (key === 'whatsappGreeting' ? example.whatsappGreeting : '');
  }
  if ($('#slug')) { $('#slug').value = ownSlug; $('#slug').readOnly = existing; }
}
function bind() {
  if ($('#slug') && editorIdentity({ viewed: profile, viewedSlug: slug, userUid: user?.uid, own: myProfile, ownSlug: mySlug, empty: example }).existing) $('#slug').readOnly = true;
  let editorTrigger;
  const openEditor = async event => {
    const source = event?.currentTarget?.closest('dialog');
    const trigger = source ? $('#edit') : event?.currentTarget || document.activeElement;
    if (configured && user && slug && profile.ownerUid !== user.uid) {
      try {
        await getOwnProfile();
        fillEditorIdentity(myProfile || example, mySlug, Boolean(myProfile));
      } catch { return toast('No pude cargar tu perfil. Revisa la conexión y vuelve a intentarlo.'); }
    }
    if (source && !source.open) return;
    editorTrigger = trigger;
    showEditorPage(0);
    setEditorVisible(true);
    arrive($('#editor'), trigger, !switching && !source);
    if (source) closePanel(source, () => { setStoryBeat('identity'); enterPage(); });
    else if (!switching) { setStoryBeat('identity'); enterPage(); }
  };
  bindStory($('#onboarding-form'), () => withTransition('TU IDENTIDAD TOMA FORMA', () => {
    $('#name').value = $('#onboard-name').value.trim();
    $('#role').value = $('#onboard-role').value.trim();
    $('#interests').value = $('#onboard-interests').value.trim();
    return openEditor();
  }, 'identity'));
  $('#home').onclick = e => { e.preventDefault(); if (!$('#editor').hidden) setEditorVisible(false); withTransition('VOLVIENDO AL INICIO', () => showScene(startsAtQuestionnaire && !slug ? 'onboarding' : 'profile'), 'return'); };
  $('#discover').onclick = discover;
  $('#match-back').onclick = () => withTransition('VOLVIENDO AL PERFIL', () => showScene('profile'), 'return');
  $('#match-message').onclick = () => { nextStepProposal = $('#proposed-step').value.trim(); withTransition('LLEVANDO LA CONVERSACIÓN', () => { showScene('encounter', false); $('#next-step').value = nextStepProposal; setQuestion(0); }, 'depart'); };
  $('#match-save').onclick = saveEncounter;
  $('#agent-plan')?.addEventListener('click', prepareAgentPlan);
  $('#agent-result')?.addEventListener('click', event => {
    if (event.target.closest('[data-use-step]')) { $('#proposed-step').value = event.target.closest('[data-use-step]').dataset.useStep; toast('Siguiente paso añadido. Puedes editarlo antes de proponer el encuentro.'); }
    if (event.target.closest('[data-use-message]')) { const draft = event.target.closest('[data-use-message]').dataset.useMessage; showMessage(draft); }
  });
  $('#quick-match-form').onsubmit = e => { e.preventDefault(); myProfile = { name: $('#quick-name').value.trim() || 'Tú', interests: $('#quick-interests').value.trim(), offer: $('#quick-offer').value.trim(), seek: $('#quick-seek').value.trim(), github: $('#quick-github').value.trim(), intro: '' }; closePanel($('#quick-match'), () => analyzeMatch(myProfile)); };
  $('#open-graph').onclick = openGraph;
  $('#graph-profile').onclick = openEditor;
  $('#graph-content').onclick = e => { const id = e.target.closest('[data-confirm]')?.dataset.confirm; if (id) confirmEncounter(id); };
  $('#edit').onclick = openEditor;
  $('#create-inline')?.addEventListener('click', openEditor);
  $('#reopen-claim')?.addEventListener('click', openClaim);
  $('#copy-nfc')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('#nfc-url').value); toast('Enlace de tu perfil copiado. Compártelo o grábalo en tu NFC.'); }
    catch { $('#nfc-url').select(); toast('Selecciona y copia el enlace manualmente.'); }
  });
  $('#open-station')?.addEventListener('click', openStation);
  $('#station-prepare').onclick = provisionTags;
  const printStation = kind => { document.body.dataset.stationPrint = kind; window.print(); };
  $('#station-print').onclick = () => printStation('private');
  $('#station-print-public').onclick = () => printStation('public');
  window.addEventListener('afterprint', () => { delete document.body.dataset.stationPrint; });
  $('#station-list').onclick = async event => {
    const code = event.target.closest('[data-copy-code]');
    if (code) {
      try { await navigator.clipboard.writeText(code.dataset.copyCode); toast('Código de activación copiado.'); }
      catch { toast('No pude copiar el código. Selecciónalo manualmente.'); }
    }
    const copy = event.target.closest('[data-copy-url]');
    if (copy) {
      try { await navigator.clipboard.writeText(copy.dataset.copyUrl); toast('Enlace copiado.'); }
      catch { toast('No pude copiar el enlace. Selecciónalo manualmente.'); }
    }
    const write = event.target.closest('[data-write-id]');
    if (write) writePreparedTag(write);
  };
  $('#claim-code').oninput = () => { claimCode = $('#claim-code').value.trim().toLowerCase().replace(/[^a-f0-9]/g, ''); };
  $('#claim-signin').onclick = async () => {
    try { await signInWithPopup(auth, new GoogleAuthProvider()); }
    catch (error) { $('#claim-status').textContent = `No se pudo iniciar sesión (${error.code || 'reintenta'}).`; }
  };
  $('#claim-create-profile').onclick = openEditor;
  $('#claim-activate').onclick = activateTag;
  $('#write-nfc')?.addEventListener('click', async () => {
    const button = $('#write-nfc'), help = $('#nfc-help');
    button.disabled = true; help.textContent = 'Acerca tu etiqueta NFC a la parte trasera del teléfono y acepta el permiso del navegador…';
    try {
      await new NDEFReader().write({ records: [{ recordType: 'url', data: $('#nfc-url').value }] });
      help.textContent = '¡Etiqueta grabada! Pruébala tocándola con otro teléfono.';
      toast('URL del perfil grabada en el NFC.');
    } catch (error) {
      help.textContent = error.name === 'NotAllowedError' ? 'El navegador no obtuvo permiso o la etiqueta ya no permite escritura. Revisa ambos y vuelve a intentar.' : error.name === 'NotSupportedError' ? 'Este teléfono o etiqueta no admite la escritura NDEF desde la web.' : error.name === 'NetworkError' ? 'Se perdió el contacto con la etiqueta. Acércala de nuevo y reintenta.' : `No se pudo grabar la etiqueta (${error.name || 'error'}). Puedes copiar la URL y pedir ayuda en el taller.`;
    } finally { button.disabled = false; }
  });
  const editor = $('#editor');
  $('#close').onclick = () => depart(editor, () => {
    setEditorVisible(false);
    setStoryBeat(currentBeat());
    if (editorTrigger?.isConnected && editorTrigger !== document.body) editorTrigger.focus({ preventScroll: true });
    else enterPage();
  });
  editor.onkeydown = event => {
    if (event.key === 'Escape' && !event.isComposing && !switching) $('#close').click();
  };
  $('#editor-next').onclick = () => withTransition('¿CÓMO TE ENCUENTRAN?', () => showEditorPage(1), 'channels');
  $('#editor-back').onclick = () => withTransition('VOLVIENDO A TU IDENTIDAD', () => showEditorPage(0), 'identity');
  if (configured) $('#signin').onclick = async () => {
    if (user) return;
    try { await signInWithPopup(auth, new GoogleAuthProvider()); }
    catch (e) { $('#profile-status').textContent = `No se pudo iniciar sesión: ${e.message}`; }
  };
  $('#signout').onclick = async () => { await signOut(auth); setEditorVisible(false); };
  $('#profile-form').onsubmit = saveProfile;
  $('#start').onclick = () => withTransition('ABRIENDO EL ENCUENTRO', () => { showScene('encounter', false); setQuestion(0); }, 'depart');
  $('#back').onclick = () => question === 0
    ? withTransition('VOLVIENDO AL PERFIL', () => showScene('profile'), 'return')
    : withTransition('REGRESANDO AL MOMENTO', () => setQuestion(question - 1), 'return');
  $('#next').onclick = () => {
    if (question === 0 && !$('#visitor').value.trim()) return fieldError($('#visitor'), 'Escribe tu nombre para continuar.');
    if (question < 2) withTransition(['¿DÓNDE FUE?', '¿QUÉ RECUERDAS?'][question], () => setQuestion(question + 1));
    else generate();
  };
  $('#simple').onclick = () => withTransition('UNIENDO LOS RECUERDOS', () => showMessage(textFallback($('#visitor').value.trim(), $('#where').value.trim() || 'DevFest', $('#detail').value.trim(), $('#next-step').value.trim())), 'compose');
  $('#photo').onchange = e => { photo = e.target.files[0] || null; $('#media-status').textContent = photo ? `Foto lista: ${photo.name}. Solo se compartirá si tú eliges hacerlo.` : 'La foto y el audio se quedan en tu teléfono hasta que elijas compartirlos.'; };
  $('#record').onclick = toggleRecord;
  $('#transcribe').onclick = transcribeMemory;
  $('#next-step').oninput = () => { nextStepProposal = $('#next-step').value.trim(); $('#proposed-step').value = nextStepProposal; };
  $('#proposed-step').oninput = () => { nextStepProposal = $('#proposed-step').value.trim(); $('#next-step').value = nextStepProposal; };
  $('#message').oninput = () => { message = $('#message').value; refreshChannels(); };
  $('#copy').onclick = async () => { try { await navigator.clipboard.writeText($('#message').value); await withTransition('EL VÍNCULO TOMA FORMA', () => showScene('ending'), 'union'); toast('Mensaje copiado.'); } catch { toast('Selecciona y copia el texto manualmente.'); } };
  $('#share').onclick = shareMedia;
  $('#edit-answers').onclick = () => withTransition('VOLVIENDO A LA HISTORIA', () => { showScene('encounter', false); setQuestion(2); }, 'return');
  $('#channels').addEventListener('click', e => { if (e.target.closest('a.channel-link')) withTransition('EL VÍNCULO TOMA FORMA', () => showScene('ending'), 'union'); });
  $('#review-message').onclick = () => withTransition('VOLVIENDO AL MENSAJE', () => showScene('message'), 'return');
  $('#restart').onclick = () => withTransition('UNA NUEVA HISTORIA', () => { showScene('profile'); }, 'return');
}
async function loadProfile() {
  if (!db) { profileLoaded = true; return; }
  let error = '';
  try {
    if (tagId) {
      if (!/^[a-f0-9]{16}$/.test(tagId)) throw new Error('invalid-tag');
      const tag = await tagRecord(db, tagId);
      if (!tag) { error = 'Esta etiqueta aún no fue preparada.'; claimId = tagId; }
      else if (tag.state === 'claimed' && tag.profileSlug) {
        slug = tag.profileSlug;
        history.replaceState(null, '', `/?p=${encodeURIComponent(slug)}`);
      } else { claimId = tagId; }
      tagId = '';
    }
    if (!slug) {
      if (claimId) profile = { ...example, name: '', role: '', intro: '', interests: '', offer: '', seek: '', whatsapp: '', email: '', instagram: '', linkedin: '', x: '', github: '' };
      render(); profileLoaded = true;
      if (error) toast(error);
      if (performance.now() > (reducedMotion.matches ? 250 : 2650)) endBoot();
      return;
    }
    const snapshot = await getDoc(doc(db, 'profiles', slug));
    if (snapshot.exists()) profile = snapshot.data();
    else { profile = example; error = 'Ese perfil aún no está publicado.'; }
  } catch { error = 'No se pudo cargar el perfil. Comprueba la conexión.'; }
  render();
  profileLoaded = true;
  if (error) toast(error);
  if (performance.now() > (reducedMotion.matches ? 250 : 2650)) endBoot();
}
async function saveProfile(e) {
  e.preventDefault();
  const status = $('#profile-status');
  function invalid(id, text) {
    const field = $('#' + id);
    if (field.closest('.editor-page').hidden) {
      showEditorPage(0);
      setStoryBeat('identity', .2);
      reveal(activePage());
    }
    status.textContent = '';
    fieldError(field, text);
  }
  if (configured && !user) {
    showEditorPage(0);
    setStoryBeat('identity', .2);
    $('#signin').focus();
    return toast('Inicia sesión con Google para publicar.');
  }
  const nextSlug = configured ? $('#slug').value.trim().toLowerCase() : '';
  if (configured && !/^[a-z0-9-]{3,32}$/.test(nextSlug)) return invalid('slug', 'Usa 3–32 letras minúsculas, números o guiones.');
  const data = Object.fromEntries(['name','role','intro','interests','offer','seek','whatsapp','whatsappGreeting','email','instagram','linkedin','x','github'].map(key => [key, $('#' + key).value.trim()]));
  if (!data.name || data.name.length > 80) return invalid('name', 'Escribe un nombre de hasta 80 caracteres.');
  if (data.whatsapp && !/^\d{8,20}$/.test(data.whatsapp)) return invalid('whatsapp', 'WhatsApp debe tener de 8 a 20 dígitos, incluido el código de país.');
  if (data.linkedin && !safeLinkedIn(data.linkedin)) return invalid('linkedin', 'Usa una URL https://linkedin.com/…');
  if (data.github && !/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(cleanHandle(data.github))) return invalid('github', 'Escribe un usuario público de GitHub válido.');
  if (!configured) {
    try { localStorage.setItem('devfest-nfc-preview', JSON.stringify(data)); }
    catch { return status.textContent = 'Este navegador no permite guardar la vista previa.'; }
    profile = data; scene = 'profile'; setEditorVisible(false); render(); toast('Vista previa guardada en este navegador. Configura Firebase antes de escribir la URL en tu NFC.');
    return;
  }
  try {
    status.textContent = 'Publicando…';
    await setDoc(doc(db, 'profiles', nextSlug), { ...data, ownerUid: user.uid });
    profile = { ...data, ownerUid: user.uid }; slug = nextSlug; scene = 'profile'; history.replaceState(null, '', `/?p=${encodeURIComponent(slug)}`);
    render(); setEditorVisible(false); $('#profile-title')?.focus({ preventScroll: true });
    toast('Perfil publicado. Ya puedes compartir su QR o grabar el enlace en tu NFC.');
  } catch (error) { status.textContent = `No se pudo publicar. Si la URL ya pertenece a alguien más, elige otra. (${error.code || error.message})`; }
}
async function toggleRecord() {
  if (recorder?.state === 'recording') { recorder.stop(); $('#record').textContent = '◉ Dictar recuerdo (20 s)'; return; }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast('Este navegador no permite grabar audio.');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = []; recorder = new MediaRecorder(stream);
    recorder.ondataavailable = e => chunks.push(e.data);
    recorder.onstop = () => { const type = recorder.mimeType || 'audio/webm'; audio = new File([new Blob(chunks, { type })], type.includes('mp4') ? 'recuerdo.mp4' : 'recuerdo.webm', { type }); stream.getTracks().forEach(t => t.stop()); $('#transcribe').hidden = !ai; $('#media-status').textContent = ai ? 'Recuerdo grabado. Pulsa Transcribir para enviar solo este audio a Gemini y revisa el texto.' : 'Recuerdo grabado en tu teléfono. Puedes escribirlo o compartir el audio manualmente.'; };
    recorder.start(); $('#record').textContent = '■ Detener grabación';
    setTimeout(() => { if (recorder?.state === 'recording') recorder.stop(); const button = $('#record'); if (button) button.textContent = '◉ Dictar recuerdo (20 s)'; }, 20000);
  } catch { toast('No se concedió acceso al micrófono.'); }
}
async function transcribeMemory() {
  if (!audio || !ai) return toast('Graba un recuerdo corto o escríbelo en el campo.');
  const mimeType = audio.type.split(';')[0];
  if (!['audio/webm','audio/mp4','audio/wav','audio/mpeg'].includes(mimeType) || audio.size > 5_000_000) return toast('Este audio no tiene un formato compatible o es demasiado grande. Escríbelo manualmente.');
  const button = $('#transcribe'); button.disabled = true;
  $('#media-status').textContent = 'Transcribiendo con Gemini…';
  try {
    const data = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.onerror = reject; reader.readAsDataURL(audio); });
    const model = getGenerativeModel(ai, { model: env.VITE_GEMINI_MODEL || 'gemini-3.5-flash-lite' });
    const result = await model.generateContent(['Transcribe literalmente en español esta nota de voz sobre lo que acabamos de hablar. Devuelve solo el texto escuchado, sin resumen, recomendaciones ni hechos añadidos.', { inlineData: { data, mimeType } }]);
    const transcript = result.response.text().trim();
    if (!transcript) throw new Error('sin texto');
    $('#detail').value = transcript.slice(0, 500);
    $('#media-status').textContent = 'Transcripción lista. Léela y corrige cualquier error antes de crear el mensaje. El audio no se guardó en Firestore.';
  } catch (error) { $('#media-status').textContent = `No se pudo transcribir (${error.code || error.message}). Puedes escribir tu recuerdo manualmente.`; }
  finally { button.disabled = false; }
}
async function generate() {
  const name = $('#visitor').value.trim(), where = $('#where').value.trim() || 'DevFest', detail = $('#detail').value.trim(), nextStep = $('#next-step').value.trim();
  if (!name) return toast('Escribe tu nombre para personalizar el mensaje.');
  if (!ai) return toast('Gemini aún no está configurado. Usa el mensaje sencillo mientras tanto.');
  const button = $('#next'); button.disabled = true;
  try {
    await withTransition('ESCRIBIENDO TU MENSAJE', async () => {
      const model = getGenerativeModel(ai, { model: env.VITE_GEMINI_MODEL || 'gemini-3.5-flash-lite' });
      const prompt = `Escribe SOLO un mensaje breve en español de México (máximo 75 palabras), cálido y específico, de ${name} para ${profile.name}. Se conocieron en ${where}. ${detail ? `Quien escribe recuerda que escuchó: ${detail}.` : ''} ${nextStep ? `Quien escribe propone como siguiente paso: ${nextStep}. Preséntalo como propuesta, nunca como acuerdo confirmado.` : ''} Contexto público de ${profile.name}: ${profile.role}; ${profile.intro}. Quien escribe es ${name}, la persona que escaneó el NFC. Invita a continuar una conversación concreta. No inventes hechos, promesas ni contactos. No incluyas datos privados adicionales ni enlaces. Tono humano, sin clichés de networking.`;
      const result = await model.generateContent(prompt);
      showMessage(result.response.text().trim());
    }, 'compose');
  } catch (e) { toast(`Gemini no respondió (${e.code || e.message}). Puedes usar el mensaje sencillo.`); }
  finally { button.disabled = false; }
}
function showMessage(value) { message = value; $('#message').value = value; refreshChannels(); showScene('message'); }
function refreshChannels() {
  const value = $('#message').value, links = [];
  if (profile.whatsapp) links.push(['WhatsApp', `https://wa.me/${profile.whatsapp}?text=${encodeURIComponent(value)}`]);
  if (profile.email) links.push(['Email', `mailto:${encodeURIComponent(profile.email)}?subject=${encodeURIComponent('Seguimos en contacto · DevFest')}&body=${encodeURIComponent(value)}`]);
  if (profile.instagram) links.push(['Instagram', `https://www.instagram.com/${encodeURIComponent(cleanHandle(profile.instagram))}/`]);
  if (safeLinkedIn(profile.linkedin)) links.push(['LinkedIn', safeLinkedIn(profile.linkedin)]);
  if (profile.x) links.push(['X', `https://x.com/${encodeURIComponent(cleanHandle(profile.x))}`]);
  $('#channels').innerHTML = links.length ? linkMarkup(links) : '<span class="help">La persona aún no configuró canales. Puedes copiar el mensaje.</span>';
}
async function shareMedia() {
  const files = [photo, audio].filter(Boolean);
  if (!files.length) return toast('Primero agrega una foto o un audio.');
  if (!navigator.canShare?.({ files }) || !navigator.share) return toast('Tu navegador no admite compartir archivos. Puedes usar la app de cámara o audio de tu teléfono.');
  try { await navigator.share({ files, title: `Encuentro en DevFest con ${profile.name}`, text: $('#message').value }); await withTransition('EL VÍNCULO TOMA FORMA', () => showScene('ending'), 'union'); }
  catch (e) { if (e.name !== 'AbortError') toast('No se pudo abrir el menú para compartir.'); }
}

async function getOwnProfile() {
  if (!user || !db) return null;
  const matches = await getDocs(query(collection(db, 'profiles'), where('ownerUid', '==', user.uid), limit(1)));
  if (matches.empty) { mySlug = ''; myProfile = null; return null; }
  const own = matches.docs[0];
  mySlug = own.id; myProfile = own.data();
  return myProfile;
}

function openClaim() {
  openPanel($('#claim-dialog'), $('#reopen-claim'));
  refreshClaimStatus();
}

async function refreshClaimStatus() {
  const status = $('#claim-status');
  if (!status || !claimId) return;
  if (!configured || !db) return status.textContent = 'La activación necesita la versión publicada con Firebase.';
  if (!/^[a-f0-9]{16}$/.test(claimId)) return status.textContent = 'Identificador de etiqueta inválido.';
  try {
    const tag = await tagRecord(db, claimId);
    if (!tag) return status.textContent = 'Esta etiqueta aún no fue preparada.';
    if (tag.state === 'claimed') return status.textContent = 'Esta etiqueta ya está vinculada a un perfil.';
    if (!user) return status.textContent = 'Entra con Google y crea tu perfil antes de vincular la etiqueta.';
    const profiles = await getDocs(query(collection(db, 'profiles'), where('ownerUid', '==', user.uid)));
    const select = $('#claim-profile');
    select.innerHTML = profiles.docs.map(item => `<option value="${esc(item.id)}">${esc(item.data().name)} · ${esc(item.id)}</option>`).join('') || '<option value="">Primero publica tu perfil</option>';
    select.disabled = profiles.empty;
    status.textContent = profiles.empty ? 'Publica tu perfil primero y vuelve aquí; el código de esta tarjeta seguirá disponible.' : `Elige tu perfil y comprueba que la tarjeta y el NFC tengan el mismo identificador: ${claimId}.`;
    $('#claim-activate').disabled = profiles.empty;
  } catch (error) { status.textContent = `No pude consultar la etiqueta (${error.code || 'reintenta'}).`; }
}

async function activateTag() {
  const status = $('#claim-status'), button = $('#claim-activate');
  claimCode = $('#claim-code').value.trim().toLowerCase().replace(/[^a-f0-9]/g, '');
  if (!user || !/^[a-f0-9]{16}$/.test(claimId) || !/^([a-f0-9]{12}|[a-f0-9]{32})$/.test(claimCode)) return status.textContent = 'Comprueba el identificador y escribe el código de la tarjeta (12 caracteres; las tarjetas antiguas tienen 32).';
  button.disabled = true; status.textContent = 'Vinculando tu perfil…';
  try {
    const selectedSlug = $('#claim-profile').value;
    if (!selectedSlug) return status.textContent = 'Primero publica tu perfil desde «Crear mi perfil».';
    await claimTag(db, claimId, claimCode, user.uid, selectedSlug);
    location.assign(`/?p=${encodeURIComponent(selectedSlug)}`);
  } catch (error) {
    status.textContent = `No se pudo vincular. Revisa el código, comprueba que la etiqueta siga disponible y reintenta (${error.code || 'error'}).`;
  } finally { button.disabled = false; }
}

async function openStation() {
  if (!user || !db) return toast('Entra con Google para preparar etiquetas.');
  openPanel($('#station-dialog'), $('#open-station'));
  await refreshStation();
}

async function refreshStation() {
  const target = $('#station-list');
  target.textContent = 'Cargando etiquetas preparadas…';
  try {
    const records = await issuedTags(db, user.uid);
    records.sort((a, b) => a.id.localeCompare(b.id));
    const cards = await Promise.all(records.map(async item => {
      const url = tagURL(item.id), activation = activationURL(item.id, item.code);
      const publicQR = await activationQR(url);
      const privateQR = item.code ? await activationQR(activation) : '';
      return `<article class="station-card"><h3>Señal ${esc(item.id)}</h3><p class="station-state">${item.state === 'claimed' ? 'Vinculada' : 'Lista para entregar'}</p><label class="editor-field"><span>URL pública para NFC o QR</span><input readonly value="${esc(url)}"></label><div class="editor-actions"><button class="secondary" type="button" data-copy-url="${esc(url)}">Copiar URL pública</button>${'NDEFReader' in window && window.isSecureContext ? `<button class="secondary" type="button" data-write-id="${esc(item.id)}">Grabar etiqueta</button>` : ''}</div><div class="public-tag-card"><strong>QR PÚBLICO · EQUIVALE AL TOQUE NFC</strong><img src="${publicQR}" alt="QR público de la señal ${esc(item.id)}"><p>Compártelo o imprímelo para quien no tenga NFC. Antes de vincularse abre el registro; después abre el perfil.</p><a class="secondary" href="${publicQR}" download="senal-${esc(item.id)}-publico.png">Descargar QR público</a></div><div class="activation-card"><p>QR PRIVADO DE ACTIVACIÓN · ${esc(item.id)}</p>${privateQR ? `<img src="${privateQR}" alt="QR privado de activación de la señal ${esc(item.id)}">` : ''}<p>Solo para quien recibe la señal: escanea, inicia sesión y vincula tu perfil.</p><p>Código: <strong>${esc(item.code.match(/.{1,4}/g)?.join("-") || "")}</strong></p><button class="secondary" type="button" data-copy-code="${esc(item.code)}">Copiar código</button><small>No publiques ni pegues este QR privado sobre la etiqueta o el QR público.</small></div></article>`;
    }));
    target.innerHTML = cards.join('') || '<p>Aún no hay etiquetas preparadas en esta cuenta.</p>';
    $('#station-status').textContent = `${records.length} etiqueta${records.length === 1 ? '' : 's'} preparada${records.length === 1 ? '' : 's'} en esta cuenta.`;
  } catch (error) { target.textContent = `No pude cargar el lote (${error.code || 'reintenta'}).`; }
}

async function provisionTags() {
  const count = Number($('#station-count').value), button = $('#station-prepare'), status = $('#station-status');
  if (!Number.isInteger(count) || count < 1 || count > 100) return status.textContent = 'Elige entre 1 y 100 etiquetas.';
  button.disabled = true;
  let created = 0;
  try {
    for (; created < count; created++) {
      await prepareTag(db, user.uid);
      status.textContent = `Preparadas ${created + 1} de ${count}…`;
    }
    await refreshStation();
    status.textContent = `${created} etiquetas nuevas. Imprime las tarjetas antes de entregar los NFC.`;
  } catch (error) {
    await refreshStation();
    status.textContent = `Se crearon ${created} de ${count}. Revisa la lista antes de volver a intentar (${error.code || 'error'}).`;
  } finally { button.disabled = false; }
}

async function writePreparedTag(button) {
  const status = $('#station-status');
  button.disabled = true; status.textContent = `Acerca al Android la etiqueta ${button.dataset.writeId}…`;
  try {
    await new NDEFReader().write({ records: [{ recordType: 'url', data: tagURL(button.dataset.writeId) }] });
    status.textContent = `Etiqueta ${button.dataset.writeId} grabada. Pruébala antes de entregar su tarjeta.`;
  } catch (error) { status.textContent = `No se pudo grabar (${error.name || 'error'}). La URL sigue disponible para copiar.`; }
  finally { button.disabled = false; }
}

async function discover() {
  if (matchBusy) return;
  if (user && configured) {
    try {
      const own = await getOwnProfile();
      if (own && slug && profile.ownerUid && user.uid !== profile.ownerUid && mySlug !== slug) return analyzeMatch(own);
    }
    catch { toast('No pude cargar tu perfil; puedes indicar tus intereses para esta conversación.'); }
  }
  const ownPage = user && user.uid === profile.ownerUid;
  const title = $('#quick-match h2');
  title.removeAttribute('aria-label');
  title.innerHTML = ownPage ? '¿Quién está <em>contigo?</em>' : '¿Qué te <em>mueve?</em>';
  $('#quick-match').querySelector('.muted').textContent = ownPage
    ? 'Este es tu perfil. Escribe el nombre y hasta dos intereses de la otra persona para encontrar un punto de partida real. Solo se envían a Gemini si eliges continuar.'
    : 'Tu señal rápida no se guarda en Firestore ni se comparte con la otra persona. Si eliges continuar, los datos que escribas y los repos públicos consultados se usan para pedir preguntas a Gemini; el usuario de GitHub se consulta en GitHub.';
  $('#quick-name').closest('label').querySelector('span').textContent = ownPage ? 'Nombre de la otra persona' : 'Tu nombre';
  $('#quick-interests').closest('label').querySelector('span').textContent = ownPage ? 'Dos intereses de la otra persona' : 'Tus dos intereses';
  $('#quick-github').closest('label').querySelector('span').textContent = ownPage ? 'GitHub público de la otra persona (opcional)' : 'Tu GitHub público (opcional)';
  openPanel($('#quick-match'), $('#discover'));
}

async function analyzeMatch(mine) {
  matchBusy = true;
  showScene('match');
  const output = $('#match-results');
  output.textContent = 'Buscando puntos de encuentro…';
  $('#match-save').hidden = !configured || !slug || !profile.ownerUid || !user || user.uid === profile.ownerUid || !mine.ownerUid;
  try {
    const sameGithub = Boolean(mine.github && profile.github && cleanHandle(mine.github).toLowerCase() === cleanHandle(profile.github).toLowerCase());
    const [myRepos, theirRepos] = await Promise.all([sameGithub ? [] : publicGithub(mine.github), publicGithub(profile.github)]);
    matchEvidence = commonGround(mine, profile, myRepos, theirRepos);
    const hints = matchEvidence.common.length
      ? `<p class="match-kicker">TEMAS Y TECNOLOGÍAS EN COMÚN</p>${matchEvidence.common.map(topic => `<span class="match-chip">✳ ${esc(topic)}</span>`).join('')}`
      : `<p class="match-kicker">UN PUENTE ENTRE IDEAS</p><p>${matchEvidence.bridge.length === 2 ? `${esc(mine.name)}: ${esc(matchEvidence.bridge[0])} · ${esc(profile.name)}: ${esc(matchEvidence.bridge[1])}` : 'Todavía no hay intereses suficientes para afirmar una coincidencia. Una pregunta genuina puede abrir la conversación.'}</p>`;
    const repos = [...myRepos.map(repo => ({ ...repo, person: mine.name })), ...theirRepos.map(repo => ({ ...repo, person: profile.name }))].slice(0, 4);
    const searches = [mine, profile].map(person => `<p class="match-kicker">${esc(person.name)}</p>${publicSearchLinks(person)}`).join('');
    const intentions = [mine.offer && `${esc(mine.name)} puede compartir: ${esc(mine.offer)}`, mine.seek && `${esc(mine.name)} quiere aprender: ${esc(mine.seek)}`, profile.offer && `${esc(profile.name)} puede compartir: ${esc(profile.offer)}`, profile.seek && `${esc(profile.name)} quiere aprender: ${esc(profile.seek)}`].filter(Boolean);
    const twoTopics = person => (person.interests || '').split(/[,;\n]/).map(s => s.trim()).filter(Boolean).slice(0, 2).join(' · ') || 'sin intereses escritos';
    output.innerHTML = `<div class="affinity-card">${hints}<p class="match-kicker">DOS INTERESES POR PERSONA</p><p>${esc(mine.name)}: ${esc(twoTopics(mine))}<br>${esc(profile.name)}: ${esc(twoTopics(profile))}</p>${intentions.length ? `<p class="match-kicker">PUEDO COMPARTIR / QUIERO APRENDER</p><p>${intentions.join('<br>')}</p>` : ''}${sameGithub ? '<small class="help">Ambas señales contienen el mismo usuario de GitHub; verifica que sean dos personas distintas.</small>' : ''}${repos.length ? `<p class="match-kicker">GITHUB PÚBLICO</p>${repos.map(repo => `<a href="${esc(repo.url)}" target="_blank" rel="noopener noreferrer">${esc(repo.person)} · ${esc(repo.name)}${repo.language ? ` (${esc(repo.language)})` : ''}</a>`).join('')}` : ''}<p class="match-kicker">EXPLORAR MÁS EN GOOGLE</p>${searches}<small class="help">Abre resultados públicos de cada persona y verifica su identidad. Google no entrega estos resultados automáticamente a Gemini en esta versión.</small><details class="public-clues"><summary>¿Encontraron algo de ambos en Google?</summary><p>Copien un titular y su enlace de cada persona. Ustedes verifican las fuentes antes de usarlas.</p>${verifiedPublicClue(mine,'mine-clue')}${verifiedPublicClue(profile,'their-clue')}<button id="apply-clues" class="secondary" type="button">Crear preguntas con estas pistas</button><p id="chosen-clues" class="help"></p></details></div><div class="affinity-card"><p class="match-kicker">PREGUNTAS PARA SEGUIR PLATICANDO</p><p id="question-loading">Gemini está preparando dos posibilidades…</p><div id="match-questions"></div></div>`;
    $('#apply-clues').onclick = async () => {
      if (matchBusy) return toast('Espera a que terminen las primeras preguntas.');
      const clues = [['mine-clue',mine],['their-clue',profile]].map(([id,person]) => ({ name: person.name, title: $(`#${id}-title`).value.trim().slice(0,140), url: $(`#${id}-url`).value.trim().slice(0,500) }));
      if (clues.some(clue => !clue.title || !clue.url)) return toast('Añade un titular y su enlace para cada persona.');
      if (clues.some(clue => { try { return new URL(clue.url).protocol !== 'https:'; } catch { return true; } })) return toast('Usa enlaces https válidos para las dos pistas.');
      matchEvidence.publicClues = clues;
      $('#match-questions').textContent = 'Buscando preguntas basadas en las dos pistas…';
      const questions = await conversationIdeas(ai, env.VITE_GEMINI_MODEL || 'gemini-3.5-flash-lite', mine, profile, matchEvidence);
      $('#match-questions').innerHTML = questions.map((question, i) => `<p class="conversation-starter"><span>0${i+1}</span> ${esc(question)}</p>`).join('');
      $('#chosen-clues').innerHTML = `Fuentes elegidas: ${clues.map(clue => `<a href="${esc(clue.url)}" target="_blank" rel="noopener noreferrer">${esc(clue.name)} · ${esc(clue.title)}</a>`).join(' · ')}`;
    };
    matchQuestions = await conversationIdeas(ai, env.VITE_GEMINI_MODEL || 'gemini-3.5-flash-lite', mine, profile, matchEvidence);
    $('#question-loading')?.remove();
    const target = $('#match-questions');
    if (target) target.innerHTML = matchQuestions.map((question, i) => `<p class="conversation-starter"><span>0${i+1}</span> ${esc(question)}</p>`).join('');
  } catch { output.textContent = 'No pudimos completar el análisis. Prueba con los intereses que compartieron.'; }
  finally { matchBusy = false; }
}

async function prepareAgentPlan() {
  if (!user || !slug || !profile.ownerUid || user.uid === profile.ownerUid) return toast('Entra con Google y abre el perfil de otra persona.');
  const button = $('#agent-plan'), result = $('#agent-result');
  button.disabled = true; result.textContent = 'Preparando una propuesta basada en lo que compartieron…';
  try {
    if (!(await getOwnProfile())) return result.textContent = 'Publica tu propio perfil para usar el agente.';
    const token = await user.getIdToken();
    const appCheckToken = appCheck ? (await getAppCheckToken(appCheck)).token : '';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 18000);
    let response;
    try {
      response = await fetch(`${env.VITE_AGENT_API_URL.replace(/\/$/, '')}/api/agent/plan`, {
        method: 'POST', signal: controller.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(appCheckToken ? { 'X-Firebase-AppCheck': appCheckToken } : {}) },
        body: JSON.stringify({ mySlug, theirSlug: slug, memory: $('#agent-memory').value.trim(), includeGithub: $('#agent-github').checked })
      });
    } finally { clearTimeout(timeout); }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const plan = await response.json();
    if (!plan.nextStep || !plan.message) throw new Error('respuesta incompleta');
    result.innerHTML = `<p class="match-kicker">PROPUESTA PARA REVISAR · ${plan.source === 'gemini' ? 'GEMINI' : 'RESPALDO LOCAL'}</p><p><strong>Para seguir platicando:</strong> ${esc(plan.question)}</p><p><strong>Un siguiente paso:</strong> ${esc(plan.nextStep)}</p><p><strong>Borrador:</strong> ${esc(plan.message)}</p><small class="help">${esc(plan.why || '')} Nadie recibirá nada hasta que tú decidas compartirlo.</small><div class="editor-actions"><button type="button" class="secondary" data-use-step="${esc(plan.nextStep)}">Usar siguiente paso</button><button type="button" class="secondary" data-use-message="${esc(plan.message)}">Editar mensaje</button></div>`;
  } catch (error) { result.textContent = `El agente no está disponible (${error.name === 'AbortError' ? 'tiempo agotado' : error.message}). Puedes escribir el siguiente paso tú.`; }
  finally { button.disabled = false; }
}

async function saveEncounter() {
  if (!configured || !slug || !profile.ownerUid) return toast('Esta es una demo. Publica un perfil para confirmar encuentros.');
  if (!user) {
    toast('Entra con Google y publica tu perfil para que ambas personas puedan confirmar el encuentro.');
    return;
  }
  try {
    if (!(await getOwnProfile())) return toast('Publica tu propio perfil NFC antes de guardar encuentros en la constelación.');
    if (user.uid === profile.ownerUid) return toast('Abre el perfil NFC de otra persona para crear un encuentro.');
    const id = `${user.uid}_${profile.ownerUid}`;
    await setDoc(doc(db, 'connections', id), {
      fromUid: user.uid, toUid: profile.ownerUid, participants: [user.uid, profile.ownerUid],
      fromSlug: mySlug, toSlug: slug, fromName: myProfile.name, toName: profile.name, nextStep: $('#proposed-step').value.trim(),
      eventId: 'devfest-2026', status: 'pending', createdAt: serverTimestamp()
    });
    $('#match-save').disabled = true;
    toast(`Encuentro propuesto a ${profile.name}. Aparecerá en ambas constelaciones cuando lo confirme.`);
  } catch (error) { toast(`No se pudo guardar el encuentro (${error.code || 'revisa la conexión'}).`); }
}

async function openGraph() {
  openPanel($('#graph-dialog'), $('#open-graph'));
  const target = $('#graph-content'); target.textContent = 'Cargando constelación…';
  if (!user) {
    target.innerHTML = '<canvas class="orbit" aria-hidden="true"></canvas>';
    drawOrbit(target.firstElementChild);
    return;
  }
  try {
    const docs = await getDocs(query(collection(db, 'connections'), where('participants', 'array-contains', user.uid)));
    const items = docs.docs.map(item => ({ id: item.id, ...item.data() }));
    const confirmed = items.filter(item => item.status === 'confirmed');
    const pending = items.filter(item => item.status === 'pending');
    const centerX = 170, centerY = 140, radius = 95;
    const nodes = confirmed.slice(0, 16).map((item, i) => ({ x: centerX + Math.cos(i * 2 * Math.PI / Math.max(confirmed.length, 1)) * radius, y: centerY + Math.sin(i * 2 * Math.PI / Math.max(confirmed.length, 1)) * radius, name: item.fromUid === user.uid ? item.toName : item.fromName }));
    target.innerHTML = `<svg class="constellation" viewBox="0 0 340 280" role="img" aria-label="Tu grafo privado con ${confirmed.length} conexiones confirmadas"><circle cx="${centerX}" cy="${centerY}" r="22" class="graph-self"/>${nodes.map(node => `<line x1="${centerX}" y1="${centerY}" x2="${node.x}" y2="${node.y}" class="graph-line"/><circle cx="${node.x}" cy="${node.y}" r="13" class="graph-node"/><text x="${node.x}" y="${node.y+28}" text-anchor="middle">${esc(node.name.slice(0, 16))}</text>`).join('')}<text x="${centerX}" y="${centerY+5}" text-anchor="middle" class="graph-star">✳</text></svg><p>${confirmed.length} encuentro${confirmed.length === 1 ? '' : 's'} confirmado${confirmed.length === 1 ? '' : 's'}</p>${confirmed.length ? `<h3>Después de la charla</h3>${confirmed.map(item => { const name = item.fromUid === user.uid ? item.toName : item.fromName; return `<div class="pending-connection"><span>${esc(name)}${item.nextStep ? ` · ${esc(item.nextStep)}` : ''}</span><a href="${esc(calendarFollowup(name))}" target="_blank" rel="noopener noreferrer">Recordar mañana en Google Calendar ↗</a></div>`; }).join('')}` : ''}${pending.length ? `<h3>Por confirmar</h3>${pending.map(item => `<div class="pending-connection"><span>${esc(item.fromUid === user.uid ? item.toName : item.fromName)} · DevFest${item.nextStep ? ` · Propone: ${esc(item.nextStep)}` : ''}</span>${item.toUid === user.uid ? `<button type="button" class="secondary" data-confirm="${esc(item.id)}">Confirmar encuentro</button>` : '<small>Esperando a la otra persona</small>'}</div>`).join('')}` : ''}<small class="help">Solo ves tus conexiones. Una solicitud pendiente no aparece como línea. El recordatorio se crea solo si tú lo guardas en Calendar.</small>`;
    if (!confirmed.length) {
      const orbit = document.createElement('canvas');
      orbit.className = 'orbit empty';
      orbit.setAttribute('aria-hidden','true');
      target.querySelector('svg').replaceWith(orbit);
      drawOrbit(orbit);
    }
  } catch (error) { target.textContent = `No se pudo cargar la constelación (${error.code || 'revisa la conexión'}).`; }
}

async function confirmEncounter(id) {
  try {
    await updateDoc(doc(db, 'connections', id), { status: 'confirmed', confirmedAt: serverTimestamp() });
    if ($('#graph-dialog').open) await openGraph();
  } catch (error) { toast(`No se pudo confirmar (${error.code || 'revisa la conexión'}).`); }
}

render();
loadProfile();
