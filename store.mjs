const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
const REPO_OWNER = process.env.GITHUB_REPO_OWNER;
const REPO_NAME = process.env.GITHUB_REPO_NAME;
const API_URL = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/data`;

async function getFile(path) {
  const res = await fetch(`${API_URL}/${path}?t=${Date.now()}`, {
    headers: { Authorization: `Bearer ${GITHUB_TOKEN}` }
  });
  if (res.status === 404) return { data: [], sha: null };
  const json = await res.json();
  const content = Buffer.from(json.content, 'base64').toString('utf-8');
  return { data: JSON.parse(content), sha: json.sha };
}

async function updateFile(path, data, sha, message) {
  const content = Buffer.from(JSON.stringify(data, null, 2)).toString('base64');
  const body = { message, content, sha };
  const res = await fetch(`${API_URL}/${path}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${GITHUB_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!res.ok) console.error('GitHub Update Error:', await res.text());
}

export const store = {
  getUsers: async () => (await getFile('users.json')).data,
  saveUsers: async (users) => { const { sha } = await getFile('users.json'); await updateFile('users.json', users, sha, 'Update users'); },
  getPending: async () => (await getFile('pending.json')).data,
  savePending: async (pending) => { const { sha } = await getFile('pending.json'); await updateFile('pending.json', pending, sha, 'Update pending'); },
  getHistory: async (phone) => { const safe = phone.replace(/[^a-zA-Z0-9]/g, '_'); return (await getFile(`history_${safe}.json`)).data; },
  saveHistory: async (phone, hist) => { const safe = phone.replace(/[^a-zA-Z0-9]/g, '_'); const { sha } = await getFile(`history_${safe}.json`); await updateFile(`history_${safe}.json`, hist, sha, `Update history`); },
  getMultipliers: async () => (await getFile('multipliers.json')).data,
  saveMultipliers: async (m) => { const { sha } = await getFile('multipliers.json'); await updateFile('multipliers.json', m, sha, 'Update multipliers'); }
};