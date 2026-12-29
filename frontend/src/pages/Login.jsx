import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

// Sign-in screen. On a fresh install (no users yet) the same screen becomes "create your administrator account".
export default function Login({ onDone }) {
  const [setup, setSetup] = useState(null); // null = checking, true = first run, false = normal sign-in
  const [name, setName] = useState('');
  const [workspace, setWorkspace] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.get('/setup/status').then((r) => setSetup(!!r.needsSetup)).catch(() => setSetup(false)); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (setup) {
      if (password.length < 10) { setError('Use a password of at least 10 characters.'); return; }
      if (password !== again) { setError('The two passwords do not match.'); return; }
    }
    setBusy(true);
    try {
      const { user } = setup
        ? await api.post('/setup', { name, email, password, ...(workspace.trim() ? { workspaceName: workspace.trim() } : {}) })
        : await api.post('/auth/login', { email, password });
      onDone(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  if (setup === null) return null;

  return (
    <div className="sc" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f7f3f0', padding: 16 }}>
      <form onSubmit={submit} className="card" style={{ width: '380px', maxWidth: '100%', padding: '28px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ fontSize: '22px', fontWeight: 600 }}>{setup ? 'Welcome to Scrapier' : 'Sign in to Scrapier'}</div>
        {setup ? <div className="sub" style={{ fontSize: 13 }}>Create the administrator account for this installation. You can add your Scrapier API key and invite your team after you sign in.</div> : null}
        {setup ? (
          <label className="lbl">Your name
            <input className="fld" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
        ) : null}
        <label className="lbl">Email
          <input className="fld" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="lbl">Password{setup ? ' (at least 10 characters)' : ''}
          <input className="fld" type="password" autoComplete={setup ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {setup ? (
          <>
            <label className="lbl">Repeat password
              <input className="fld" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} required />
            </label>
            <label className="lbl">Workspace name (optional)
              <input className="fld" value={workspace} onChange={(e) => setWorkspace(e.target.value)} placeholder="e.g. My company" />
            </label>
          </>
        ) : null}
        {error ? <div role="alert" style={{ color: '#f0646b', fontSize: '13px' }}>{error}</div> : null}
        <button className="pri" type="submit" disabled={busy} style={{ height: '38px', borderRadius: '8px', textAlign: 'center', fontWeight: 500 }}>
          {busy ? (setup ? 'Creating…' : 'Signing in…') : (setup ? 'Create administrator account' : 'Sign in')}
        </button>
      </form>
    </div>
  );
}
