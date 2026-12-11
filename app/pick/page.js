'use client';
import { useEffect, useState } from 'react';
import { sb, uk } from '../../lib/supabase';
export default function Pick() {
  const [tok, setTok] = useState(null); const [info, setInfo] = useState(null); const [teams, setTeams] = useState([]);
  const [entry, setEntry] = useState(''); const [team, setTeam] = useState(null); const [confirm, setConfirm] = useState(false); const [msg, setMsg] = useState('');
  async function load(t) {
    const { data, error } = await sb.rpc('my_entries', { p_token: t }); if (error) return setMsg(error.message);
    setInfo(data); setEntry((e) => e || data.entries?.[0]?.id || '');
  }
  useEffect(() => { const t = new URLSearchParams(location.search).get('t'); setTok(t); if (t) load(t); sb.from('teams').select('*').order('name').then((r) => setTeams(r.data || [])); }, []);
  if (!tok) return <div className="card"><p>Use your private link (sent when you registered) to pick. <a href="/register">Not registered yet?</a></p></div>;
  if (!info) return <p className="msg">{msg || 'Loading…'}</p>;
  if (!info.entries.length) return <p className="err">No entries found for this link.</p>;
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
    <div className="row"><select value={e.id} onChange={(x) => { setEntry(x.target.value); setTeam(null); }}>{info.entries.map((x) => <option key={x.id} value={x.id}>{x.label}{x.status !== 'active' ? ' – ELIMINATED' : x.picked ? ' – picked ✓' : ''}</option>)}</select></div>
    {e.status !== 'active' ? <p className="err">This entry is eliminated.</p> : e.picked ? <p className="ok">This entry's pick for this week is locked in and cannot be changed.</p> : closed ? <p className="err">Selections are closed.</p> :
      <><div className="teams">{teams.map((t) => { const used = e.used.includes(t.id), off = !info.playing.includes(t.id);
        return <button key={t.id} disabled={used || off} className={'team ' + (used || off ? 'off ' : '') + (team?.id === t.id ? 'sel' : '')} onClick={() => setTeam(t)}>
          <span style={{ color: t.colour }}>● </span>{t.name}{used ? ' · USED' : off ? ' · not playing' : ''}</button>; })}</div>
        <div className="row"><button disabled={!team} onClick={() => setConfirm(true)}>Continue</button></div></>}
    {confirm && <div className="warn">IMPORTANT: Once submitted, this selection cannot be changed.<br />Entry: {e.label} · Team: {team.name}
      <div className="row"><button onClick={submit}>Yes, lock it in</button><button className="s" onClick={() => setConfirm(false)}>Go back</button></div></div>}
    <p className={msg.startsWith('✔') ? 'ok' : 'err'}>{msg}</p></div>);
}
