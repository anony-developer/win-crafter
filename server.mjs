import express from 'express';
import cors from 'cors';
import { store } from './store.mjs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- HELPER: Get Pakistan Time ---
function getPKT() {
  return new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi' });
}

// --- AUTH ---
app.post('/api/signup', async (req, res) => {
  const { fullname, country, phone, email, password } = req.body;
  const users = await store.getUsers();
  if (users.find(u => u.phone === phone || u.email === email)) return res.status(400).json({ error: 'User already exists' });
  const newUser = { fullname, country, phone, email, password, balance: 0 };
  users.push(newUser);
  await store.saveUsers(users);
  res.json({ success: true, user: newUser });
});

app.post('/api/login', async (req, res) => {
  const { identifier, password } = req.body;
  const users = await store.getUsers();
  const user = users.find(u => (u.phone === identifier || u.email === identifier) && u.password === password);
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });
  res.json({ success: true, user });
});

app.get('/api/history/:phone', async (req, res) => res.json(await store.getHistory(req.params.phone)));
app.get('/api/multipliers', async (req, res) => res.json(await store.getMultipliers()));
app.post('/api/multipliers', async (req, res) => { await store.saveMultipliers(req.body.slice(0, 20)); res.json({ success: true }); });

// --- REQUESTS (Deposit/Withdraw) ---
app.post('/api/request', async (req, res) => {
  const { type, phone, amount, bonus } = req.body;
  const pending = await store.getPending();
  const id = type + '_' + Date.now();
  const pktTime = getPKT(); // Get Pakistan Time

  pending.push({ id, type, phone, amount, bonus, createdAt: pktTime });
  await store.savePending(pending);
  
  const hist = await store.getHistory(phone);
  hist.unshift({ type, description: `${type} pending`, detail: `$${amount}`, amount, time: pktTime });
  await store.saveHistory(phone, hist);
  
  res.json({ success: true });
});

// --- BET (ALWAYS LOSE) ---
app.post('/api/bet', async (req, res) => {
  const { phone, amount } = req.body;
  const users = await store.getUsers();
  const idx = users.findIndex(u => u.phone === phone);
  if (idx === -1 || users[idx].balance < amount) return res.status(400).json({ error: 'Insufficient funds' });
  
  users[idx].balance -= amount;
  await store.saveUsers(users);

  const pktTime = getPKT(); // Get Pakistan Time

  const hist = await store.getHistory(phone);
  hist.unshift({ type: 'bet', description: `Aviator LOST`, detail: `Stake lost: $${amount}`, amount, win: false, time: pktTime });
  await store.saveHistory(phone, hist);
  
  res.json({ success: true, newBalance: users[idx].balance });
});

// --- ADMIN ---
app.get('/api/admin/pending', async (req, res) => res.json(await store.getPending()));
app.get('/api/admin/users', async (req, res) => res.json(await store.getUsers()));

app.post('/api/admin/approve', async (req, res) => {
  const { id } = req.body;
  let pending = await store.getPending();
  const reqItem = pending.find(p => p.id === id);
  if (!reqItem) return res.status(404).json({ error: 'Not found' });

  const users = await store.getUsers();
  const idx = users.findIndex(u => u.phone === reqItem.phone);
  
  if (reqItem.type === 'deposit') users[idx].balance += (reqItem.amount + reqItem.bonus);
  else if (reqItem.type === 'withdraw' && users[idx].balance >= reqItem.amount) users[idx].balance -= reqItem.amount;
  await store.saveUsers(users);

  const hist = await store.getHistory(reqItem.phone);
  const hIdx = hist.findIndex(h => h.description.includes('pending') && h.amount === reqItem.amount);
  if (hIdx !== -1) { 
    hist[hIdx].description = `${reqItem.type} approved`; 
    await store.saveHistory(reqItem.phone, hist); 
  }

  await store.savePending(pending.filter(p => p.id !== id));
  res.json({ success: true });
});

app.post('/api/admin/reject', async (req, res) => {
  const { id } = req.body;
  let pending = await store.getPending();
  const reqItem = pending.find(p => p.id === id);
  
  const hist = await store.getHistory(reqItem.phone);
  const hIdx = hist.findIndex(h => h.description.includes('pending') && h.amount === reqItem.amount);
  if (hIdx !== -1) { 
    hist[hIdx].description = `${reqItem.type} rejected`; 
    await store.saveHistory(reqItem.phone, hist); 
  }
  
  await store.savePending(pending.filter(p => p.id !== id));
  res.json({ success: true });
});

// --- ADMIN: DELETE USER ---
app.post('/api/admin/delete-user', async (req, res) => {
  try {
    const { phone } = req.body;
    
    // 1. Remove from users list
    const users = await store.getUsers();
    const filteredUsers = users.filter(u => u.phone !== phone);
    await store.saveUsers(filteredUsers);

    // 2. Remove any pending requests for this user
    const pending = await store.getPending();
    const filteredPending = pending.filter(p => p.phone !== phone);
    await store.savePending(filteredPending);

    // 3. Overwrite their history file to an empty array (wipes it)
    await store.saveHistory(phone, []);

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete user' });
  }
});

app.use((req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server on ${PORT}`));