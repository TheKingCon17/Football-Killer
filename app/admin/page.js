'use client';
import { useEffect, useState } from 'react';
import { sb, uk } from '../../lib/supabase';
const ALIAS = { arsenal: 'Arsenal', 'aston villa': 'Aston Villa', bournemouth: 'Bournemouth', brentford: 'Brentford', 'brighton & hove albion': 'Brighton', brighton: 'Brighton', chelsea: 'Chelsea', 'coventry city': 'Coventry', coventry: 'Coventry', 'crystal palace': 'Crystal Palace', everton: 'Everton', fulham: 'Fulham', 'hull city': 'Hull City', 'ipswich town': 'Ipswich', ipswich: 'Ipswich', 'leeds united': 'Leeds', leeds: 'Leeds', liverpool: 'Liverpool', 'manchester city': 'Man City', 'manchester united': 'Man Utd', 'newcastle united': 'Newcastle', newcastle: 'Newcastle', 'nottingham forest': 'Notts Forest', sunderland: 'Sunderland', 'tottenham hotspur': 'Tottenham', tottenham: 'Tottenham' };
const norm = (s) => ALIAS[String(s).toLowerCase().replace(/\b(afc|fc)\b/g, '').replace(/\s+/g, ' ').trim()];
export default function Admin() {
  const [ok, setOk] = useState(null); const [email, setEmail] = useState(''); const [msg, setMsg] = useState('');
  const [teams, setTeams] = useState([]); const [entries, setEntries] = useState([]); const [mws, setMws] = useState([]); const [fx, setFx] = useState([]);
  const [rolls, setRolls] = useState([]); const [pick, setPick] = useState({ e: '', t: '' }); const [mw, setMw] = useState(''); const [nf, setNf] = useState({ h: '', a: '', k: '' }); const [num, setNum] = useState(1); const [sels, setSels] = useState([]); const [onlyNo, setOnlyNo] = useState(false);
  const say = (e, okmsg) => setMsg(e ? e.message : okmsg || 'Done');
  async function load() {
    const { data: a } = await sb.rpc('is_admin'); setOk(!!a); if (!a) return;
    const [t, e, m, r, en, sl, pp] = await Promise.all([sb.from('teams').select('*').order('name'), sb.from('leaderboard').select('entry_id,label,status,missed_count,paid_confirmed').order('label'),
      sb.from('matchweeks').select('*').order('number'), sb.from('rollovers').select('*'), sb.from('entries').select('id,created_at,participant_id'), sb.from('selections').select('entry_id,matchweek_id,team_id,submitted_at,submitted_by,is_auto'), sb.from('participants').select('id,access_token,has_pin')]);
    const bad = [['teams', t], ['entries', e], ['matchweeks', m], ['rollovers', r], ['entry times', en], ['picks', sl], ['players', pp]].find(([, x]) => x.error);
    if (bad) setMsg('Could not load ' + bad[0] + ': ' + bad[1].error.message);
    setTeams(t.data || []); const made = Object.fromEntries((en.data || []).map((x) => [x.id, x])); const pmap = Object.fromEntries((pp.data || []).map((x) => [x.id, x])); setSels(sl.data || []);
    setEntries((e.data || []).map((x) => ({ id: x.entry_id, created_at: made[x.entry_id]?.created_at, pid: made[x.entry_id]?.participant_id, tok: pmap[made[x.entry_id]?.participant_id]?.access_token, has_pin: pmap[made[x.entry_id]?.participant_id]?.has_pin, label: x.label + ' · #' + x.entry_id.slice(0, 4), status: x.status, missed_count: x.missed_count, paid_confirmed: x.paid_confirmed }))); setMws(m.data || []); setRolls(r.data || []);
    if (!mw && m.data?.length) setMw(String(m.data[m.data.length - 1].id));
  }
  useEffect(() => { sb.auth.getSession().then(({ data }) => (data.session ? load() : setOk(false))); }, []);
  useEffect(() => { if (mw) sb.from('fixtures').select('*').eq('matchweek_id', mw).order('kickoff').then((r) => setFx(r.data || [])); }, [mw, msg]);
  const tn = (id) => teams.find((t) => t.id === id)?.name;
  const tid = (n) => teams.find((t) => t.name === norm(n))?.id;
  async function feed(qs) { const r = await fetch('/api/pl?' + qs); const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; }
  async function importRound() {
    try {
      const md = prompt('Which Premier League matchday number? (e.g. 15)'); if (!md) return;
      const list = await feed('matchday=' + md); if (!list.length) throw new Error('No fixtures found for that matchday');
      const bad = list.filter((f) => !tid(f.home) || !tid(f.away)); if (bad.length) throw new Error('Unknown team name: ' + bad.map((f) => f.home + ' v ' + f.away).join(', '));
      const { data: g } = await sb.from('games').select('id').order('id', { ascending: false }).limit(1).single();
      const { data: ex } = await sb.from('matchweeks').select('number').eq('game_id', g.id).order('number', { ascending: false }).limit(1);
      const number = (ex?.[0]?.number || 0) + 1;
      if (!confirm(`Create Gameweek ${number} from Premier League matchday ${md} (${list.length} games)?`)) return;
      const { data: m, error: e1 } = await sb.from('matchweeks').insert({ game_id: g.id, number }).select().single(); if (e1) throw e1;
      const { error: e2 } = await sb.from('fixtures').insert(list.map((f) => ({ matchweek_id: m.id, home: tid(f.home), away: tid(f.away), kickoff: f.kickoff }))); if (e2) throw e2;
      const { error: e3 } = await sb.rpc('set_deadline_from_fixtures', { p_mw: m.id }); if (e3) throw e3;
      setMw(String(m.id)); say(null, `Gameweek ${number} created with ${list.length} fixtures. Deadline set.`); load();
    } catch (e) { say(e); }
  }
  async function runResults() {
    try {
      const m = mws.find((x) => String(x.id) === mw); if (!m) throw new Error('Select a gameweek first');
      if (!confirm(`Run results for Gameweek ${m.number}? This locks picks (if needed), fetches final scores and eliminates entries.`)) return;
      if (m.status === 'open') { const { error } = await sb.rpc('process_deadline', { p_mw: m.id }); if (error) throw error; }
      const { data: fxs } = await sb.from('fixtures').select('*').eq('matchweek_id', m.id);
      const ks = fxs.map((f) => new Date(f.kickoff).getTime()), day = 864e5, d = (t) => new Date(t).toISOString().slice(0, 10);
      const list = await feed(`dateFrom=${d(Math.min(...ks) - day)}&dateTo=${d(Math.max(...ks) + day)}`);
      let n = 0;
      for (const f of fxs) { const hit = list.find((x) => tid(x.home) === f.home && tid(x.away) === f.away);
        if (hit && hit.status === 'FINISHED' && !f.finished) { const { error } = await sb.from('fixtures').update({ home_goals: hit.hg, away_goals: hit.ag, finished: true }).eq('id', f.id); if (error) throw error; n++; } }
      const { data: r, error: e } = await sb.rpc('process_results', { p_mw: m.id }); if (e) throw e;
      say(null, `${n} new results saved. ${r.still_pending} picks still waiting for matches to finish.`); load();
    } catch (e) { say(e); }
  }
  const rpc = async (fn, args, sure) => { if (sure && !confirm(sure)) return; const { data, error } = await sb.rpc(fn, args); say(error, data ? JSON.stringify(data) : 'Done'); load(); };
  if (ok === null) return <p className="msg">Loading…</p>;
  if (!ok) return (<div className="card"><h2>Admin sign-in</h2><div className="row"><input placeholder="admin email" value={email} onChange={(e) => setEmail(e.target.value)} />
    <button onClick={async () => { const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.href } }); say(error, 'Check your email for the sign-in link'); }}>Email me a link</button>
    <button className="s" onClick={load}>I've signed in</button></div><p>{msg}</p></div>);
  const gid = mws[0]?.game_id;
  const cur = mws.find((x) => x.status === 'open') || mws[mws.length - 1];
  const selFor = (id) => (cur ? sels.find((s) => s.entry_id === id && s.matchweek_id === cur.id) : undefined);
  const shown = entries.filter((e) => !onlyNo || !selFor(e.id));
  return (<>
    <div className="card"><h2>Admin (v6)</h2><p className="ok">{msg}</p>
      <div className="row"><button onClick={() => rpc('lock_registration', { p_game: gid }, 'Lock registration and start the game?')}>Lock registration</button>
        <button className="s" onClick={() => { const n = prompt('Name of new game?'); if (n) rpc('start_new_game', { p_name: n, p_start: new Date().toISOString().slice(0, 10) }, 'Start a NEW game? All teams reset.'); }}>Start new game</button></div></div>
    <div className="card"><h2>Matchweek & fixtures</h2>
      <div className="row"><button onClick={importRound}>Import next gameweek from Premier League</button><button onClick={runResults}>Run results</button></div>
      <p className="msg">Import creates the next gameweek, all fixtures and the deadline. Run results (after games finish) locks picks, fetches scores, and updates who survives. Select the gameweek in the dropdown first.</p>
      <div className="row"><input type="number" value={num} onChange={(e) => setNum(+e.target.value)} style={{ width: 80 }} />
        <button onClick={async () => { const { data: g } = await sb.from('games').select('id').order('id', { ascending: false }).limit(1).single(); const { error } = await sb.from('matchweeks').insert({ game_id: g.id, number: num }); say(error); load(); }}>Create matchweek</button>
        <select value={mw} onChange={(e) => setMw(e.target.value)}>{mws.map((m) => <option key={m.id} value={m.id}>GW{m.number} · {m.status}{m.deadline ? ' · ' + uk(m.deadline) : ''}</option>)}</select></div>
      <div className="row"><select value={nf.h} onChange={(e) => setNf({ ...nf, h: e.target.value })}><option value="">Home</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <select value={nf.a} onChange={(e) => setNf({ ...nf, a: e.target.value })}><option value="">Away</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <input type="datetime-local" value={nf.k} onChange={(e) => setNf({ ...nf, k: e.target.value })} />
        <button onClick={async () => { const { error } = await sb.from('fixtures').insert({ matchweek_id: +mw, home: +nf.h, away: +nf.a, kickoff: new Date(nf.k).toISOString() }); say(error, 'Fixture added'); }}>Add fixture</button></div>
      <p className="msg">Kick-off times use your browser's clock (use the UK). Deadline = earliest kick-off.</p>
      <div className="row"><button onClick={() => rpc('set_deadline_from_fixtures', { p_mw: +mw })}>Set deadline from first fixture</button>
        <button onClick={() => rpc('process_deadline', { p_mw: +mw }, 'Lock picks, create automatic picks and eliminate second-time misses?')}>Process deadline</button>
        <button onClick={() => rpc('process_results', { p_mw: +mw }, 'Process results from finished fixtures? Eliminations are permanent.')}>Process results</button></div>
      {fx.map((f) => <FixtureRow key={f.id} f={f} tn={tn} done={say} />)}</div>
    <div className="card"><h2>Submit pick on behalf of an entry</h2>
      <div className="row"><select value={pick.e} onChange={(e) => setPick({ ...pick, e: e.target.value })}><option value="">Entry…</option>{entries.filter((e) => e.status === 'active').map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}</select>
        <select value={pick.t} onChange={(e) => setPick({ ...pick, t: e.target.value })}><option value="">Team…</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <button onClick={() => rpc('admin_submit_pick', { p_entry: pick.e, p_team: +pick.t }, 'IMPORTANT: Once submitted, this selection cannot be changed. Submit?')}>Submit</button></div></div>
    <div className="card"><h2>Rollovers</h2>{rolls.map((r) => <p key={r.id}>Pot £{r.pot} – {r.confirmed ? 'confirmed' : <button onClick={() => rpc('confirm_rollover', { p_id: r.id }, 'Confirm double-or-nothing rollover?')}>Confirm rollover</button>}</p>)}{!rolls.length && <p className="msg">None.</p>}</div>
    <div className="card"><h2>All entries</h2><p className="msg">Pick status and team are for {cur ? `Gameweek ${cur.number}` : "the current gameweek"}. Times are UK time. Match the #tag to the one in the list above.</p><label className="msg"><input type="checkbox" checked={onlyNo} onChange={(ev) => setOnlyNo(ev.target.checked)} /> Only show entries that have NOT picked ({entries.filter((e) => !selFor(e.id)).length})</label><div className="scroll"><table><thead><tr><th>Entry</th><th>Registered</th><th>Paid</th><th>Status</th><th>Picked?</th><th>Team</th><th>Picked at</th><th>By</th><th>Missed</th><th>PIN</th><th></th></tr></thead><tbody>{shown.map((e) => { const s = selFor(e.id); return (<tr key={e.id}><td>{e.label}</td><td>{e.created_at ? uk(e.created_at) : ""}</td><td>{e.paid_confirmed ? "paid ✓" : "unpaid"}</td><td>{e.status}</td><td>{s ? <span className="ok">✓ picked</span> : <span className="err">not picked</span>}</td><td>{s ? tn(s.team_id) : ""}</td><td>{s ? uk(s.submitted_at) : ""}</td><td>{s ? s.submitted_by + (s.is_auto ? " (auto)" : "") : ""}</td><td>{e.missed_count}</td><td>{e.has_pin ? 'set' : 'not set'}<div className="row"><button className="s" onClick={() => { const v = prompt('New 6-digit PIN for ' + e.label + ' (tell them this PIN):'); if (v) rpc('admin_set_pin', { p_participant: e.pid, p_pin: v.trim() }); }}>Reset PIN</button><button className="s" onClick={async () => { const l = location.origin + '/pick?t=' + e.tok; try { await navigator.clipboard.writeText(l); say(null, 'Private link copied for ' + e.label); } catch (x) { prompt('Copy this link:', l); } }}>Copy link</button></div></td><td><button className="r" onClick={() => rpc('admin_remove_entry', { p_entry: e.id }, `Remove ${e.label}? If it has no pick it is deleted. If it has a locked pick it is hidden from the site and stops counting; the pick itself stays in the records because picks can never be changed.`)}>Remove</button></td></tr>); })}</tbody></table></div></div>
  </>);
}
function FixtureRow({ f, tn, done }) {
  const [h, setH] = useState(f.home_goals ?? ''); const [a, setA] = useState(f.away_goals ?? '');
  return (<div className="row">{tn(f.home)} <input style={{ width: 55 }} type="number" value={h} onChange={(e) => setH(e.target.value)} /> – <input style={{ width: 55 }} type="number" value={a} onChange={(e) => setA(e.target.value)} /> {tn(f.away)}
    {f.finished ? <span className="ok">FT</span> : <button onClick={async () => { const { error } = await sb.from('fixtures').update({ home_goals: +h, away_goals: +a, finished: true }).eq('id', f.id); done(error, 'Result saved'); }}>Mark finished</button>}</div>);
}
