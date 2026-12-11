'use client';
import { useState } from 'react';
import { sb } from '../../lib/supabase';
export default function Register() {
  const [name, setName] = useState(''); const [n, setN] = useState(1); const [paid, setPaid] = useState(false); const [msg, setMsg] = useState(''); const [link, setLink] = useState('');
  async function go() {
    setMsg('');
    const { data: g } = await sb.from('games').select('id').order('id', { ascending: false }).limit(1).single();
    const { data, error } = await sb.rpc('register_entries', { p_name: name, p_count: n, p_paid: paid, p_game: g.id });
    if (error) return setMsg(error.message);
    setLink(`${location.origin}/pick?t=${data}`);
  }
  return (<div className="card"><h2>Join the game</h2>
    {link ? (<><p className="ok">You're in! Save your PRIVATE link – it's how you access your entries (don't share it).</p>
      <p><a href={link}>{link}</a></p><button onClick={() => navigator.clipboard.writeText(link)}>Copy link</button></>) : (<>
      <div className="row"><input placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} />
        <select value={n} onChange={(e) => setN(+e.target.value)}>{[1,2,3,4,5,6,7,8,9,10].map((i) => <option key={i} value={i}>{i} {i > 1 ? 'entries' : 'entry'} – £{i * 5}</option>)}</select></div>
      <label><input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} /> I confirm that I have paid my £{n * 5} entry fee.</label>
      <div className="row"><button onClick={go}>Register</button></div><p className="err">{msg}</p></>)}</div>);
}
