-- Kenen biisi? | Suorita kerran uuden Supabase Free -projektin SQL Editorissa.
begin;
create schema if not exists biisi;
revoke all on schema biisi from public,anon,authenticated;
set local search_path=biisi,pg_catalog;

create table rooms(
 id uuid primary key default gen_random_uuid(), code text unique not null,
 host uuid not null, created timestamptz default now(), touched timestamptz default now(),
 phase text default 'lobby', round_no int default 0, pos int default 0,
 seq int default 1, locked boolean default false, paused boolean default false,
 deadline timestamptz, remaining interval, settings jsonb not null, deck text[], topic text
);
create table members(
 room uuid references rooms on delete cascade, uid uuid not null, pid uuid default gen_random_uuid() primary key,
 name text not null, face int, role text not null, status text not null, seen timestamptz default now(),
 joined timestamptz default clock_timestamp(), points int default 0,
 unique(room,uid)
);
create table songs(
 room uuid references rooms on delete cascade, n int, owner uuid, title text, artist text,
 ord int, primary key(room,n,owner)
);
create table guesses(
 room uuid references rooms on delete cascade, n int, pos int, voter uuid, choice uuid,
 primary key(room,n,pos,voter)
);
create table limits(uid uuid, act text, start_at timestamptz, hits int, primary key(uid,act));
create table public.biisi_updates(id uuid primary key references rooms on delete cascade, revision bigint default 0);
alter table public.biisi_updates enable row level security;
revoke all on public.biisi_updates from public,anon,authenticated;
grant select on public.biisi_updates to authenticated;
do $$
declare t text;
begin
 foreach t in array array['rooms','members','songs','guesses','limits'] loop
  execute format('alter table biisi.%I enable row level security',t);
 end loop;
end$$;
revoke all on all tables in schema biisi from public,anon,authenticated;

create function biisi.member_of(rid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from biisi.members where room=rid and uid=auth.uid() and status in ('ok','pending'))
$$;
revoke all on function biisi.member_of(uuid) from public,anon;
grant execute on function biisi.member_of(uuid) to authenticated;
create policy read_own_room on public.biisi_updates for select to authenticated using (biisi.member_of(id));

create function biisi.pin() returns text language plpgsql set search_path=pg_catalog,biisi as $$
declare pin text;
begin
 loop
  pin:=lpad(((('x'||substr(replace(gen_random_uuid()::text,'-',''),1,7))::bit(28)::int)%1000000)::text,6,'0');
  exit when not exists(select from rooms where code=pin);
 end loop;
 return pin;
end$$;

