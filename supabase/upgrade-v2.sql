-- Kenen biisi? v2. Suorita kerran olemassa olevassa peliprojektissa.
-- Säilyttää käynnissä olevat pelit, taulujen RLS-säännöt ja siivouksen.
begin;
set local search_path=biisi,pg_catalog;
alter table rooms add column if not exists pool text[],
 add column if not exists finalists uuid[],
 add column if not exists started_at timestamptz default now(),
 add column if not exists ready_at timestamptz,
 add column if not exists paused_at timestamptz,
 add column if not exists match_no int default 1,
 add column if not exists ledger jsonb default '[]';
alter table songs add column if not exists skipped boolean not null default false;
create or replace function biisi.validate_rules(cfg jsonb) returns void language plpgsql set search_path=pg_catalog as $$
declare k text;
begin
 if cfg is null or jsonb_typeof(cfg)<>'object' or length(cfg::text)>2600 or
 not (cfg ?& array['rounds','listen','pick','guess','bonus','approve','mode','duplicates','max']) or
 cfg<>jsonb_strip_nulls(cfg) or cfg->>'mode' not in ('each','all') or
 (cfg->>'rounds')::int not between 0 and 20 or (cfg->>'max')::int not between 3 and 20
 then raise exception 'Tarkista pelin asetukset.'; end if;
 foreach k in array array['pick','listen','guess','rounds','max','delay','drawTime','revealTime','hit','miss','solo','perfect','unknown','known','volume'] loop
  if cfg?k and (jsonb_typeof(cfg->k)<>'number' or (cfg->>k)::int not between 0 and
    case when k in ('hit','miss','solo','perfect','unknown','known') then 10 else 180 end) then raise exception 'Tarkista pelin numeroarvot.'; end if;
 end loop;
 foreach k in array array['approve','bonus','duplicates','hide','edit','skip','tie','keep','auto','autoListen','autoReveal','autoNext','expire','reroll','fun','personal','awards','stats','tvScores','motion','tvSound','tvBg','confetti','showRank','wake','sound'] loop
  if cfg?k and jsonb_typeof(cfg->k)<>'boolean' then raise exception 'Tarkista valinnat.'; end if;
 end loop;
end$$;
revoke all on function biisi.validate_rules(jsonb) from public,anon,authenticated;

-- Only the game function calls this. Each round is settled under the room lock.
create or replace function biisi.settle(r rooms) returns jsonb language plpgsql set search_path=pg_catalog,biisi as $$
declare cfg jsonb:=r.settings; breakdown jsonb; bonus_on boolean:=(cfg->>'bonus')::boolean and r.finalists is null;
begin
 with ballots as (
  select v.voter, s.owner, v.choice=s.owner ok, count(*) filter(where v.choice=s.owner) over(partition by s.owner) hits
  from guesses v join songs s on s.room=v.room and s.n=v.n and s.ord=v.pos
  where s.room=r.id and s.n=r.round_no and not s.skipped and v.voter<>s.owner
 ), tally as (
  select m.pid,
   (select count(*) from ballots where voter=m.pid and ok) good,
   (select count(*) from ballots where voter=m.pid and not ok) bad,
   (select count(*) from ballots where voter=m.pid and ok and hits=1) sole,
   (select count(*) from ballots where owner=m.pid and ok) recognized,
   (select count(*) from ballots where owner=m.pid) attempts,
   (select count(*) from songs where room=r.id and n=r.round_no and not skipped and owner<>m.pid) possible,
   (select count(*) from members where room=r.id and status='ok' and role='player' and pid<>m.pid) others
  from members m where m.room=r.id and m.role='player' and m.status='ok'
 ), parts as (
  select pid,good,bad,possible,sole,
   case when r.finalists is null then good*coalesce((cfg->>'hit')::int,1)-bad*coalesce((cfg->>'miss')::int,0)
        when pid=any(r.finalists) then good else 0 end base,
   case when bonus_on then
    sole*coalesce((cfg->>'solo')::int,1)
    +(good>0 and good=possible)::int*coalesce((cfg->>'perfect')::int,2)
    +(recognized=0 and attempts>0)::int*coalesce((cfg->>'unknown')::int,1)
    +(recognized=others and others>0)::int*coalesce((cfg->>'known')::int,0)
   else 0 end bonus
  from tally
 )
 select coalesce(jsonb_object_agg(pid,to_jsonb(parts)-'pid'),'{}') into breakdown from parts;
 update members set points=points+(breakdown->pid::text->>'base')::int+(breakdown->pid::text->>'bonus')::int
 where room=r.id and breakdown?pid::text;
 return breakdown;
