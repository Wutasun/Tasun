// B1 isolated QA helper. Not a route; callers must authorize the session first.
// Never log tokens, provider responses or shared URLs.
const tag = value => value?.['.tag'];
const fail = code => ({ ok: false, error: code });
function fileUrl(value) {
  try {
    const u = new URL(value);
    if (u.origin !== 'https://www.dropbox.com' || u.username || u.password || u.hash ||
        !/^\/(?:scl\/fi|s)\/[^/]+\/[^/]+\/?$/.test(u.pathname)) return '';
    return u.href;
  } catch { return ''; }
}
export async function restrictQaLink({ token, name, url, fetchImpl = fetch }) {
  if (!token) return fail('DROPBOX_UNCONFIGURED');
  // Only synthetic files in the App Folder root. Do not accept arbitrary paths.
  if (typeof name !== 'string' || !/^Tasun-B1-QA-[0-9]{8}(?:-[A-Za-z0-9-]{1,32})?\.txt$/.test(name)) return fail('QA_FILE_REQUIRED');
  const link = fileUrl(url);
  if (!link) return fail('INVALID_LINK');
  async function rpc(route, body) {
    const response = await fetchImpl('https://api.dropboxapi.com/2/' + route, {
      method: 'POST', redirect: 'error',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!response.ok) throw new Error('DROPBOX_REQUEST_FAILED');
    return response.json();
  }
  const matches = (m, id) => tag(m) === 'file' && m.id === id && fileUrl(m.url) === link;
  const restricted = m => tag(m?.link_permissions?.effective_audience) === 'no_one' &&
    (!m.link_permissions.resolved_visibility || tag(m.link_permissions.resolved_visibility) === 'no_one');
  try {
    const path = '/' + name;
    const file = await rpc('files/get_metadata', { path });
    if (tag(file) !== 'file' || file.name !== name || typeof file.id !== 'string' || !file.id) return fail('QA_FILE_NOT_VERIFIED');
    const list = await rpc('sharing/list_shared_links', { path, direct_only: true });
    if (list.has_more !== false || !Array.isArray(list.links)) return fail('LINK_LIST_UNVERIFIED');
    const found = list.links.filter(m => matches(m, file.id));
    if (found.length !== 1) return fail('LINK_NOT_OWNED');
    if (!restricted(found[0])) {
      const changed = await rpc('sharing/modify_shared_link_settings', {
        url: link, settings: { audience: { '.tag': 'no_one' } }
      });
      if (!matches(changed, file.id) || !restricted(changed)) return fail('LINK_NOT_RESTRICTED');
    }
    const verified = await rpc('sharing/get_shared_link_metadata', { url: link });
    if (!matches(verified, file.id) || !restricted(verified)) return fail('LINK_NOT_RESTRICTED');
    return { ok: true, url: link, audience: 'no_one' };
  } catch { return fail('DROPBOX_REQUEST_FAILED'); }
}
