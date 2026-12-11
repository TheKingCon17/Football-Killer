'use client';
import { useEffect, useState } from 'react';
import { sb, uk } from '../../lib/supabase';
const ALIAS = { arsenal: 'Arsenal', 'aston villa': 'Aston Villa', bournemouth: 'Bournemouth', brentford: 'Brentford', 'brighton & hove albion': 'Brighton', brighton: 'Brighton', chelsea: 'Chelsea', 'coventry city': 'Coventry', coventry: 'Coventry', 'crystal palace': 'Crystal Palace', everton: 'Everton', fulham: 'Fulham', 'hull city': 'Hull City', 'ipswich town': 'Ipswich', ipswich: 'Ipswich', 'leeds united': 'Leeds', leeds: 'Leeds', liverpool: 'Liverpool', 'manchester city': 'Man City', 'manchester united': 'Man Utd', 'newcastle united': 'Newcastle', newcastle: 'Newcastle', 'nottingham forest': 'Notts Forest', sunderland: 'Sunderland', 'tottenham hotspur': 'Tottenham', tottenham: 'Tottenham' };
const norm = (s) => ALIAS[String(s).toLowerCase().replace(/\b(afc|fc)\b/g, '').replace(/\s+/g, ' ').trim()];
export default function Admin() {
  const [ok, setOk] = useState(null); const [email, setEmail] = useState(''); const [msg, setMsg] = useState('');
  const [teams, setTeams] = useState([]); const [entries, setEntries] = useState([]); const [mws, setMws] = useState([]); const [fx, setFx] = useState([]);
  const [rolls, setRolls] = useState([]); const [pick, setPick] = useState({ e: '', t: '' }); const [mw, setMw] = useState(''); const [nf, setNf] = useState({ h: '', a: '', k: '' }); const [num, setNum] = useState(1);
  const say = (e, okmsg) => setMsg(e ? e.message : okmsg || 'Done');
  async function load() {
    const { data: a } = await sb.rpc('is_admin'); setOk(!!a); if (!a) return;
    const [t, e, m, r] = await Promise.all([sb.from('teams').select('*').order('name'), sb.from('entries').select('id,entry_no,status,missed_count,paid_confirmed,participants(full_name)').eq('removed', false).order('created_at'),
      sb.from('matchweeks').select('*').order('number'), sb.from('rollovers').select('*')]);
    setTeams(t.data || []); setEntries(e.data || []); setMws(m.data || []); setRolls(r.data || []);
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
      const list = await feed(`dateFrom=${d(Math.min(...ks)
  return (<div className="row">{tn(f.home)} <input style={{ width: 55 }} type="number" value={h} onChange={(e) => setH(e.target.value)} /> – <input style={{ width: 55 }} type="number" value={a} onChange={(e) => setA(e.target.value)} /> {tn(f.away)}
    {f.finished ? <span className="ok">FT</span> : <button onClick={async () => { const { error } = await sb.from('fixtures').update({ home_goals: +h, away_goals: +a, finished: true }).eq('id', f.id); done(error, 'Result saved'); }}>Mark finished</button>}</div>);
}
