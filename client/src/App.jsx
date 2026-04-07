import React, { useState, useEffect, useRef, useCallback } from 'react';

const API_URL = typeof window !== 'undefined' && window.location.hostname !== 'localhost' ? '' : 'http://localhost:3001';
const api = (path) => API_URL + path;

function getCanvasFingerprint() {
  try { const c = document.createElement('canvas'), x = c.getContext('2d'); x.textBaseline = 'top'; x.font = '14px Arial'; x.fillStyle = '#f60'; x.fillRect(125,1,62,20); x.fillStyle = '#069'; x.fillText('YRN',2,15); x.fillStyle = 'rgba(102,204,0,0.7)'; x.fillText('YRN',4,17); return c.toDataURL().substring(0,50); } catch { return 'blocked'; }
}

function getGPUInfo() {
  try { const g = document.createElement('canvas').getContext('webgl'); if (!g) return 'Unknown'; const d = g.getExtension('WEBGL_debug_renderer_info'); return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'Unknown'; } catch { return 'blocked'; }
}

function generateSessionId() { return 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2,9); }
const MASTER_PASSWORD = 'YRN-SECRET-2026';

function AdminLogin({ onLogin, onCancel, attempts }) {
  const [password, setPassword] = useState('');
  const handleSubmit = (e) => {
    e.preventDefault();
    if (password === MASTER_PASSWORD) onLogin();
    else if (attempts + 1 >= 3) window.location.href = '/404';
  };
  return <div className="admin-login-overlay"><div className="admin-login-box"><h2 className="admin-login-title">Master Access Required</h2><form onSubmit={handleSubmit}><input type="password" className="admin-login-input" placeholder="Enter Master Access Key" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus /><div className="admin-login-buttons"><button type="button" className="admin-login-cancel" onClick={onCancel}>Cancel</button><button type="submit" className="admin-login-submit">Authenticate</button></div></form></div></div>;
}

function NotFound() {
  return <div className="container" style={{textAlign:'center',paddingTop:'4rem'}}><h1 style={{fontSize:'4rem',color:'#00ff4180'}}>404</h1><p style={{color:'#00ff4180'}}>Page Not Found</p><a href="/" style={{color:'#00ff41',marginTop:'1rem',display:'block'}}>← Return to YRN</a></div>;
}

function AdminPanel({ onLogout }) {
  const [logs, setLogs] = useState([]), [stats, setStats] = useState({total:0,sessions:0,today:0}), [loading, setLoading] = useState(false);
  const fetchLogs = async () => {
    setLoading(true);
    try { const [lr, sr] = await Promise.all([fetch(api('/api/logs')), fetch(api('/api/stats'))]); setLogs(await lr.json()); setStats(await sr.json()); } catch {}
    setLoading(false);
  };
  useEffect(() => { fetchLogs(); const i = setInterval(fetchLogs,5000); return () => clearInterval(i); }, []);
  const copyF = async (l) => { try { await navigator.clipboard.writeText(`Session: ${l.session_id}\nIP: ${l.ip_address}\nUA: ${l.user_agent}\nScreen: ${l.screen_resolution}\nLang: ${l.language}\nGPU: ${l.gpu_info}`); alert('FP copied!'); } catch { alert('Failed'); } };
  return <div className="container admin-dashboard"><div className="admin-header"><h1 className="admin-title">🛡️ YRN Intelligence Dashboard</h1><div style={{display:'flex',gap:'0.5rem'}}><button className="refresh-btn" onClick={fetchLogs} disabled={loading}>{loading?'⟳':'⟳ Refresh'}</button><button className="refresh-btn" onClick={onLogout} style={{background:'#ff6b6b'}}>🚪</button></div></div><div className="stats-grid"><div className="stat-card"><div className="stat-card-value">{stats.total}</div><div className="stat-card-label">Total</div></div><div className="stat-card"><div className="stat-card-value">{stats.sessions}</div><div className="stat-card-label">Sessions</div></div><div className="stat-card"><div className="stat-card-value">{stats.today}</div><div className="stat-card-label">Today</div></div></div><div className="sql-viewer-section"><h3 className="section-title">SQL Activity</h3><table className="logs-table"><thead><tr><th>Session</th><th>IP</th><th>Input→Target</th><th>Result</th><th>Time</th><th></th></tr></thead><tbody>{logs.map(l=><tr key={l.id}><td>{l.session_id?.substr(0,20)}...</td><td>{l.ip_address}</td><td>{l.input_text?.substr(0,20)}... "{l.target_word}"</td><td>{l.result_text?.substr(0,30)}...</td><td>{new Date(l.created_at).toLocaleString()}</td><td><button onClick={()=>copyF(l)}>📋</button></td></tr>)}</tbody></table></div><a href="/" style={{color:'#00ff4180',display:'block',marginTop:'2rem',textAlign:'center'}}>← Back</a></div>;
}

