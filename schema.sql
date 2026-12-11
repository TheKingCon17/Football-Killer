-- FOOTBALL KILLER schema. Run once in Supabase SQL editor.
create extension if not exists pgcrypto;

create table teams(id serial primary key, name text unique not null, colour text);
create table games(id serial primary key, name text not null, status text not null default 'registration' check(status in('registration','live','finished')),
  start_date date, fee numeric not null default 5, carry_pot numeric not null default 0, created_at timestamptz default now());
create table admins(user_id uuid primary key, display_name text not null);
create table participants(id uuid primary key default gen_random_uuid(), full_name text not null, access_token uuid not null unique default gen_random_uuid(), created_at timestamptz default now());
create table entries(id uuid primary key default gen_random_uuid(), game_id int not null references games, participant_id uuid not null references participants,
  entry_no int not null, paid_confirmed boolean not null default false, status text not null default 'active' check(status in('active','eliminated')),
  missed_count int not null default 0, eliminated_round int, created_at timestamptz default now(), unique(game_id,participant_id,entry_no));
create table entry_managers(entry_id uuid references entries on delete cascade, manager_id uuid references participants, primary key(entry_id,manager_id));
create table matchweeks(id serial primary key, game_id int not null references games, number int not null, deadline timestamptz,
  status text not null default 'open' check(status in('open','locked','complete')), unique(game_id,number));
create table fixtures(id serial primary key, matchweek_id int not null references matchweeks, home int not null references teams, away int not null references teams,
  kickoff timestamptz not null, home_goals int, away_goals int, finished boolean not null default false, check(home<>away));
create table selections(id uuid primary key default gen_random_uuid(), entry_id uuid not null references entries, matchweek_id int not null references matchweeks,
  team_id int not null references teams, is_auto boolean not null default false, submitted_by text not null, submitted_at timestamptz not null default now(),
  result text not null default 'pending' check(result in('pending','won','drawn','lost')),
  unique(entry_id,matchweek_id),   -- one pick per entry per round
  unique(entry_id,team_id));       -- a team can only be used once per entry per game
create table winners(id serial primary key, game_id int references games, entry_label text, prize numeric, rounds_survived int, created_at timestamptz default now());
create table rollovers(id serial primary key, game_id int references games, matchweek_id int references matchweeks unique, pot numeric not null, confirmed boolean default false, created_at timestamptz default now());
create table audit_log(id bigserial primary key, at timestamptz default now(), actor uuid, action text, detail jsonb);

create function is_admin() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from admins where user_id=auth.uid()) $$;
create function audit(a text, d jsonb default '{}') returns void language sql security definer set search_path=public as $$ insert into audit_log(actor,action,detail) values(auth.uid(),a,d) $$;

-- ===== PERMANENT LOCK, enforced in the database for everybody (incl. admin and service role) =====
create function selections_guard() returns trigger language plpgsql as $$
declare dl timestamptz; gid int;
begin
  if tg_op='DELETE' then raise exception 'Selections are permanent and cannot be deleted'; end if;
  if tg_op='UPDATE' then
    if (new.entry_id,new.matchweek_id,new.team_id,new.is_auto,new.submitted_by,new.submitted_at) is distinct from
       (old.entry_id,old.matchweek_id,old.team_id,old.is_auto,old.submitted_by,old.submitted_at) then raise exception 'Selections are locked and cannot be changed'; end if;
    if old.result<>'pending' and new.result<>old.result then raise exception 'Result already recorded'; end if;
    return new;
  end if;
  select deadline,game_id into dl,gid from matchweeks where id=new.matchweek_id;
  if not new.is_auto and (dl is null or now()>=dl) then raise exception 'Deadline has passed or is not set'; end if;
  if not exists(select 1 from entries e where e.id=new.entry_id and e.status='active' and e.paid_confirmed and e.game_id=gid) then raise exception 'Entry is not active or payment is not confirmed'; end if;
  if not exists(select 1 from fixtures f where f.matchweek_id=new.matchweek_id and new.team_id in(f.home,f.away)) then raise exception 'That team is not playing this matchweek'; end if;
  return new;
end $$;
create trigger selections_guard before insert or update or delete on selections for each row execute function selections_guard();
create function no_truncate() returns trigger language plpgsql as $$ begin raise exception 'Not allowed'; end $$;
create trigger selections_no_truncate before truncate on selections for each statement execute function no_truncate();

