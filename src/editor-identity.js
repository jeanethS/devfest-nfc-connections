export function editorIdentity({ viewed, viewedSlug, userUid, own, ownSlug, empty }) {
  if (viewedSlug && userUid && viewed.ownerUid === userUid) {
    return { data: viewed, slug: viewedSlug, existing: true };
  }
  if (userUid && own?.ownerUid === userUid) {
    return { data: own, slug: ownSlug, existing: true };
  }
  return { data: viewedSlug ? empty : viewed, slug: '', existing: false };
}
