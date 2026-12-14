'use client';
import { useEffect, useState } from 'react';
import { sb, uk } from '../lib/supabase';
const key = (c) => (c.result === 'won' ? 'gW' : c.result === 'pending' ? 'gY' : 'gR');
const dayOf = (k) => new Date(k).toLocaleDateString('en-GB', { timeZone: 'Europe/London', weekday: 'long', day: 'numeric', month: 'long' });
const timeOf = (k) => new Date(k).toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' });
function FixtureList({ fx, teams }) {
  const t = (id) => teams.find((x) => x.id === id);
  const days = []; fx.forEach((f) => { const d = dayOf(f.kickoff); let g = days.find((x) => x.d === d); if (!g) { g = { d, list: [] }; days.push(g); } g.list.push(f); });
  return (<div>{days.map((g) => (<div key={g.d} style={{ marginBottom: 10 }}><div className="msg" style={{ fontWeight: 700 }}>{g.d}</div>
    {g.list.map((f) => (<div key={f.id} style={{ padding: '3px 0' }}><span className="msg" style={{ display: 'inline-block', width: 52 }}>{timeOf(f.kickoff)}</span><span style={{ color: t(f.home)?.colour }}>● </span>{t(f.home)?.name} v <span style={{ color: t(f.away)?.colour }}>● </span>{t(f.away)?.name}</div>))}</div>))}</div>);
}
export default function Home() {
  const [d, setD] = useState(null); const [now, setNow] = useState(Date.now());
  useEffect(() => {
    (async () => {
      const { data: g } = await sb.from('games').select('*').order('id', { ascending: false }).limit(1).single();
      const q = (t, f = (x) => x) => f(sb.from(t).select('*')).then((r) => r.data || []);
      const [lb, cells, flags, pot, teams, mw, win] = await Promise.all([
        q('leaderboard', (x) => x.eq('game_id', g.id)), q('grid_cells', (x) => x.eq('game_id', g.id)), q('submitted_flags', (x) => x.eq('game_id', g.id)),
        q('game_pot', (x) => x.eq('game_id', g.id)), q('teams', (x) => x.order('name')),
        q('matchweeks', (x) => x.eq('game_id', g.id).eq('status', 'open').order('number').limit(1)), q('winners', (x) => x.order('id', { ascending: false }))]);
      let fx = []; if (mw[0]) { const r = await sb.from('fixtures').select('id,home,away,kickoff').eq('matchweek_id', mw[0].id).order('kickoff'); fx = r.data || []; }
      setD({ g, lb, cells, flags, pot: pot[0] || {}, teams, mw: mw[0], win, fx });
    })();
    const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i);
  }, []);
  if (!d) return <p className="msg">Loading…</p>;
  const { lb, cells, flags, pot, teams, mw, win, fx } = d;
  const entries = lb.filter((e) => e.paid_confirmed).sort((a, b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1) || a.label.localeCompare(b.label));
  const alive = entries.filter((e) => e.status === 'active').length;
  const ms = mw?.deadline ? new Date(mw.deadline) - now : null;
  const cd = ms == null ? 'Not set' : ms <= 0 ? 'LOCKED' : `${Math.floor(ms / 864e5)}d ${Math.floor(ms % 864e5 / 36e5)}h ${Math.floor(ms % 36e5 / 6e4)}m ${Math.floor(ms % 6e4 / 1e3)}s`;
  return (<>
    <div className="stats">
      <div className="st"><b>£{pot.pot ?? 0}</b><small>Prize pot</small></div>
      <div className="st"><b>{alive}</b><small>Entries remaining</small></div>
      <div className="st"><b>{entries.length - alive}</b><small>Eliminated</small></div>
      <div className="st"><b>{pot.people ?? 0}</b><small>People</small></div>
      <div className="st"><b>{pot.paid_entries ?? 0}</b><small>Paid entries</small></div>
      <div className="st"><b>{mw ? 'GW' + mw.number : '–'}</b><small>Current round</small></div>
      <div className="st"><b style={{ fontSize: 20 }}>{cd}</b><small>Next deadline {mw?.deadline ? '· ' + uk(mw.deadline) : ''}</small></div>
    </div>
    <p><a href="/pick"><button>SUBMIT YOUR PICK</button></a> <a href={`https://wa.me/?text=${encodeURIComponent('Football Killer – submit your pick: ' + (typeof location !== 'undefined' ? location.origin : '') + '/pick')}`}><button className="s">Share on WhatsApp</button></a></p>
    {fx.length > 0 && <div className="card"><h2>Gameweek {mw.number} fixtures</h2><FixtureList fx={fx} teams={teams} /></div>}
    <div className="card"><h2>Selection grid</h2><div className="scroll"><table>
      <thead><tr><th className="nm">Entry</th><th>Status</th>{teams.map((t) => <th key={t.id} className="vt"><span style={{ color: t.colour }}>● </span>{t.name}</th>)}<th>GW{mw?.number}</th></tr></thead>
      <tbody>{entries.map((e) => (<tr key={e.entry_id}><td className={'nm ' + (e.status === 'active' ? 'nA' : 'nO')}>{e.label}</td>
        <td>{e.status === 'active' ? 'ALIVE' : 'OUT GW' + e.eliminated_round}{e.missed_count ? ` · missed ${e.missed_count}` : ''}</td>
        {teams.map((t) => { const c = cells.find((x) => x.entry_id === e.entry_id && x.team === t.name); return <td key={t.id} className={'gc ' + (c ? key(c) : '')}>{c ? c.round_no + (c.is_auto ? '*' : '') : ''}</td>; })}
        <td>{e.status === 'active' ? (flags.some((f) => f.entry_id === e.entry_id) ? '✓' : '…') : ''}</td></tr>))}</tbody></table></div>
      <p className="msg"><span className="gY" style={{ color: '#14102f', padding: '2px 8px' }}>Upcoming</span> <span className="gW" style={{ color: '#14102f', padding: '2px 8px' }}>Won</span> <span className="gR" style={{ color: '#14102f', padding: '2px 8px' }}>Eliminated</span> · * = automatic pick · picks revealed at the deadline</p></div>
    <div className="card"><h2>Hall of fame</h2>{win.length ? win.map((w) => <p key={w.id}>🏆 {w.entry_label} – £{w.prize} – survived {w.rounds_survived} rounds</p>) : <p className="msg">No winners yet.</p>}</div>
  </>);
}