-- One transaction per action. Clients never receive the raw tables or Auth identifiers.
create function public.biisipeli(op text, args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,biisi as $$
declare
 u uuid:=auth.uid(); r rooms; me members; target members; tune songs;
 cfg jsonb:=args->'settings'; nm text:=trim(args->>'name'); kind text;
 song text:=trim(args->>'title'); artist_name text:=trim(args->>'artist');
 host_ok boolean; playing boolean; changed boolean:=false; result jsonb; info jsonb; visible jsonb;
 total int; done int; num int; secs int; cap int; window_size interval; who uuid;
 now_ms bigint:=floor(extract(epoch from now())*1000);
begin
 if u is null or op is null or args is null or jsonb_typeof(args)<>'object' or length(args::text)>45000 then raise exception 'Virheellinen pyyntö'; end if;
 if op in ('create','join') then
  cap:=case when op='create' then 3 else 10 end;
  window_size:=case when op='create' then interval '10 minutes' else interval '1 minute' end;
  insert into limits values(u,op,now(),1) on conflict(uid,act) do update set
   hits=case when limits.start_at<now()-window_size then 1 else limits.hits+1 end,
   start_at=case when limits.start_at<now()-window_size then now() else limits.start_at end returning hits into num;
  if num>cap then return jsonb_build_object('error','Liian monta yritystä. Kokeile myöhemmin.'); end if;
  kind:=case when op='join' and args->>'role'='display' then 'display'
             when op='create' and args->>'role'='director' then 'director' else 'player' end;
  if kind='display' then nm:='Yhteinen näyttö'; end if;
  if coalesce(length(nm),0) not between 1 and 22 or nm!~'[^[:space:]]' then raise exception 'Tarkista nimi'; end if;
 end if;
 if op='create' then
  if cfg is null or jsonb_typeof(cfg)<>'object' or length(cfg::text)>600 or
    not (cfg ?& array['rounds','listen','pick','guess','bonus','approve','mode','duplicates','max']) or
    (cfg->>'rounds')::int not between 1 and 20 or (cfg->>'max')::int not between 3 and 20 or
    cfg->>'mode' not in ('each','all') or
    (cfg->>'listen')::int not between 0 and 180 or (cfg->>'pick')::int not between 0 and 180 or (cfg->>'guess')::int not between 0 and 180 or
    cfg<>jsonb_strip_nulls(cfg) or jsonb_typeof(cfg->'approve')<>'boolean' or jsonb_typeof(cfg->'duplicates')<>'boolean' or jsonb_typeof(cfg->'bonus')<>'boolean'
    then raise exception 'Tarkista asetukset'; end if;
  select array_agg(t order by random()) into r.deck from
   (select distinct trim(value) t from jsonb_array_elements_text(args->'deck') where length(trim(value)) between 1 and 150 limit 300) pool;
  if coalesce(cardinality(r.deck),0)<(cfg->>'rounds')::int then raise exception 'Valitse lisää kategorioita'; end if;
  insert into rooms(code,host,settings,deck) values(biisi.pin(),u,cfg,r.deck) returning * into r;
  insert into public.biisi_updates(id) values(r.id);
  insert into members(room,uid,name,face,role,status) values(r.id,u,nm,coalesce((args->>'face')::int,0),kind,'ok');
 elsif op='join' then
  select * into r from rooms where code=args->>'code' for update;
 else
  select * into r from rooms where id=(args->>'room')::uuid and exists(select from members where room=rooms.id and uid=u) for update;
 end if;
 if r.id is null or r.touched<now()-interval '2 hours' or r.created<now()-interval '12 hours' then
  return jsonb_build_object('error','Huonetta ei löytynyt tai peli on päättynyt.', 'expired',true);
 end if;
 cfg:=r.settings;
 select * into me from members where room=r.id and uid=u;
 select count(*) into total from members where room=r.id and status='ok' and role='player';
 if me.pid is null and op='join' then
  if r.locked or r.phase<>'lobby' then return jsonb_build_object('error','Huone on lukittu.'); end if;
  if (select count(*) from members where room=r.id)>=48 or
   (kind='player' and total>=(cfg->>'max')::int) then return jsonb_build_object('error','Huone on täynnä.'); end if;
  if kind='player' and exists(select from members where room=r.id and status<>'out' and lower(name)=lower(nm)) then return jsonb_build_object('error','Nimi on jo käytössä.'); end if;
  insert into members(room,uid,name,face,role,status) values(r.id,u,nm,coalesce((args->>'face')::int,0),kind,
   case when kind='display' or (cfg->>'approve')::boolean then 'pending' else 'ok' end) returning * into me;
  changed:=true;
 end if;
 if me.pid is null or me.status='out' then return jsonb_build_object('error','Et ole mukana tässä huoneessa.', 'expired',true); end if;
 if me.seen<now()-interval '12 seconds' then update members set seen=now() where pid=me.pid; end if;
 host_ok:=r.host=u;
 playing:=me.role='player' and me.status='ok';
 if op not in ('state','create','join') then
  if not host_ok and op not in ('song','vote','claim','leave') then raise exception 'Vain isäntä voi tehdä tämän'; end if;
  if op not in ('leave','claim') and (args->>'seq')::int is distinct from r.seq then raise exception 'Pelitilanne muuttui. Päivitä näkymä.'; end if;
  if r.paused and op not in ('pause','leave','claim','transfer','close','kick') then raise exception 'Peli on tauolla'; end if;
  if op in ('approve','kick','transfer') then
   select * into target from members where room=r.id and pid=(args->>'pid')::uuid and status<>'out' and uid<>u;
   if target.pid is null then raise exception 'Pelaajaa ei löytynyt'; end if;
  end if;
  if op='close' then
   delete from rooms where id=r.id;
   return '{"expired":true}';
  elsif op='leave' or op='kick' then
   if op='leave' then
    if host_ok then raise exception 'Siirrä isännyys ensin'; end if;
    target:=me;
   end if;
   update members set status='out' where pid=target.pid;
  elsif op='approve' and r.phase='lobby' and target.status='pending' then
   if target.role='player' and total>=(cfg->>'max')::int then raise exception 'Huone on täynnä'; end if;
   update members set status='ok' where pid=target.pid;
  elsif op='transfer' and target.status='ok' and target.role='player' then
   r.host:=target.uid;
  elsif op='claim' and playing and not exists(select from members where room=r.id and uid=r.host and seen>now()-interval '90 seconds') then
   r.host:=u;
  elsif op='lock' and r.phase='lobby' then r.locked:=not r.locked;
  elsif op='pin' and r.phase='lobby' then r.code:=biisi.pin();
  elsif op='pause' and r.phase not in ('lobby','final') then
   if r.paused then r.deadline:=now()+r.remaining;
   else r.remaining:=greatest(r.deadline-now(),interval '0 seconds'); if r.deadline is null then r.remaining:=null; end if; r.deadline:=null; end if;
   r.paused:=not r.paused;
  elsif op='draw' and r.phase in ('lobby','board','draw') and r.round_no<(cfg->>'rounds')::int+(r.phase='draw')::int then
   if total<3 then raise exception 'Tarvitaan vähintään kolme pelaajaa'; end if;
   if r.phase<>'draw' then r.round_no:=r.round_no+1; end if;
   if cardinality(r.deck)<=(cfg->>'rounds')::int-r.round_no then raise exception 'Ei ylimääräisiä tehtäviä'; end if;
   r.locked:=true; r.pos:=0; r.phase:='draw'; r.topic:=r.deck[1]; r.deck:=r.deck[2:];
   update members set status='out' where room=r.id and status='pending';
  elsif op='pick' and r.phase='draw' then
   r.phase:='pick'; secs:=(cfg->>'pick')::int;
  elsif op='song' and playing and r.phase='pick' then
   if coalesce(length(song),0) not between 1 and 100 or coalesce(length(artist_name),0) not between 1 and 100 then raise exception 'Tarkista biisin tiedot'; end if;
   if not (cfg->>'duplicates')::boolean and exists(select from songs s where room=r.id and n=r.round_no
    and regexp_replace(lower(s.title),'[[:space:]]+',' ','g')=regexp_replace(lower(song),'[[:space:]]+',' ','g')
    and regexp_replace(lower(s.artist),'[[:space:]]+',' ','g')=regexp_replace(lower(artist_name),'[[:space:]]+',' ','g'))
    then raise exception 'Biisi on jo valittu'; end if;
   insert into songs values(r.id,r.round_no,me.pid,song,artist_name,null);
  elsif op='listen' and r.phase='pick' then
   delete from songs s where room=r.id and n=r.round_no and not exists(select from members where pid=s.owner and status='ok');
   with shuffled as (select owner,row_number() over(order by random()) idx from songs where room=r.id and n=r.round_no)
   update songs s set ord=idx from shuffled where s.room=r.id and s.n=r.round_no and s.owner=shuffled.owner;
   get diagnostics num=row_count;
   if num<3 then raise exception 'Tarvitaan vähintään kolme biisiä'; end if;
   r.phase:='listen';r.pos:=1;
  elsif op='timer' and r.phase='listen' then secs:=(cfg->>'listen')::int;
  elsif op='extra' and r.phase in ('pick','vote','listen') then r.deadline:=greatest(now(),r.deadline)+interval '30 seconds';
  elsif op='heard' and r.phase='listen' then
   if cfg->>'mode'='all' and exists(select from songs where room=r.id and n=r.round_no and ord>r.pos) then r.pos:=r.pos+1;
   else r.phase:='vote';secs:=(cfg->>'guess')::int; end if;
  elsif op='vote' and r.phase='vote' and playing then
   if exists(select from guesses where room=r.id and n=r.round_no and voter=me.pid and pos=r.pos) then raise exception 'Arvaus on jo lukittu'; end if;
   for tune in select * from songs where room=r.id and n=r.round_no and (ord=r.pos or cfg->>'mode'='all') loop
    who:=(args->'votes'->>tune.ord::text)::uuid;
    if tune.owner=me.pid then who:=me.pid;
    elsif who is null or who=me.pid or not exists(select from songs where room=r.id and n=r.round_no and owner=who) then raise exception 'Valitse pelaaja'; end if;
    if cfg->>'mode'='all' and exists(select from guesses where room=r.id and n=r.round_no and voter=me.pid and choice=who) then raise exception 'Valitse jokainen pelaaja vain kerran'; end if;
    insert into guesses values(r.id,r.round_no,tune.ord,me.pid,who);
   end loop;
  elsif op='show' and r.phase='vote' then
   if cfg->>'mode'='each' and exists(select from songs where room=r.id and n=r.round_no and ord>r.pos) then r.phase:='listen';r.pos:=r.pos+1;
   else r.phase:='reveal';r.pos:=1;end if;
  elsif op='next' and r.phase='reveal' then
   if exists(select from songs where room=r.id and n=r.round_no and ord>r.pos) then r.pos:=r.pos+1;
   else
    with correct as (
     select voter,choice,count(*) over(partition by choice) hits from guesses v join songs s
      on s.room=v.room and s.n=v.n and s.ord=v.pos where s.room=r.id and s.n=r.round_no and v.choice=s.owner and v.voter<>v.choice
    ), tally as (
     select m.pid,count(c.voter)::int hits,count(*) filter(where c.hits=1)::int solo from members m left join correct c on c.voter=m.pid
     where m.room=r.id and m.role='player' group by m.pid
    )
    update members m set points=points+t.hits+case when (cfg->>'bonus')::boolean then
     t.solo+2*(t.hits>0 and t.hits=(select count(*) from songs where room=r.id and n=r.round_no and owner<>t.pid))::int+
     (exists(select from songs where room=r.id and n=r.round_no and owner=t.pid) and not exists(select from correct where choice=t.pid))::int
     else 0 end from tally t where t.pid=m.pid;
    r.phase:='board';
   end if;
  elsif op='end' and r.phase='board' then r.phase:='final';
  else raise exception 'Toiminto ei ole sallittu'; end if;
  if op in ('draw','pick','listen','heard','show','next','end','timer','pause') then
   r.seq:=r.seq+1;
   if op<>'pause' then r.deadline:=now()+nullif(secs,0)*interval '1 second'; end if;
  end if;
  changed:=true;
 end if;
 if changed then
  update rooms set touched=now(),code=r.code,host=r.host,phase=r.phase,round_no=r.round_no,pos=r.pos,seq=r.seq,locked=r.locked,
   paused=r.paused,deadline=r.deadline,remaining=r.remaining,deck=r.deck,topic=r.topic where id=r.id;
  update public.biisi_updates set revision=revision+1 where id=r.id;
 end if;
 if op='leave' then return '{"expired":true}'; end if;
 if me.status='pending' then return jsonb_build_object('room',r.id,'phase','pending'); end if;
 host_ok:=r.host=u;
 select count(*) into total from members where room=r.id and status='ok' and role='player';
 result:=jsonb_build_object('room',r.id,'code',r.code,'me',me.pid,'host',host_ok,'playing',playing,
 'canClaim',playing and not host_ok and not exists(select from members where room=r.id and uid=r.host and seen>now()-interval '90 seconds'),
 'phase',r.phase,'seq',r.seq,'settings',cfg,'round',r.round_no,'pos',r.pos,'topic',r.topic,'locked',r.locked,
 'paused',r.paused,'clock',now_ms,'deadline',extract(epoch from r.deadline)*1000,'total',total,
 'people',(select jsonb_agg(jsonb_build_object('id',pid,'name',name,'face',face,'role',role,'status',status,'host',uid=r.host,
 'points',points,'away',seen<now()-interval '45 seconds') order by joined) from members where room=r.id and
 (status='ok' or (host_ok and status='pending') or (status='out' and r.phase<>'lobby' and role='player'))));
 if r.phase='pick' then
  select count(*) into done from songs s join members m on s.owner=m.pid where s.room=r.id and n=r.round_no and m.status='ok';
  result:=result||jsonb_build_object('done',done,'sent',exists(select from songs where room=r.id and n=r.round_no and owner=me.pid));
 end if;
 if r.phase in ('listen','vote','reveal') then
  select * into tune from songs where room=r.id and n=r.round_no and ord=r.pos;
  result:=result||jsonb_build_object('size',(select count(*) from songs where room=r.id and n=r.round_no),'title',tune.title,'artist',tune.artist);
 end if;
 if r.phase='vote' then
  select count(*) into done from guesses v join members m on v.voter=m.pid where v.room=r.id and n=r.round_no and pos=r.pos and m.status='ok';
  result:=result||jsonb_build_object('done',done,'sent',exists(select from guesses where room=r.id and n=r.round_no and voter=me.pid and pos=r.pos));
  if playing then
   result:=result||jsonb_build_object(
   'options',(select jsonb_agg(owner order by owner) from songs where room=r.id and n=r.round_no),
   'tracks',(select jsonb_agg(jsonb_build_object('ord',ord,'title',title,'artist',artist,'own',owner=me.pid) order by ord)
    from songs where room=r.id and n=r.round_no and (ord=r.pos or cfg->>'mode'='all')));
  end if;
 end if;
 if r.phase='reveal' then
  result:=result||jsonb_build_object('owner',tune.owner,'votes',coalesce((select jsonb_object_agg(voter,choice) from guesses
    where room=r.id and n=r.round_no and pos=r.pos and voter<>tune.owner),'{}'));
 end if;
 if r.phase='final' then
  result:=result||jsonb_build_object('summary',(select jsonb_agg(jsonb_build_object('title',s.title,'artist',s.artist,'owner',s.owner,
   'correct',(select coalesce(jsonb_agg(voter),'[]') from guesses where room=r.id and n=s.n and pos=s.ord and choice=s.owner and voter<>s.owner))
   order by s.n,s.ord) from songs s where room=r.id));
 end if;
 return result;
end$$;
revoke all on function public.biisipeli(text,jsonb) from public,anon;
grant execute on function public.biisipeli(text,jsonb) to authenticated;

-- Supabase: turn on change notifications for the revision counter only.
alter publication supabase_realtime add table public.biisi_updates;
create extension if not exists pg_cron;
select cron.schedule('biisipeli-cleanup','*/15 * * * *',$cleanup$
 delete from biisi.rooms where touched<now()-interval '2 hours' or created<now()-interval '12 hours';
 delete from biisi.limits where start_at<now()-interval '1 day';
$cleanup$);
commit;