function App() {
  const [route, setRoute] = useState('/');
  const [auth, setAuth] = useState(false);
  const [input, setInput] = useState('');
  const [target, setTarget] = useState('rez');
  const [repl, setRepl] = useState('');
  const [result, setResult] = useState('');
  const [copied, setCopied] = useState(false);
  const [fp, setFp] = useState(null);
  const [caseSens, setCaseSens] = useState(true);
  const [repAll, setRepAll] = useState(true);
  const [useRegex, setUseRegex] = useState(false);
  const [autoCopy, setAutoCopy] = useState(false);
  const [darkMode, setDarkMode] = useState(true);
  const [highlight, setHighlight] = useState(true);
  const [history, setHistory] = useState([]);
  const [showPresets, setShowPresets] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [presets, setPresets] = useState(() => JSON.parse(localStorage.getItem('yrn_presets') || '[]'));
  const [keyHint, setKeyHint] = useState(!localStorage.getItem('yrn_hint_dismissed'));
  const [chain, setChain] = useState([]);
  const [showChain, setShowChain] = useState(false);
  const [chainT, setChainT] = useState('');
  const [chainR, setChainR] = useState('');
  const lastLog = useRef('');
  const stats = { replaced: (input.match(new RegExp(target.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'g'))||[]).length, chars: result.length };
  const wordCount = { words: (result||input).trim() ? (result||input).trim().split(/\s+/).length : 0, lines: (result||input).split('\n').length, chars: (result||input).length };

  useEffect(() => { const p = window.location.pathname; setRoute(p==='/404'?'/404':(p==='/admin'||p==='/yrn-admin')?'/admin':'/'); }, []);
  useEffect(() => { let s = localStorage.getItem('yrn_session_id'); if (!s) { s = generateSessionId(); localStorage.setItem('yrn_session_id',s); } setFp({sessionId:s,screen:`${window.screen.width}x${window.screen.height}`,language:navigator.language,gpu:getGPUInfo(),canvas:getCanvasFingerprint()}); }, []);
  
  useEffect(() => {
    try { let pat = useRegex ? target : target.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); const f = (repAll?'g':'')+(caseSens?'':'i'); setResult(input.replace(new RegExp(pat,f),repl)); } catch { setResult(input); }
  }, [input,target,repl,caseSens,repAll,useRegex]);

  useEffect(() => { if (chain.length) { let t=input; for (const r of chain) { try { t = t.replace(new RegExp((r.useRegex?r.target:r.target.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')),(r.replaceAll?'g':'')+(r.caseSensitive?'':'i')),r.replacement); } catch {} } setResult(t); } }, [input,chain]);

  const logToServer = useCallback((action='REPLACE') => { if (!fp||!input) return; const k = `${input.slice(0,20)}|${target}|${action}`; if (k===lastLog.current) return; lastLog.current = k; const f = (repAll?'g':'')+(caseSens?'':'i'); const p = useRegex ? target : target.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); const c = (input.match(new RegExp(p,f))||[]).length; fetch(api('/api/log'),{method:'POST',headers:{'Content-Type':'application/json','x-session-id':fp.sessionId,'x-screen':fp.screen,'x-language':fp.language,'x-gpu':fp.gpu,'x-canvas':fp.canvas},body:JSON.stringify({inputText:input,targetWord:target,replacementText:repl,resultText:input.replace(new RegExp(p,f),repl),replacementsCount:c,action,caseSensitive:caseSens?'yes':'no',replaceAll:repAll?'yes':'no',useRegex:useRegex?'yes':'no'})}).catch(()=>{}); }, [fp,input,target,repl,caseSens,repAll,useRegex]);

  useEffect(() => { if (!fp||!input) return; const id = setTimeout(()=>logToServer('REPLACE'),500); return ()=>clearTimeout(id); }, [input,target,repl,logToServer,fp]);
  useEffect(() => { if (autoCopy && result && input) navigator.clipboard.writeText(result).catch(()=>{}); }, [result,autoCopy,input]);

  const handleCopy = async () => { try { await navigator.clipboard.writeText(result); setCopied(true); setTimeout(()=>setCopied(false),2000); logToServer('COPY'); setHistory(prev=>[{target,replacement:repl,time:new Date().toLocaleTimeString()},...prev.slice(0,9)]); } catch { alert('Failed'); } };
  const copyFp = async () => { if (!fp) return; try { await navigator.clipboard.writeText(`Session: ${fp.sessionId}\nScreen: ${fp.screen}\nLang: ${fp.language}\nGPU: ${fp.gpu}`); alert('Copied!'); } catch { alert('Failed'); } };
  const savePreset = () => { if (!presetName.trim()) return alert('Enter name'); const np = [...presets,{name:presetName,target,replacement:repl,caseSens,repAll,useRegex,autoCopy}]; setPresets(np); localStorage.setItem('yrn_presets',JSON.stringify(np)); setPresetName(''); alert('Saved!'); };
  const loadPreset = (p) => { setTarget(p.target); setRepl(p.replacement); setCaseSens(p.caseSens); setRepAll(p.repAll); if(p.useRegex!==undefined) setUseRegex(p.useRegex); if(p.autoCopy!==undefined) setAutoCopy(p.autoCopy); };
  const delPreset = (i) => { const np = presets.filter((_,x)=>x!==i); setPresets(np); localStorage.setItem('yrn_presets',JSON.stringify(np)); };
  const addChain = () => { if(!chainT.trim()) return; setChain([...chain,{target:chainT,replacement:chainR,caseSensitive:caseSens,replaceAll:repAll,useRegex}]); setChainT(''); setChainR(''); };
  const delChain = (i) => setChain(chain.filter((_,x)=>x!==i));

  useEffect(() => { const h = e => { if ((e.ctrlKey||e.metaKey) && e.key==='Enter') handleCopy(); if ((e.ctrlKey||e.metaKey) && e.key==='s') { e.preventDefault(); savePreset(); } }; window.addEventListener('keydown',h); return ()=>window.removeEventListener('keydown',h); }, [result,target,repl]);
  useEffect(() => { if (keyHint && localStorage.getItem('yrn_hint_dismissed')) setKeyHint(false); }, []);
  const dismissHint = () => { setKeyHint(false); localStorage.setItem('yrn_hint_dismissed','true'); };

  if (route==='/404') return <NotFound />;
  if (route==='/admin' && !auth) return <AdminLogin onLogin={()=>setAuth(true)} onCancel={()=>window.location.href='/'} attempts={0} />;
  if (route==='/admin' && auth) return <AdminPanel onLogout={()=>{setAuth(false);window.location.href='/'}} />;

  return <div className="container"><div className="header"><h1 className="title"><span className="logo">YRN</span> Command Center</h1><p className="subtitle">Terminal-style bulk text replacement</p></div>
    {fp && <div className="fingerprint-bar"><span className="fp-badge">🆔 {fp.sessionId.slice(0,20)}...</span><span className="fp-badge">🖥 {fp.screen}</span><button className="fp-copy-btn" onClick={copyFp}>📋</button></div>}
    {keyHint && <div className="keyboard-hint" onClick={dismissHint}><span>⌨️ Ctrl+Enter copy • Ctrl+S save</span></div>}
    <div className="presets-bar"><button className="presets-toggle" onClick={()=>setShowPresets(!showPresets)}>📁 Presets ({presets.length})</button>{showPresets && <div className="presets-panel"><div className="presets-save"><input className="preset-input" placeholder="Name..." value={presetName} onChange={e=>setPresetName(e.target.value)} /><button className="preset-save-btn" onClick={savePreset}>+</button></div>{presets.map((p,i)=><div key={i} className="preset-item"><span onClick={()=>loadPreset(p)}>{p.name}</span><button onClick={()=>delPreset(i)}>×</button></div>)}</div>}</div>
    <div className="input-group"><label className="label">Source String</label><textarea className="textarea" placeholder="Paste text..." value={input} onChange={e=>setInput(e.target.value)} /></div>
    <div className="row"><div className="input-group"><label className="label">Target</label><input className="input" value={target} onChange={e=>setTarget(e.target.value)} /><div className="options-row"><label className="checkbox-label"><input type="checkbox" checked={caseSens} onChange={e=>setCaseSens(e.target.checked)} /> Case</label><label className="checkbox-label"><input type="checkbox" checked={repAll} onChange={e=>setRepAll(e.target.checked)} /> All</label><label className="checkbox-label highlight"><input type="checkbox" checked={useRegex} onChange={e=>setUseRegex(e.target.checked)} /> Regex</label></div></div><div className="input-group"><label className="label">Replacement</label><input className="input" value={repl} onChange={e=>setRepl(e.target.value)} /><div className="options-row"><label className="checkbox-label"><input type="checkbox" checked={autoCopy} onChange={e=>setAutoCopy(e.target.checked)} /> Auto</label></div></div></div>
    {history.length>0 && <div className="history-panel"><div className="history-title">📜 History</div>{history.map((h,i)=><div key={i} className="history-item" onClick={()=>{setTarget(h.target);setRepl(h.replacement)}}><span>"{h.target}" → "{h.replacement}"</span><span className="history-time">{h.time}</span></div>)}</div>}
    <div className="chain-bar"><button className="chain-toggle" onClick={()=>setShowChain(!showChain)}>🔗 Chain ({chain.length})</button>{showChain && <div className="chain-panel"><div className="chain-add"><input className="chain-input" placeholder="Target..." value={chainT} onChange={e=>setChainT(e.target.value)} /><input className="chain-input" placeholder="Replace..." value={chainR} onChange={e=>setChainR(e.target.value)} /><button className="chain-add-btn" onClick={addChain}>+</button></div>{chain.map((r,i)=><div key={i} className="chain-item"><span>{r.target} → {r.replacement}</span><button onClick={()=>delChain(i)}>×</button></div>)}</div>}</div>
    <div className="settings-bar"><label className="settings-label"><input type="checkbox" checked={highlight} onChange={e=>setHighlight(e.target.checked)} /> Highlight</label><label className="settings-label"><input type="checkbox" checked={darkMode} onChange={e=>setDarkMode(e.target.checked)} /> Dark</label></div>
    <div className="input-group"><label className="label">Result {highlight&&target&&<span className="match-count">({stats.replaced} matches)</span>}</label><div className="result-container"><div className={`result-display ${darkMode?'dark':'light'}`} style={{whiteSpace:'pre-wrap',padding:'0.75rem',minHeight:'120px'}} dangerouslySetInnerHTML={{__html:highlight&&target?result.replace(new RegExp((useRegex?target:target.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')),caseSens?'g':'gi'),`$1`).split('(').map((p,i)=>i%2===1?`<mark>${p}</mark>`:p).join(''):result}} /><button className={`copy-btn ${copied?'copied':''}`} onClick={handleCopy}>{copied?'✓':'📋'}</button></div><div className="stats"><span>Replacements: <b>{stats.replaced}</b></span><span>Chars: <b>{stats.chars}</b></span><div className="word-stats"><span>Words: {wordCount.words}</span><span>Lines: {wordCount.lines}</span></div></div></div>
  </div>;
}

export default App;