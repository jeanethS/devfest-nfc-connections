import { createServer } from 'node:http';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getAppCheck } from 'firebase-admin/app-check';
import { getFirestore } from 'firebase-admin/firestore';
import { evidence, generatePlan, publicRepositories } from './agent.js';

// Cloud Run may run in a different project from the Firebase web app.
// Explicitly target the project that issued ID/App Check tokens and owns Firestore.
const firebaseProjectId = process.env.FIREBASE_PROJECT_ID;
if (!firebaseProjectId) throw new Error('FIREBASE_PROJECT_ID is required');
const credential = applicationDefault();
initializeApp({ credential, projectId: firebaseProjectId });
const db = getFirestore();
const allowedOrigin = process.env.ALLOWED_ORIGIN || 'https://devfest-nfc-jeaneth-2026-1207.web.app';
const requestsByUser = new Map();
const slugValid = value => typeof value === 'string' && /^[a-z0-9-]{3,32}$/.test(value);
const send = (res, code, data) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': allowedOrigin, Vary: 'Origin' }); res.end(JSON.stringify(data)); };

createServer(async (req, res) => {
  if (req.url === '/health') return send(res, 200, { ok: true });
  if (req.headers.origin && req.headers.origin !== allowedOrigin) return send(res, 403, { error: 'Origen no permitido' });
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': allowedOrigin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Firebase-AppCheck', 'Access-Control-Max-Age': '3600' }); return res.end(); }
  if (req.url !== '/api/agent/plan' || req.method !== 'POST') return send(res, 404, { error: 'Ruta desconocida' });
  try {
    const bearer = req.headers.authorization?.match(/^Bearer (.+)$/);
    if (!bearer) return send(res, 401, { error: 'Inicia sesión con Google' });
    const identity = await getAuth().verifyIdToken(bearer[1]);
    const now = Date.now();
    const recent = (requestsByUser.get(identity.uid) || []).filter(time => now - time < 60_000);
    if (recent.length >= 3) return send(res, 429, { error: 'Espera un minuto antes de generar otra propuesta' });
    requestsByUser.set(identity.uid, [...recent, now]);
    if (process.env.REQUIRE_APPCHECK === 'true') {
      if (!req.headers['x-firebase-appcheck']) return send(res, 401, { error: 'App Check requerido' });
      await getAppCheck().verifyToken(req.headers['x-firebase-appcheck']);
    }
    let input = '';
    for await (const chunk of req) { input += chunk; if (input.length > 4000) return send(res, 413, { error: 'Solicitud demasiado larga' }); }
    const { mySlug, theirSlug, memory, includeGithub } = JSON.parse(input);
    if (!slugValid(mySlug) || !slugValid(theirSlug) || mySlug === theirSlug || typeof memory !== 'string' || memory.length > 500 || typeof includeGithub !== 'boolean') return send(res, 400, { error: 'Datos inválidos' });
    const [myDoc, theirDoc] = await Promise.all([db.doc(`profiles/${mySlug}`).get(), db.doc(`profiles/${theirSlug}`).get()]);
    if (!myDoc.exists || !theirDoc.exists || myDoc.get('ownerUid') !== identity.uid || theirDoc.get('ownerUid') === identity.uid) return send(res, 403, { error: 'Publica tu perfil y abre el de otra persona' });
    const mine = myDoc.data(), theirs = theirDoc.data();
    const details = evidence(mine, theirs);
    const plan = await generatePlan({ mine, theirs, memory, details, cloudProject: process.env.GOOGLE_CLOUD_PROJECT, accessToken: async () => (await credential.getAccessToken()).access_token, key: process.env.GEMINI_API_KEY, allowGithub: includeGithub, lookupGithub: publicRepositories });
    send(res, 200, { ...plan, evidence: { shared: details.shared, bridge: details.bridge, githubUsed: details.repositories.length > 0 } });
  } catch (error) { send(res, error.code?.startsWith('auth/') ? 401 : 500, { error: 'No pudimos preparar el seguimiento. Puedes escribirlo tú.' }); }
}).listen(Number(process.env.PORT || 8080), '0.0.0.0');
