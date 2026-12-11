# Football Killer – set-up guide (no coding)

You need: a computer, an email address, ~45 minutes. Everything is free.

## Part 1 – Get the files ready
1. Unzip `football-killer-app.zip`. Open the `fk` folder. Inside you should see: `app`, `lib`, `supabase`, `package.json`, `README.md` …

## Part 2 – Database (Supabase)
2. Go to supabase.com → **Start your project** → sign up.
3. **New project**: name `football-killer`, make up a database password (save it), region **London** (or nearest). Click Create. Wait ~2 minutes.
4. Left menu → **SQL Editor** → **New query**. Open `supabase/schema.sql` in Notepad/TextEdit, copy EVERYTHING, paste into the editor, click **Run**. It should say "Success".
5. Left menu → **Project Settings → API**. Keep this tab open: you'll need the **Project URL** and the **anon / publishable key**.

## Part 3 – Code store (GitHub)
6. Go to github.com → sign up. Click **+ → New repository**, name `football-killer`, Create repository.
7. Click **uploading an existing file**. Drag in everything INSIDE the `fk` folder (the `app`, `lib`, `supabase` folders and the files), so `package.json` is at the top level. Click **Commit changes**.

## Part 4 – Website (Vercel)
8. Go to vercel.com → sign up with **Continue with GitHub**.
9. **Add New → Project** → pick `football-killer` → Import.
10. Open **Environment Variables** and add two:
    - `NEXT_PUBLIC_SUPABASE_URL` = the Project URL from step 5
    - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = the anon/publishable key from step 5
11. Click **Deploy**. After ~1–2 minutes you get your site address (e.g. `football-killer.vercel.app`). That's your permanent link.

## Part 5 – Make yourself admin
12. Back in Supabase → **Authentication → URL Configuration** → set **Site URL** to your Vercel address (https://…) and Save.
13. Visit `your-site/admin`, type your email, click **Email me a link**, open the email, click the link. Back on `/admin` click **I've signed in** (you'll see "Admin sign-in" again – that's normal for now).
14. Supabase → **Authentication → Users** → copy your **User UID**.
15. Supabase → **SQL Editor** → run (use your UID and name):
    `insert into admins values ('PASTE-UID-HERE','Your Name');`
16. Refresh `/admin`: you should now see the admin panel.

## Part 6 – First round
17. `/admin` → **Create matchweek** (1) → pick home, away and kick-off → **Add fixture** (repeat for every game) → **Set deadline from first fixture**.
18. Share `your-site/register` in WhatsApp. Players register and save their private link.
19. At the first deadline: **Lock registration**, then **Process deadline**.

## Back-up admin
Ask them to do step 13, then you do steps 14–15 with their UID and name.
