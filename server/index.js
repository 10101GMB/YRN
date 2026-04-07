import express from 'express';
import cors from 'cors';
import initSqlJs from 'sql.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

let db = null;
const initDb = async () => {
  const SQL = await initSqlJs();
  const dbPath = process.env.VERCEL ? '/tmp/yrn.db' : path.join(__dirname, 'yrn.db');
  try { db = new SQL.Database(); db.run(`CREATE TABLE IF NOT EXISTS activity_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT, ip_address TEXT, user_agent TEXT, screen_resolution TEXT, language TEXT, gpu_info TEXT, canvas_fingerprint TEXT, input_text TEXT, target_word TEXT, replacement_text TEXT, result_text TEXT, replacements_count INTEGER, action TEXT DEFAULT 'REPLACE', case_sensitive TEXT DEFAULT 'yes', replace_all TEXT DEFAULT 'yes', created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`); } catch {}
  return db;
};

app.use(cors());
app.use(express.json());

const dbPromise = initDb();

function generateSessionId() { return 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2,9); }
function getFingerprint(req) {
  return {
    sessionId: req.headers['x-session-id'] || generateSessionId(),
    ip: req.headers['x-forwarded-for']?.split(',')[0] || req.ip || 'unknown',
    userAgent: req.headers['user-agent'] || 'unknown',
    screen: req.headers['x-screen'] || 'unknown',
    language: req.headers['x-language'] || 'unknown',
    gpu: req.headers['x-gpu'] || 'unknown',
    canvas: req.headers['x-canvas'] || ''
  };
}

app.post('/api/log', async (req, res) => {
  try {
    const fp = getFingerprint(req);
    const { inputText, targetWord, replacementText, resultText, replacementsCount, action, caseSensitive, replaceAll } = req.body;
    const stmt = `INSERT INTO activity_logs (session_id, ip_address, user_agent, screen_resolution, language, gpu_info, canvas_fingerprint, input_text, target_word, replacement_text, result_text, replacements_count, action, case_sensitive, replace_all) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    db.run(stmt, [fp.sessionId, fp.ip, fp.userAgent, fp.screen, fp.language, fp.gpu, fp.canvas, inputText, targetWord, replacementText, resultText, replacementsCount, action || 'REPLACE', caseSensitive || 'yes', replaceAll || 'yes']);
    res.json({ success: true, sessionId: fp.sessionId });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/logs', async (req, res) => {
  try {
    const results = db.exec('SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 100');
    const columns = results[0]?.columns || [];
    const rows = results[0]?.values || [];
    const logs = rows.map(row => Object.fromEntries(columns.map((c,i) => [c, row[i]])));
    res.json(logs);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/stats', async (req, res) => {
  try {
    const total = db.exec('SELECT COUNT(*) as count FROM activity_logs')[0]?.values[0][0] || 0;
    const sessions = db.exec('SELECT COUNT(DISTINCT session_id) as count FROM activity_logs')[0]?.values[0][0] || 0;
    const today = db.exec("SELECT COUNT(*) as count FROM activity_logs WHERE date(created_at) = date('now')")[0]?.values[0][0] || 0;
    res.json({ total, sessions, today });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

const clientDist = process.env.VERCEL ? path.join(process.cwd(), 'client/dist') : path.join(__dirname, 'client/dist');
app.use(express.static(clientDist));
app.get('*', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));

app.listen(3001, () => console.log('YRN Server on port 3001'));

export default app;