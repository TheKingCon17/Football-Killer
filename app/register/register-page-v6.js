'use client';
import { useState } from 'react';
import { sb } from '../../lib/supabase';
export default function Register() {
  const [name, setName] = useState(''); const [n, setN] = useState(1); const [paid, setPaid] = useState(false); const [pin, setPin] = useState(''); const [pin2, setPin2] = useState('');
  const [msg, setMsg] = useState(''); const [link, setLink] = useState(''); const [busy, setBusy] = useState(false);
  async function go() {
    setMsg('');
    if (name.trim().length < 3) return setMsg('Please enter your full name.');
    if (!/^[0-9]{6}$/.test(pin)) return setMsg('Choose a 6-digit PIN (numbers only). You will use it to log in.');
    if (pin !== pin2) return setMsg('The two PINs do not match.');
    setBusy(true);
    try {
      const { data: games, error: ge } = await sb.from('games').select('id').order('id', { ascending: false }).limit(1);
      if (ge) throw new Error('Database error: ' + ge.message);
      if (!games || !games.length) throw new Error('No game found. The database set-up (schema.sql) may not have run.');
      const { data, error } = await sb.rpc('register_entries', { p_name: name, p_count: n, p_paid: paid, p_game: games[0].id, p_pin: pin });
      if (error) throw new Error(error.message);
      setLink(`${location.origin}/pick?t=${data}`);
    } catch (e) { setMsg(String(e.message || e)); }
    setBusy(false);
  }
  return (<div className="card"><h2>Join the game</h2>
    {link ? (<><p className="ok">You're in! To make your picks, go to "Submit pick" and log in with your full name and PIN.</p>
      <p className="msg">Backup: this private link also gets you in. Keep it to yourself.</p><p><a href={link}>{link}</a></p><button onClick={() => navigator.clipboard.writeText(link)}>Copy link</button></>) : (<>
      <div className="row"><input placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} />
        <select value={n} onChange={(e) => setN(+e.target.value)}>{[1,2,3,4,5,6,7,8,9,10].map((i) => <option key={i} value={i}>{i} {i > 1 ? 'entries' : 'entry'} – £{i * 5}</option>)}</select></div>
      <div className="row"><input placeholder="Choose a 6-digit PIN" type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} autoComplete="new-password" />
        <input placeholder="Repeat PIN" type="password" inputMode="numeric" maxLength={6} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))} autoComplete="new-password" /></div>
      <label><input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} /> I confirm that I have paid my £{n * 5} entry fee.</label>
      {msg && <p className="err" style={{ fontWeight: 700 }}>{msg}</p>}
      <div className="row"><button disabled={busy} onClick={go}>{busy ? 'Registering…' : 'Register'}</button></div></>)}</div>);
}
