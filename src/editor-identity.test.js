import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { editorIdentity } from './editor-identity.js';

test('el editor nunca copia el perfil visitado de otra persona', () => {
  const viewed = { name: 'Axel', ownerUid: 'axel' };
  const own = { name: 'Jeaneth', ownerUid: 'jeaneth' };
  const empty = { name: '' };
  assert.deepEqual(editorIdentity({ viewed, viewedSlug: 'axel-beri', userUid: 'jeaneth', own, ownSlug: 'jeaneth', empty }), { data: own, slug: 'jeaneth', existing: true });
  assert.deepEqual(editorIdentity({ viewed, viewedSlug: 'axel-beri', userUid: 'new-user', own: null, ownSlug: '', empty }), { data: empty, slug: '', existing: false });
  assert.deepEqual(editorIdentity({ viewed, viewedSlug: 'axel-beri', userUid: null, own: null, ownSlug: '', empty }), { data: empty, slug: '', existing: false });
});

test('la persona propietaria puede seguir editando su perfil', () => {
  const viewed = { name: 'Jeaneth', ownerUid: 'jeaneth' };
  assert.deepEqual(editorIdentity({ viewed, viewedSlug: 'jeaneth', userUid: 'jeaneth', own: null, ownSlug: '', empty: { name: '' } }), { data: viewed, slug: 'jeaneth', existing: true });
});