end$$;
revoke all on function biisi.settle(rooms) from public,anon,authenticated;

-- One transaction per action. Clients never receive the raw tables or Auth identifiers.
create or replace function public.biisipeli(op text, args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,biisi as $$
declare
 u uuid:=auth.uid(); r rooms; me members; target members; tune songs;
 cfg jsonb:=args->'settings'; nm text:=trim(args->>'name'); kind text;
 song text:=trim(args->>'title'); artist_name text:=trim(args->>'artist');
 host_ok boolean; playing boolean; changed boolean:=false; result jsonb; info jsonb; visible jsonb;
 total int; done int; num int; secs int; cap int; window_size interval; who uuid;
 now_ms bigint:=floor(extract(epoch from now())*1000);
 leaders uuid[]; new_deck text[]; last_available int; stage_done int;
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
  perform biisi.validate_rules(cfg);
  select array_agg(t order by random()) into r.deck from
   (select distinct trim(value) t from jsonb_array_elements_text(args->'deck') where length(trim(value)) between 1 and 150 limit 300) pool;
  if coalesce(cardinality(r.deck),0)<greatest(1,(cfg->>'rounds')::int) then raise exception 'Valitse lisää kategorioita.'; end if;
  insert into rooms(code,host,settings,deck,pool) values(biisi.pin(),u,cfg,r.deck,r.deck) returning * into r;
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
  if op='rematch' and r.phase='final' then
   if args?'settings' then
    cfg:=args->'settings'; perform biisi.validate_rules(cfg);
    if (cfg->>'max')::int<total then raise exception 'Nosta pelaajarajaa.'; end if;
    select array_agg(t order by random()) into new_deck from
     (select distinct trim(value) t from jsonb_array_elements_text(args->'deck') where length(trim(value)) between 1 and 150 limit 300) pool;
    r.pool:=new_deck;
   end if;
   r.pool:=coalesce(r.pool,r.deck);
   if coalesce(cardinality(r.pool),0)<greatest(1,(cfg->>'rounds')::int) then raise exception 'Valitse lisää kategorioita.'; end if;
   select array_agg(t order by case when coalesce((cfg->>'keep')::boolean,true) and t=any(r.deck) then 0 else 1 end,random()) into new_deck from unnest(r.pool) t;
   r.deck:=new_deck;r.settings:=cfg;
   delete from guesses where room=r.id;
   delete from songs where room=r.id;
   update members set points=0 where room=r.id;
   r.round_no:=0;r.phase:='lobby';r.pos:=0;r.locked:=false;r.topic:=null;r.finalists:=null;r.ledger:='[]';r.match_no:=r.match_no+1;
  elsif op='pace' and r.phase not in ('final','lobby') then
   select cfg||coalesce(jsonb_object_agg(key,value),'{}') into cfg from jsonb_each(args->'settings')
   where key in ('auto','autoListen','autoReveal','delay','revealTime','listen','pick','guess','expire','autoNext');
   perform biisi.validate_rules(cfg);r.settings:=cfg;
  elsif op='close' then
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
   if r.paused then
    r.started_at:=r.started_at+(now()-r.paused_at);
    r.ready_at:=r.ready_at+(now()-r.paused_at);
   else r.paused_at:=now();end if;
   if r.paused then r.deadline:=now()+r.remaining;
   else r.remaining:=greatest(r.deadline-now(),interval '0 seconds'); if r.deadline is null then r.remaining:=null; end if; r.deadline:=null; end if;
   r.paused:=not r.paused;
  elsif op in ('draw','tie') and r.phase in ('lobby','board','draw') then
   if total<3 then raise exception 'Peliin tarvitaan vähintään kolme pelaajaa.'; end if;
   if op='tie' then
    if r.phase<>'board' or not coalesce((cfg->>'tie')::boolean,true) then raise exception 'Ratkaisukierrosta ei voi aloittaa.'; end if;
    select array_agg(pid) into leaders from members where room=r.id and role='player' and status='ok'
     and points=(select max(points) from members where room=r.id and role='player' and status='ok');
    if cardinality(leaders)<2 then raise exception 'Peli ei päättynyt tasan.'; end if;
    r.finalists:=leaders;
   elsif r.phase='board' and (r.finalists is not null or ((cfg->>'rounds')::int>0 and r.round_no>=(cfg->>'rounds')::int)) then
    raise exception 'Kaikki kierrokset on pelattu.';
   elsif r.phase='draw' and not coalesce((cfg->>'reroll')::boolean,true) then raise exception 'Uusi arvonta ei ole käytössä.';
   end if;
   if r.phase<>'draw' then r.round_no:=r.round_no+1; end if;
   if cardinality(r.deck)=0 and (r.finalists is not null or (cfg->>'rounds')::int=0) then
    select array_agg(t order by random()) into r.deck from unnest(r.pool) t;
   end if;
   if coalesce(cardinality(r.deck),0)<=greatest(0,(cfg->>'rounds')::int-r.round_no) and r.finalists is null then raise exception 'Loput tehtävät tarvitaan seuraaville kierroksille.'; end if;
   if coalesce(cardinality(r.deck),0)=0 then raise exception 'Tehtävät loppuivat.'; end if;
   r.locked:=true; r.pos:=0; r.phase:='draw'; r.topic:=r.deck[1]; r.deck:=r.deck[2:];
   update members set status='out' where room=r.id and status='pending';
  elsif op='pick' and r.phase='draw' then
   r.phase:='pick'; secs:=(cfg->>'pick')::int;
  elsif op='song' and playing and r.phase='pick' then
   if coalesce(length(song),0) not between 1 and 100 or coalesce(length(artist_name),0) not between 1 and 100 then raise exception 'Tarkista biisin tiedot'; end if;
   if exists(select from songs where room=r.id and n=r.round_no and owner=me.pid) and
      (not coalesce((cfg->>'edit')::boolean,false) or r.ready_at is not null) then raise exception 'Biisivalinnat on jo lukittu.'; end if;
   if not (cfg->>'duplicates')::boolean and exists(select from songs s where room=r.id and n=r.round_no and s.owner<>me.pid
    and regexp_replace(lower(s.title),'[[:space:]]+',' ','g')=regexp_replace(lower(song),'[[:space:]]+',' ','g')
    and regexp_replace(lower(s.artist),'[[:space:]]+',' ','g')=regexp_replace(lower(artist_name),'[[:space:]]+',' ','g'))
    then raise exception 'Biisi on jo valittu'; end if;
   insert into songs(room,n,owner,title,artist) values(r.id,r.round_no,me.pid,song,artist_name)
    on conflict(room,n,owner) do update set title=excluded.title,artist=excluded.artist;
  elsif op='listen' and r.phase='pick' then
   delete from songs s where room=r.id and n=r.round_no and not exists(select from members where pid=s.owner and status='ok');
   with shuffled as (select owner,row_number() over(order by random()) idx from songs where room=r.id and n=r.round_no)
   update songs s set ord=idx from shuffled where s.room=r.id and s.n=r.round_no and s.owner=shuffled.owner;
   get diagnostics num=row_count;
   if num<3 then raise exception 'Tarvitaan vähintään kolme biisiä'; end if;
   r.phase:='listen';r.pos:=1;
  elsif op='timer' and r.phase='listen' then secs:=(cfg->>'listen')::int;
  elsif op='extra' and r.phase in ('pick','vote','listen') then r.deadline:=greatest(now(),r.deadline)+interval '30 seconds';
  elsif op='skip' and r.phase='listen' and coalesce((cfg->>'skip')::boolean,false) then
   update songs set skipped=true where room=r.id and n=r.round_no and ord=r.pos;
   if exists(select from songs where room=r.id and n=r.round_no and ord>r.pos) then r.pos:=r.pos+1;
   else
    select max(ord) into last_available from songs where room=r.id and n=r.round_no and not skipped;
    if last_available is null then
     r.phase:='board';r.ledger:=r.ledger||jsonb_build_array(biisi.settle(r));
    elsif cfg->>'mode'='all' then r.phase:='vote';r.pos:=last_available;secs:=(cfg->>'guess')::int;
    else r.phase:='reveal';select min(ord) into r.pos from songs where room=r.id and n=r.round_no and not skipped;
    end if;
   end if;
  elsif op='heard' and r.phase='listen' then
   if cfg->>'mode'='all' and exists(select from songs where room=r.id and n=r.round_no and ord>r.pos) then r.pos:=r.pos+1;
   else r.phase:='vote';secs:=(cfg->>'guess')::int; end if;
  elsif op='vote' and r.phase='vote' and playing then
   if exists(select from guesses where room=r.id and n=r.round_no and voter=me.pid and pos=r.pos) then raise exception 'Arvaus on jo lukittu'; end if;
   for tune in select * from songs where room=r.id and n=r.round_no and not skipped and (ord=r.pos or cfg->>'mode'='all') loop
    who:=(args->'votes'->>tune.ord::text)::uuid;
    if tune.owner=me.pid then who:=me.pid;
    elsif who is null or who=me.pid or not exists(select from songs where room=r.id and n=r.round_no and owner=who) then raise exception 'Valitse pelaaja'; end if;
    if cfg->>'mode'='all' and not coalesce((cfg->>'hide')::boolean,false) and exists(select from guesses where room=r.id and n=r.round_no and voter=me.pid and choice=who) then raise exception 'Valitse jokainen pelaaja vain kerran'; end if;
    insert into guesses values(r.id,r.round_no,tune.ord,me.pid,who);
   end loop;
  elsif op='show' and r.phase='vote' then
   if cfg->>'mode'='each' and exists(select from songs where room=r.id and n=r.round_no and ord>r.pos) then r.phase:='listen';r.pos:=r.pos+1;
   else r.phase:='reveal';select min(ord) into r.pos from songs where room=r.id and n=r.round_no and not skipped;end if;
  elsif op='next' and r.phase='reveal' then
   select min(ord) into last_available from songs where room=r.id and n=r.round_no and not skipped and ord>r.pos;
   if last_available is not null then r.pos:=last_available;
   else
    r.ledger:=r.ledger||jsonb_build_array(biisi.settle(r));
    r.phase:='board';
   end if;
  elsif op='end' and r.phase='board' then r.phase:='final';
  else raise exception 'Toiminto ei ole sallittu'; end if;
  if op in ('draw','pick','listen','heard','show','next','end','timer','pause','skip','tie','rematch','pace','extra') then
   r.seq:=r.seq+1;
   if op not in ('pause','pace','extra') then
    r.started_at:=clock_timestamp(); r.ready_at:=null;
    r.deadline:=now()+nullif(secs,0)*interval '1 second';
   end if;
  end if;
  changed:=true;
 end if;
 if changed then
  if r.phase in ('pick','vote') then
   select count(*) into total from members where room=r.id and role='player' and status='ok';
   if r.phase='pick' then
    select count(*) into stage_done from songs s join members m on s.owner=m.pid where s.room=r.id and n=r.round_no and m.status='ok';
   else
    select count(*) into stage_done from guesses v join members m on v.voter=m.pid where v.room=r.id and n=r.round_no and pos=r.pos and m.status='ok';
   end if;
   if stage_done=total then r.ready_at:=coalesce(r.ready_at,clock_timestamp());else r.ready_at:=null;end if;
  end if;
  update rooms set touched=now(),code=r.code,host=r.host,phase=r.phase,round_no=r.round_no,pos=r.pos,seq=r.seq,locked=r.locked,
   pool=r.pool,settings=r.settings,started_at=r.started_at,paused_at=r.paused_at,ready_at=r.ready_at,ledger=r.ledger,match_no=r.match_no,finalists=r.finalists,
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
 result:=result||jsonb_build_object('v',2,'match',r.match_no,'started',extract(epoch from r.started_at)*1000,
  'ready',extract(epoch from r.ready_at)*1000,'finalists',r.finalists,'last',r.ledger->-1);
 if r.phase='pick' then
  select count(*) into done from songs s join members m on s.owner=m.pid where s.room=r.id and n=r.round_no and m.status='ok';
  result:=result||jsonb_build_object('done',done,'sent',exists(select from songs where room=r.id and n=r.round_no and owner=me.pid));
 end if;
 if r.phase in ('listen','vote','reveal') then
  select * into tune from songs where room=r.id and n=r.round_no and ord=r.pos;
  result:=result||jsonb_build_object('size',(select count(*) from songs where room=r.id and n=r.round_no and (r.phase='listen' or not skipped)),
   'index',(select count(*) from songs where room=r.id and n=r.round_no and ord<=r.pos and (r.phase='listen' or not skipped)),
   'title',tune.title,'artist',tune.artist);
 end if;
 if r.phase='vote' then
  select count(*) into done from guesses v join members m on v.voter=m.pid where v.room=r.id and n=r.round_no and pos=r.pos and m.status='ok';
  result:=result||jsonb_build_object('done',done,'sent',exists(select from guesses where room=r.id and n=r.round_no and voter=me.pid and pos=r.pos));
  if playing then
   result:=result||jsonb_build_object(
   'options',(select jsonb_agg(owner order by owner) from songs where room=r.id and n=r.round_no),
   'tracks',(select jsonb_agg(jsonb_build_object('ord',ord,'title',title,'artist',artist,'own',owner=me.pid and not coalesce((cfg->>'hide')::boolean,false)) order by ord)
    from songs where room=r.id and n=r.round_no and not skipped and (ord=r.pos or cfg->>'mode'='all')));
  end if;
 end if;
 if r.phase='reveal' then
  result:=result||jsonb_build_object('owner',tune.owner,'votes',coalesce((select jsonb_object_agg(voter,choice) from guesses
    where room=r.id and n=r.round_no and pos=r.pos and voter<>tune.owner),'{}'));
 end if;
 if r.phase='final' then
  result:=result||jsonb_build_object('ledger',r.ledger,'summary',coalesce((select jsonb_agg(jsonb_build_object('title',s.title,'artist',s.artist,'owner',s.owner,
   'round',s.n,'answers',(select coalesce(jsonb_object_agg(voter,choice),'{}') from guesses where room=r.id and n=s.n and pos=s.ord and voter<>s.owner),
   'correct',(select coalesce(jsonb_agg(voter),'[]') from guesses where room=r.id and n=s.n and pos=s.ord and choice=s.owner and voter<>s.owner))
   order by s.n,s.ord) from songs s where room=r.id and not skipped),'[]'));
 end if;
 return result;
end$$;
revoke all on function public.biisipeli(text,jsonb) from public,anon;
grant execute on function public.biisipeli(text,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
