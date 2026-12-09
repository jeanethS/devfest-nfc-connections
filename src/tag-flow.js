import { collection, doc, getDoc, getDocs, query, where, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import QRCode from 'qrcode';

const randomHex = bytes => {
  const values = crypto.getRandomValues(new Uint8Array(bytes));
  return [...values].map(value => value.toString(16).padStart(2, '0')).join('');
};

export const tagURL = id => `${location.origin}/?t=${encodeURIComponent(id)}`;
export const activationURL = (id, code) => `${location.origin}/?claim=${encodeURIComponent(id)}#code=${encodeURIComponent(code)}`;
export const activationQR = url => QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 2, width: 220 });

export async function prepareTag(db, uid) {
  const id = randomHex(8);
  // 48 random bits for cards that are quick to type. Existing 32-character codes remain valid.
  const code = randomHex(6);
  const batch = writeBatch(db);
  batch.set(doc(db, 'nfcTags', id), {
    issuerUid: uid, state: 'ready', ownerUid: '', profileSlug: '', createdAt: serverTimestamp()
  });
  batch.set(doc(db, 'nfcCodes', id), { issuerUid: uid, code, createdAt: serverTimestamp() });
  await batch.commit();
  return { id, code, state: 'ready' };
}

export async function issuedTags(db, uid) {
  const snapshot = await getDocs(query(collection(db, 'nfcTags'), where('issuerUid', '==', uid)));
  return Promise.all(snapshot.docs.map(async item => {
    const secret = await getDoc(doc(db, 'nfcCodes', item.id));
    return { id: item.id, ...item.data(), code: secret.data()?.code || '' };
  }));
}

export async function tagRecord(db, id) {
  const snapshot = await getDoc(doc(db, 'nfcTags', id));
  return snapshot.exists() ? snapshot.data() : null;
}

export function claimTag(db, id, code, uid, profileSlug) {
  return updateDoc(doc(db, 'nfcTags', id), {
    state: 'claimed', ownerUid: uid, profileSlug,
    claimProof: code, claimedAt: serverTimestamp()
  });
}