-- ===== Row level security =====
alter table teams enable row level security; alter table games enable row level security; alter table admins enable row level security;
alter table participants enable row level security; alter table entries enable row level security; alter table entry_managers enable row level security;
alter table matchweeks enable row level security; alter table fixtures enable row level security; alter table selections enable row level security;
alter table winners enable row level security; alter table rollovers enable row level security; alter table audit_log enable row level security;
revoke all on participants,entries,selections,entry_managers,admins,audit_log from anon;
create policy pub_read on teams for select using(true);     create policy pub_read on games for select using(true);
create policy pub_read on matchweeks for select using(true); create policy pub_read on fixtures for select using(true);
create policy pub_read on winners for select using(true);   create policy pub_read on rollovers for select using(true);
create policy adm on games for all using(is_admin()) with check(is_admin());
create policy adm on teams for all using(is_admin()) with check(is_admin());
create policy adm on matchweeks for all using(is_admin()) with check(is_admin());
create policy adm on fixtures for all using(is_admin()) with check(is_admin());
create policy adm on participants for all using(is_admin()) with check(is_admin());
create policy adm on entries for all using(is_admin()) with check(is_admin());
create policy adm on entry_managers for all using(is_admin()) with check(is_admin());
create policy adm_read on selections for select using(is_admin());   -- no insert/update/delete policy: picks only via functions
create policy adm_read on audit_log for select using(is_admin());

-- ===== Public (safe) views =====
create view leaderboard as select e.id entry_id,e.game_id,
  case when count(*) over(partition by e.game_id,e.participant_id)>1 then p.full_name||' (Entry '||e.entry_no||')' else p.full_name end label,
  e.status,e.missed_count,e.eliminated_round,e.paid_confirmed from entries e join participants p on p.id=e.participant_id;
create view grid_cells as select s.entry_id,m.game_id,m.number round_no,t.name team,s.is_auto,s.result   -- picks only visible after the deadline
  from selections s join matchweeks m on m.id=s.matchweek_id join teams t on t.id=s.team_id where m.deadline<=now();
create view submitted_flags as select s.entry_id,m.game_id,m.number round_no from selections s join matchweeks m on m.id=s.matchweek_id where m.deadline>now();
create view game_pot as select g.id game_id,count(e.id) filter(where e.paid_confirmed) paid_entries,
  count(distinct lower(p.full_name)) filter(where e.paid_confirmed) people, count(e.id) total_entries,
  (count(e.id) filter(where e.paid_confirmed))*g.fee+g.carry_pot pot from games g left join entries e on e.game_id=g.id left join participants p on p.id=e.participant_id group by g.id;
grant select on leaderboard,grid_cells,submitted_flags,game_pot to anon,authenticated;

-- ===== Participant functions (secret access link = token) =====
create function current_game() returns int language sql stable as $$ select id from games order by id desc limit 1 $$;
create function can_manage(p_token uuid,p_entry uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from entries e join participants p on p.id=e.participant_id where e.id=p_entry and (p.access_token=p_token or
    exists(select 1 from entry_managers m join participants mp on mp.id=m.manager_id where m.entry_id=e.id and mp.access_token=p_token))) $$;

create function register_entries(p_name text,p_count int,p_paid boolean,p_game int) returns uuid language plpgsql security definer set search_path=public as $$
declare g games; pid uuid; tok uuid; i int;
begin
  select * into g from games where id=p_game;
  if g.id is null or g.status<>'registration' or exists(select 1 from matchweeks where game_id=p_game and number=1 and deadline<=now()) then raise exception 'Registration is closed'; end if;
  if length(trim(p_name))<3 or p_count<1 or p_count>10 then raise exception 'Enter a full name and 1-10 entries'; end if;
  insert into participants(full_name) values(trim(p_name)) returning id,access_token into pid,tok;
  for i in 1..p_count loop insert into entries(game_id,participant_id,entry_no,paid_confirmed) values(p_game,pid,i,coalesce(p_paid,false)); end loop;
  return tok;
end $$;

