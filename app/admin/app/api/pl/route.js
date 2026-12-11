export const dynamic = 'force-dynamic';
// Server-side proxy to football-data.org so the API token stays secret.
export async function GET(req) {
  const token = process.env.FOOTBALL_DATA_TOKEN;
  if (!token) return Response.json({ error: 'FOOTBALL_DATA_TOKEN is not set in Vercel (Settings > Environment Variables).' }, { status: 500 });
  const u = new URL(req.url), q = new URLSearchParams();
  ['matchday', 'dateFrom', 'dateTo'].forEach((k) => u.searchParams.get(k) && q.set(k, u.searchParams.get(k)));
  const r = await fetch('https://api.football-data.org/v4/competitions/PL/matches?' + q, { headers: { 'X-Auth-Token': token }, cache: 'no-store' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return Response.json({ error: j.message || 'Results feed error ' + r.status }, { status: 502 });
  return Response.json((j.matches || []).map((m) => ({ home: m.homeTeam.name, away: m.awayTeam.name, kickoff: m.utcDate, status: m.status, hg: m.score?.fullTime?.home, ag: m.score?.fullTime?.away, matchday: m.matchday })));
}
