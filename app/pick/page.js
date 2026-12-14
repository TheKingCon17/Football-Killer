'use client';
import { useEffect, useState } from 'react';
import { sb, uk } from '../../lib/supabase';
const dayOf = (k) => new Date(k).toLocaleDateString('en-GB', { timeZone: 'Europe/London', weekday: 'long', day: 'numeric', month: 'long' });
const timeOf = (k) => new Date(k).toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' });
function FixtureList({ fx, teams }) {
  const t = (id) => teams.find((x) => x.id === id);
  const days = []; fx.forEach((f) => { const d = dayOf(f.kickoff); let g = days.find((x) => x.d === d); if (!g) { g = { d, list: [] }; days.push(g); } g.list.push(f); });
  return (<div>{days.map((g) => (<div key={g.d} style={{ marginBottom: 10 }}><div className="msg" style={{ fontWeight: 700 }}>{g.d}</div>
    {g.list.map((f) => (<div key={f.id} style={{ padding: '3px 0' }}><span className="msg" style={{ display: 'inline-block', width: 52 }}>{timeOf(f.kickoff)}</span><span style={{ color: t(f.home)?.colour }}>● </span>{t(f.home)?.name} v <span style={{ color: t(f.away)?.colour }}>● </span>{t(f.away)?.name}</div>))}</div>))}</div>);
}
export default function Pick() {
  const [tok, setTok] = useState(null); const [info, setInfo] = useState(null); const [teams, setTeams] = useState([]);
  const [entry, setEntry] = useState(''); const [team, setTeam] = useState(null); const [confirm, setConfirm] = useState(false); const [msg, setMsg] = useState(''); const [fx, setFx] = useState([]);
  async function load(t) {
    const { data, error } = await sb.rpc('my_entries', { p_token: t }); if (error) return setMsg(error.message);
    setInfo(data); setEntry((e) => e || data.entries?.[0]?.id || '');
    if (data.matchweek?.id) { const f = await sb.from('fixtures').select('id,home,away,kickoff').eq('matchweek_id', data.matchweek.id).order('kickoff'); setFx(f.data || []); }
  }
  const [ln, setLn] = useState(''); const [lp, setLp] = useState(''); const [lm, setLm] = useState(''); const [busy, setBusy] = useState(false);
  const [np, setNp] = useState(''); const [np2, setNp2] = useState(''); const [pm, setPm] = useState('');
  const store = (t) => { try { if (t) localStorage.setItem('fk_tok', t); else localStorage.removeItem('fk_tok'); return true; } catch (x) { return false; } };
  useEffect(() => {
    let t = new URLSearchParams(location.search).get('t');
    if (t) { if (store(t)) history.replaceState(null, '', '/pick'); } else { try { t = localStorage.getItem('fk_tok'); } catch (x) {} }
    setTok(t || ''); if (t) load(t);
    sb.from('teams').select('*').order('name').then((r) => setTeams(r.data || []));
  }, []);
  async function login() {
    setLm(''); setBusy(true);
    const { data, error } = await sb.rpc('login_with_pin', { p_name: ln, p_pin: lp });
    setBusy(false);
    if (error) return setLm(error.message);
    if (!data?.ok) return setLm(data?.message || 'Could not log in.');
    store(data.token); setTok(data.token); setLp(''); load(data.token);
  }
  function logout() { store(null); setTok(''); setInfo(null); setMsg(''); setEntry(''); history.replaceState(null, '', '/pick'); }
  async function savePin() {
    setPm('');
    if (!/^[0-9]{6}$/.test(np)) return setPm('Your PIN must be exactly 6 digits.');
    if (np !== np2) return setPm('The two PINs do not match.');
    const { error } = await sb.rpc('set_pin', { p_token: tok, p_pin: np });
    if (error) return setPm(error.message);
    setNp(''); setNp2(''); setPm('✔ PIN saved. Log in next time with your full name and PIN.'); load(tok);
  }
  if (tok === null) return <p className="msg">Loading…</p>;
  if (!tok) return (<div className="card"><h2>My picks</h2>
    <p className="msg">Log in with your full name (as you registered it) and your 6-digit PIN.</p>
    <div className="row"><input placeholder="Full name" value={ln} onChange={(e) => setLn(e.target.value)} autoComplete="name" /></div>
    <div className="row"><input placeholder="6-digit PIN" type="password" inputMode="numeric" maxLength={6} value={lp} onChange={(e) => setLp(e.target.value.replace(/\D/g, ''))} autoComplete="current-password" onKeyDown={(e) => e.key === 'Enter' && login()} /></div>
    {lm && <p className="err" style={{ fontWeight: 700 }}>{lm}</p>}
    <div className="row"><button disabled={busy} onClick={login}>{busy ? 'Checking…' : 'Log in'}</button></div>
    <p className="msg">Forgotten your PIN? Ask the organiser to reset it. Your private link still works too. <a href="/register">Not registered yet?</a></p>
    <p className="msg" style={{ fontSize: 11 }}>Football Killer v6</p></div>);
  if (!info) return <p className="msg">{msg || 'Loading…'}</p>;
  if (!info.entries.length) return <div className="card"><p className="err">No entries found.</p><div className="row"><button className="s" onClick={logout}>Log out</button></div></div>;
  const e = info.entries.find((x) => x.id === entry) || info.entries[0]; const mw = info.matchweek;
  const closed = !mw?.deadline || new Date(mw.deadline) <= new Date();
  async function submit() {
    const { error } = await sb.rpc('submit_pick', { p_token: tok, p_entry: e.id, p_team: team.id });
    setConfirm(false); if (error) return setMsg(error.message);
    setMsg(`✔ Locked in: ${team.name} for ${e.label}.`); setTeam(null); load(tok);
  }
  const unpaid = info.entries.filter((x) => !x.paid);
  if (unpaid.length && info.game_status === 'registration') return (<div className="card"><h2>Rollover – you're back in!</h2>
    <p>Everyone is back in for the double-or-nothing game. Pay £{unpaid.length * info.fee} ({unpaid.length} × £{info.fee}) again and tick below to confirm your {unpaid.length > 1 ? 'entries' : 'entry'}.</p>
    <label><input type="checkbox" id="rp" /> I confirm that I have paid my £{unpaid.length * info.fee} entry fee.</label>
    <div className="row"><button onClick={async () => { if (!document.getElementById('rp').checked) return setMsg('Please tick the box'); const { error } = await sb.rpc('reconfirm_payment', { p_token: tok }); if (error) return setMsg(error.message); setMsg(''); load(tok); }}>Confirm</button></div><p className="err">{msg}</p></div>);
  return (<div className="card"><h2>Gameweek {mw?.number ?? '–'} pick</h2>
    <p className="msg">Deadline: {mw?.deadline ? uk(mw.deadline) + ' (UK time)' : 'not set yet'}</p>
    {fx.length > 0 && <><h3 style={{ margin: '16px 0 6px' }}>This week's fixtures</h3><FixtureList fx={fx} teams={teams} /></>}
    <div className="row"><select value={e.id} onChange={(x) => { setEntry(x.target.value); setTeam(null); }}>{info.entries.map((x) => <option key={x.id} value={x.id}>{x.label}{x.status !== 'active' ? ' – ELIMINATED' : x.picked ? ' – picked ✓' : ''}</option>)}</select></div>
    {e.status !== 'active' ? <p className="err">This entry is eliminated.</p> : e.picked ? <p className="ok">This entry's pick for this week is locked in and cannot be changed.</p> : closed ? <p className="err">Selections are closed.</p> :
      <><div className="teams">{teams.map((t) => { const used = e.used.includes(t.id), off = !info.playing.includes(t.id);
        return <button key={t.id} disabled={used || off} className={'team ' + (used || off ? 'off ' : '') + (team?.id === t.id ? 'sel' : '')} onClick={() => setTeam(t)}>
          <span style={{ color: t.colour }}>● </span>{t.name}{used ? ' · USED' : off ? ' · not playing' : ''}</button>; })}</div>
        <div className="row"><button disabled={!team} onClick={() => setConfirm(true)}>Continue</button></div></>}
    {confirm && <div className="warn">IMPORTANT: Once submitted, this selection cannot be changed.<br />Entry: {e.label} · Team: {team.name}
      <div className="row"><button onClick={submit}>Yes, lock it in</button><button className="s" onClick={() => setConfirm(false)}>Go back</button></div></div>}
    <p className={msg.startsWith('✔') ? 'ok' : 'err'}>{msg}</p>
    <details style={{ marginTop: 14 }} open={!info.has_pin}><summary style={{ cursor: 'pointer', fontWeight: 700 }}>{info.has_pin ? 'Change my PIN' : '⚠ Set a PIN (so you can log in with your name)'}</summary>
      <div className="row"><input placeholder="New 6-digit PIN" type="password" inputMode="numeric" maxLength={6} value={np} onChange={(x) => setNp(x.target.value.replace(/\D/g, ''))} autoComplete="new-password" />
        <input placeholder="Repeat PIN" type="password" inputMode="numeric" maxLength={6} value={np2} onChange={(x) => setNp2(x.target.value.replace(/\D/g, ''))} autoComplete="new-password" /></div>
      <div className="row"><button onClick={savePin}>Save PIN</button></div>
      {pm && !pm.startsWith('✔') && <p className="err">{pm}</p>}</details>
    {pm.startsWith('✔') && <p className="ok">{pm}</p>}
    <div className="row"><button className="s" onClick={logout}>Log out</button></div>
    <p className="msg" style={{ fontSize: 11 }}>Football Killer v6</p></div>);
}