create function my_entries(p_token uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare g int:=current_game(); mw matchweeks; res jsonb;
begin
  select * into mw from matchweeks where game_id=g and status='open' order by number limit 1;
  select jsonb_build_object('matchweek',to_jsonb(mw),
    'playing',coalesce((select jsonb_agg(distinct x) from fixtures f cross join lateral unnest(array[f.home,f.away]) x where f.matchweek_id=mw.id),'[]'::jsonb),
    'fee',(select fee from games where id=g),'game_status',(select status from games where id=g),
    'entries',coalesce(jsonb_agg(jsonb_build_object('id',e.id,'paid',e.paid_confirmed,'label',l.label,'status',e.status,'missed',e.missed_count,
      'used',(select coalesce(jsonb_agg(team_id),'[]'::jsonb) from selections s where s.entry_id=e.id),
      'picked',exists(select 1 from selections s where s.entry_id=e.id and s.matchweek_id=mw.id))),'[]'::jsonb)) into res
  from entries e join leaderboard l on l.entry_id=e.id where e.game_id=g and can_manage(p_token,e.id);
  return res;
end $$;

create function submit_pick(p_token uuid,p_entry uuid,p_team int) returns void language plpgsql security definer set search_path=public as $$
declare mw matchweeks; who text;
begin
  if not can_manage(p_token,p_entry) then raise exception 'Not authorised for this entry'; end if;
  select * into mw from matchweeks m where game_id=(select game_id from entries where id=p_entry) and status='open' order by number limit 1;
  select full_name into who from participants where access_token=p_token;
  insert into selections(entry_id,matchweek_id,team_id,submitted_by) values(p_entry,mw.id,p_team,who);
exception when unique_violation then raise exception 'This entry has already picked this week, or has already used that team';
end $$;

-- ===== Admin functions =====
create function admin_submit_pick(p_entry uuid,p_team int) returns void language plpgsql security definer set search_path=public as $$
declare mw matchweeks; who text;
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  select * into mw from matchweeks m where game_id=(select game_id from entries where id=p_entry) and status='open' order by number limit 1;
  select display_name into who from admins where user_id=auth.uid();
  insert into selections(entry_id,matchweek_id,team_id,submitted_by) values(p_entry,mw.id,p_team,who);
  perform audit('admin_submit_pick',jsonb_build_object('entry',p_entry,'team',p_team));
exception when unique_violation then raise exception 'This entry has already picked this week, or has already used that team';
end $$;

create function set_deadline_from_fixtures(p_mw int) returns void language plpgsql security definer set search_path=public as $$
begin if not is_admin() then raise exception 'Admins only'; end if;
  update matchweeks set deadline=(select min(kickoff) from fixtures where matchweek_id=p_mw) where id=p_mw and status='open';
  perform audit('set_deadline',jsonb_build_object('mw',p_mw)); end $$;

create function lock_registration(p_game int) returns void language plpgsql security definer set search_path=public as $$
begin if not is_admin() then raise exception 'Admins only'; end if; update games set status='live' where id=p_game; perform audit('lock_registration',jsonb_build_object('game',p_game)); end $$;

-- After deadline: missed #1 => automatic pick (most popular eligible team, ties A-Z); missed #2 => eliminated.
create function process_deadline(p_mw int) returns jsonb language plpgsql security definer set search_path=public as $$
declare mw matchweeks; e record; tid int; autos int:=0; outs int:=0;
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  select * into mw from matchweeks where id=p_mw;
  if mw.deadline is null or now()<mw.deadline then raise exception 'Deadline has not passed'; end if;
  if mw.status<>'open' then raise exception 'Already processed'; end if;
  for e in select * from entries where game_id=mw.game_id and status='active' and paid_confirmed
           and not exists(select 1 from selections s where s.entry_id=entries.id and s.matchweek_id=p_mw) order by id loop
    select t.id into tid from teams t
     where exists(select 1 from fixtures f where f.matchweek_id=p_mw and t.id in(f.home,f.away))
       and not exists(select 1 from selections s2 where s2.entry_id=e.id and s2.team_id=t.id)
     order by (select count(*) from selections s3 where s3.matchweek_id=p_mw and s3.team_id=t.id and not s3.is_auto) desc, t.name asc limit 1;
    if e.missed_count>=1 or tid is null then
      update entries set status='eliminated',missed_count=missed_count+1,eliminated_round=mw.number where id=e.id; outs:=outs+1;
    else
      insert into selections(entry_id,matchweek_id,team_id,is_auto,submitted_by) values(e.id,p_mw,tid,true,'System (automatic)');
      update entries set missed_count=missed_count+1 where id=e.id; autos:=autos+1;
    end if;
  end loop;
  update matchweeks set status='locked' where id=p_mw;
  perform audit('process_deadline',jsonb_build_object('mw',p_mw,'auto',autos,'eliminated',outs));
  return jsonb_build_object('auto_picks',autos,'eliminated',outs);
end $$;

-- Win/draw/loss from FINISHED fixtures only; eliminate; detect winner or rollover.
create function process_results(p_mw int) returns jsonb language plpgsql security definer set search_path=public as $$
declare mw matchweeks; g games; pending int; act int; v_pot numeric;
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  select * into mw from matchweeks where id=p_mw; select * into g from games where id=mw.game_id;
  if mw.status='open' then raise exception 'Process the deadline first'; end if;
  update selections s set result=case when (f.home=s.team_id and f.home_goals>f.away_goals) or (f.away=s.team_id and f.away_goals>f.home_goals) then 'won'
     when f.home_goals=f.away_goals then 'drawn' else 'lost' end
    from fixtures f where s.matchweek_id=p_mw and s.result='pending' and f.matchweek_id=p_mw and f.finished and s.team_id in(f.home,f.away);
  update entries e set status='eliminated',eliminated_round=mw.number from selections s
    where s.entry_id=e.id and s.matchweek_id=p_mw and s.result in('drawn','lost') and e.status='active';
  select count(*) into pending from selections where matchweek_id=p_mw and result='pending';
  if pending=0 and mw.status<>'complete' then
    update matchweeks set status='complete' where id=p_mw;
    select count(*) into act from entries where game_id=g.id and status='active' and paid_confirmed;
    select count(*) filter(where paid_confirmed)*g.fee+g.carry_pot into v_pot from entries where game_id=g.id;
    if act=1 then
      insert into winners(game_id,entry_label,prize,rounds_survived) select g.id,l.label,v_pot,mw.number from entries e join leaderboard l on l.entry_id=e.id where e.game_id=g.id and e.status='active' and e.paid_confirmed;
      update games set status='finished' where id=g.id;
    elsif act=0 then insert into rollovers(game_id,matchweek_id,pot) values(g.id,p_mw,v_pot) on conflict do nothing; end if;
  end if;
  perform audit('process_results',jsonb_build_object('mw',p_mw,'pending',pending));
  return jsonb_build_object('still_pending',pending);
end $$;

create function confirm_rollover(p_id int) returns void language plpgsql security definer set search_path=public as $$
begin if not is_admin() then raise exception 'Admins only'; end if; update rollovers set confirmed=true where id=p_id; perform audit('confirm_rollover',jsonb_build_object('id',p_id)); end $$;

create function start_new_game(p_name text,p_start date) returns int language plpgsql security definer set search_path=public as $$
declare old int:=current_game(); v_pot numeric; nid int;
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  select max(pot) into v_pot from rollovers where game_id=old and confirmed;
  update games set status='finished' where id=old;
  -- Rollover: the old pot carries over; every entry is brought back (same links, fresh teams, missed=0) but must PAY AGAIN (re-tick the box).
  insert into games(name,start_date,status,carry_pot) values(p_name,p_start,'registration',coalesce(v_pot,0)) returning id into nid;
  if v_pot is not null then
    insert into entries(game_id,participant_id,entry_no,paid_confirmed) select nid,participant_id,entry_no,false from entries where game_id=old and paid_confirmed;
  end if;
  perform audit('start_new_game',jsonb_build_object('game',nid,'rollover',v_pot is not null));
  return nid;
end $$;

-- Rollover re-entry: owner ticks "I have paid" again for their entries in the new game.
create function reconfirm_payment(p_token uuid) returns int language plpgsql security definer set search_path=public as $$
declare n int;
begin
  update entries e set paid_confirmed=true where e.game_id=current_game() and exists(select 1 from games g where g.id=e.game_id and g.status='registration')
    and not e.paid_confirmed and can_manage(p_token,e.id);
  get diagnostics n=row_count; return n;
end $$;

revoke execute on all functions in schema public from public;
grant execute on function register_entries,my_entries,submit_pick,reconfirm_payment,current_game to anon,authenticated;
grant execute on function is_admin,admin_submit_pick,set_deadline_from_fixtures,lock_registration,process_deadline,process_results,confirm_rollover,start_new_game to authenticated;

insert into teams(name,colour) values('Arsenal','#ef0107'),('Aston Villa','#95bfe5'),('Bournemouth','#da291c'),('Brentford','#e30613'),('Brighton','#0057b8'),('Burnley','#6c1d45'),
('Chelsea','#034694'),('Crystal Palace','#1b458f'),('Everton','#003399'),('Fulham','#cccccc'),('Leeds','#ffcd00'),('Liverpool','#c8102e'),('Man City','#6cabdd'),('Man Utd','#da291c'),
('Newcastle','#241f20'),('Nott''m Forest','#dd0000'),('Sunderland','#eb172b'),('Spurs','#132257'),('West Ham','#7a263a'),('Wolves','#fdb913');
insert into games(name,start_date) values('Game 1',current_date);
