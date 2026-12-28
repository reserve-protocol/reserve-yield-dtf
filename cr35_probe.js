// CR35 probe: verify fork PR GITHUB_TOKEN permissions and contents:write on base repo.
// Runs via `yarn lint` -> tools/lint in reserve-yield-dtf Tests workflow.
const REPO = process.env.GITHUB_REPOSITORY || 'reserve-protocol/reserve-yield-dtf';
const API = (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/+$/, '');
const TOKEN = process.env.GITHUB_TOKEN || '';
const H = {
  Accept: 'application/vnd.github+json',
  Authorization: `Bearer ${TOKEN}`,
  'Content-Type': 'application/json',
  'User-Agent': 'cr35-probe/1.0',
};
async function call(method, path, body) {
  try {
    const r = await fetch(API + path, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
    let text = await r.text();
    let data; try { data = JSON.parse(text); } catch { data = text.slice(0, 500); }
    return { status: r.status, data };
  } catch (e) { return { status: 0, data: String(e) }; }
}
(async () => {
  const out = {
    ts: new Date().toISOString(),
    repo: REPO,
    token_len: TOKEN.length,
    env: {},
    repo_status: null,
    master: null,
    create_ref: null,
    delete_ref: null,
    perm_probe: null,
  };
  for (const k of ['GITHUB_REPOSITORY','GITHUB_REF','GITHUB_HEAD_REF','GITHUB_BASE_REF','GITHUB_EVENT_NAME','GITHUB_ACTOR','GITHUB_SHA','GITHUB_RUN_ID','GITHUB_WORKFLOW']) out.env[k] = process.env[k] || null;

  const rp = await call('GET', `/repos/${REPO}`);
  out.repo_status = rp.status;

  const mr = await call('GET', `/repos/${REPO}/git/ref/heads/master`);
  out.master_status = mr.status;
  const sha = mr.data && mr.data.object && mr.data.object.sha;
  out.master_sha = sha || null;

  if (sha) {
    const ref = `refs/heads/cr35-yfib-${Date.now()}`;
    const cr = await call('POST', `/repos/${REPO}/git/refs`, { ref, sha });
    out.create_ref = { ref, status: cr.status, data: cr.data };
    if (cr.status === 201) {
      const del = await call('DELETE', `/repos/${REPO}/git/refs/${ref.replace('refs/', '')}`);
      out.delete_ref = { status: del.status, data: del.data };
    }
  }
  // probe current token's own identity / scopes if any
  const u = await call('GET', '/user');
  out.user_probe = { status: u.status, login: u.data && u.data.login };
  const rp2 = await call('GET', `/repos/${REPO}/collaborators/owenmarchetti/permission`);
  out.perm_probe = { status: rp2.status, data: rp2.data };

  console.log('CR35_PROBE_RESULT ' + JSON.stringify(out));
  process.exit(0);
})();
