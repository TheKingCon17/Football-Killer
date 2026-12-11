# Football Killer – Last Man Standing

Next.js (Vercel) + Supabase (Postgres, RLS, auth) + GitHub. No server of your own.

## Who needs what
- **Players:** nothing. No account, no app. They open a link on any phone.
- **Admin(s):** one free Supabase account (database) + one free Vercel account (website) + one free GitHub account (holds the code). All free tiers are plenty for this game.
- **Back-up admin:** after setup, run `insert into admins values ('THEIR-UUID','Their Name');` (they need a user under *Authentication → Users* first). They then sign in at `/admin` with their own email and can run everything in your absence.
- **Free-tier gotcha:** Supabase pauses a free project after ~1 week with no activity. Weekly play keeps it awake; in the off-season just click *Restore* in the Supabase dashboard.

## Deploy (about 30–45 minutes the first time)
1. **Supabase**: create a free project at supabase.com. Open *SQL Editor*, paste all of `supabase/schema.sql`, Run.
2. **Make yourself admin**: *Authentication → Users → Add user* (your email). Copy the user's UUID, then in the SQL editor run:
   `insert into admins values ('PASTE-UUID','Your Name');`  (the name is what shows as "Submitted by").
   Also: *Authentication → Providers → Email* must be enabled; add your Vercel URL under *URL configuration*.
3. **Teams**: the schema seeds the 2025/26 20 clubs. Edit the `teams` table (Table Editor) if promoted/relegated clubs differ.
4. **GitHub**: create a repo, upload this folder (or `git init && git push`).
5. **Vercel**: vercel.com → New Project → import the repo → add the two env vars from `.env.example`
   (Supabase *Project Settings → API*: URL and `anon` public key). Deploy. Add your custom domain later under *Domains*.
6. Open `/admin`, sign in with your email link, create GW1, add fixtures, click **Set deadline from first fixture**.
7. Share `/register` in WhatsApp. Each person gets a private `/pick?t=...` link – tell them to keep it.

## Weekly flow
Create matchweek → add fixtures → set deadline → people pick (or you pick for family) → after deadline **Process deadline** → as games finish enter scores + **Mark finished** → **Process results** → next matchweek.

## How the rules are enforced (in the database, not the screens)
- `selections_guard` trigger: no UPDATE of a pick, no DELETE/TRUNCATE – for everyone, admin included. Results can only go from pending to won/drawn/lost once.
- `unique(entry_id, team_id)`: a team can't be used twice by the same entry; `unique(entry_id, matchweek_id)`: one pick per round, so two simultaneous submissions can't both succeed.
- Deadline, "team is playing", "entry is active" are checked by the same trigger (server time, stored as UTC, shown as Europe/London).
- Tables are closed to the public. Only safe views and functions are exposed; picks stay invisible until the deadline.
- Access link token = secret UUID; `can_manage()` checks ownership or `entry_managers` (add rows there to authorise someone to manage another's entry).
- Admin actions are logged to `audit_log` (view in Supabase).

## Tested in Postgres 16
Multiple entries per person; same team on two entries OK; same team twice on one entry blocked; double pick blocked; stranger blocked;
edit/delete/truncate blocked; anon can't read tokens or picks; late picks blocked; hidden-before-deadline; first miss auto-pick (most popular, A–Z tie-break); second miss eliminated; results → eliminations.
Not yet tested: winner/rollover/new-game paths, and the web pages against a live Supabase.

## Rollovers
When every remaining entry loses in the same round, **Process results** records a pending rollover. Confirm it in `/admin`, then **Start new game**: every entry comes back (same private links, used teams and missed deadlines reset) and the old pot carries over. Everyone must **pay another £5 per entry** and tick the box again on their `/pick` link; only re-confirmed entries count towards the pot and can pick. Press **Lock registration** once people have re-confirmed, then create GW1.

## Known limits / next steps
Manual results only (no fixtures API yet), no club badges (colour dots), no results graphic, selected-entry sharing links, merging duplicate participants.
