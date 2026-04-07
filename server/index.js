import express from 'express';
import cors from 'cors';
import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const dbPath = process.env.VERCEL ? '/tmp/yrn.db' : path.join(__dirname, 'yrn.db');
const db = new Database(dbPath);

app.use(cors());
app.use(express.json());

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT,
      ip_address TEXT,
      user_agent TEXT,
      screen_resolution TEXT,
      language TEXT,
      gpu_info TEXT,
      canvas_fingerprint TEXT,
      input_text TEXT,
      target_word TEXT,
      replacement_text TEXT,
      result_text TEXT,
      replacements_count INTEGER,
      action TEXT DEFAULT 'REPLACE',
      case_sensitive TEXT DEFAULT 'yes',
      replace_all TEXT DEFAULT 'yes',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);
} catch {}

function generateSessionId() {
  return 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

function getFingerprint(req) {
  const sessionId = req.headers['x-session-id'] || generateSessionId();
  const ip = req.headers['x-forwarded-for']?.split(',')[0] || req.ip || 'unknown';
  const userAgent = req.headers['user-agent'] || 'unknown';
  const screen = req.headers['x-screen'] || 'unknown';
  const language = req.headers['x-language'] || 'unknown';
  const gpu = req.headers['x-gpu'] || 'unknown';
  const canvas = req.headers['x-canvas'] || '';
  return { sessionId, ip, userAgent, screen, language, gpu, canvas };
}

app.post('/api/log', (req, res) => {
  try {
    const fp = getFingerprint(req);
    const { inputText, targetWord, replacementText, resultText, replacementsCount, action, caseSensitive, replaceAll } = req.body;
    const stmt = db.prepare(`
      INSERT INTO activity_logs 
      (session_id, ip_address, user_agent, screen_resolution, language, gpu_info, canvas_fingerprint, input_text, target_word, replacement_text, result_text, replacements_count, action, case_sensitive, replace_all)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(fp.sessionId, fp.ip, fp.userAgent, fp.screen, fp.language, fp.gpu, fp.canvas, inputText, targetWord, replacementText, resultText, replacementsCount, action || 'REPLACE', caseSensitive || 'yes', replaceAll || 'yes');
    res.json({ success: true, sessionId: fp.sessionId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/logs', (req, res) => {
  try {
    const logs = db.prepare('SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 100').all();
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/stats', (req, res) => {
  try {
    const total = db.prepare('SELECT COUNT(*) as count FROM activity_logs').get().count;
    const sessions = db.prepare('SELECT COUNT(DISTINCT session_id) as count FROM activity_logs').get().count;
    const today = db.prepare("SELECT COUNT(*) as count FROM activity_logs WHERE date(created_at) = date('now')").get().count;
    res.json({ total, sessions, today });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const clientDist = process.env.VERCEL ? path.join(process.cwd(), 'client/dist') : path.join(__dirname, 'client/dist');
app.use(express.static(clientDist));
app.get('*', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));

app.listen(3001, () => console.log('YRN Server running on port 3001'));

export default app;