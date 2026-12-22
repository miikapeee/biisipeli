-- Kenen biisi? | Vain pelin omaan Supabase-projektiin v2-päivityksen jälkeen.
-- Poistaa myös vanhat, peliin kuulumattomat anonyymit testitilit.
-- Älä aja jaetussa projektissa. Suorita tiedosto kokonaisena SQL Editorissa.
begin;
set local search_path = pg_catalog, biisi;

-- Yksityinen toteutus. Julkinen rajapinta tarkistaa myös jo myönnetyt JWT:t.
do $$
begin
 if to_regprocedure('biisi.biisipeli(text,jsonb)') is null then
  alter function public.biisipeli(text,jsonb) set schema biisi;
 end if;
end $$;
revoke all on function biisi.biisipeli(text,jsonb) from public,anon,authenticated;

create or replace function public.biisipeli(op text, args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
begin
 -- Lukko estää samanaikaisen poiston kesken liittymisen.
 perform 1 from auth.users where id=auth.uid() for key share;
 if not found then
  return jsonb_build_object('expired',true,'deleted',true,'error','Peli-istunto on päättynyt.');
 end if;
 return biisi.biisipeli(op,args);
end $$;
revoke all on function public.biisipeli(text,jsonb) from public,anon,authenticated;
grant execute on function public.biisipeli(text,jsonb) to authenticated;

-- Käytetään olemassa olevaa suojattua aikaleimataulua. Ei nimiä tai IP-osoitteita.
create or replace function biisi.after_room() returns trigger
language plpgsql set search_path=pg_catalog as $$
begin
 insert into biisi.limits(uid,act,start_at,hits) values(old.uid,'closed',now(),0)
 on conflict (uid,act) do update set start_at=excluded.start_at;
 return old;
end $$;
revoke all on function biisi.after_room() from public,anon,authenticated;
drop trigger if exists after_room on biisi.members;
create trigger after_room after delete on biisi.members
 for each row execute function biisi.after_room();

create index if not exists members_uid_idx on biisi.members(uid);
create or replace function biisi.cleanup() returns jsonb
language plpgsql set search_path=pg_catalog as $$
declare
 candidate uuid;
 removed int:=0;
 rooms_removed int;
 sessions_removed int:=0;
begin
 delete from biisi.rooms where touched < now()-interval '2 hours' or created < now()-interval '12 hours';
 get diagnostics rooms_removed = row_count;

 -- Säilytä kaikki huoneen tunnukset, myös odottajat, näytöt ja poistuneet.
 -- Ilman huonetta jääneille kirjautumisille ja vanhoille testeille tunnin suoja-aika.
 for candidate in
  select u.id from auth.users u
  left join biisi.limits c on c.uid=u.id and c.act='closed'
  where u.is_anonymous is true
    and coalesce(c.start_at + interval '15 minutes',
                 greatest(u.created_at,u.last_sign_in_at) + interval '1 hour') <= now()
    and not exists(select from biisi.members m where m.uid=u.id)
    and not exists(select from biisi.rooms r where r.host=u.id)
  for update of u skip locked
 loop
  -- Tarkista jäsenyys lukon saamisen jälkeen uudesta tilannekuvasta.
  if exists(select from biisi.members where uid=candidate)
     or exists(select from biisi.rooms where host=candidate)
     or exists(select from biisi.limits where uid=candidate and act='closed'
               and start_at>now()-interval '15 minutes') then
   continue;
  end if;
  sessions_removed:=sessions_removed+(select count(*) from auth.sessions where user_id=candidate);
  delete from auth.users where id=candidate and is_anonymous is true;
  if found then
   if exists(select from auth.sessions where user_id=candidate) then
    raise exception 'Istunnon poisto epäonnistui. Muutokset perutaan.';
   end if;
   delete from biisi.limits where uid=candidate;
   removed:=removed+1;
  end if;
 end loop;
 delete from biisi.limits where start_at<=now()-interval '1 hour';
 delete from cron.job_run_details d using cron.job j
 where j.jobname='biisipeli-cleanup' and j.username=current_user and j.jobid=d.jobid
   and d.end_time<now()-interval '24 hours';
 return jsonb_build_object('poistetut_huoneet',rooms_removed,'poistetut_testi_tai_pelitilit',removed,
   'poistetut_istunnot',sessions_removed,'huoneita_jaljella',(select count(*) from biisi.rooms),
   'anonyymeja_jaljella',(select count(*) from auth.users where is_anonymous is true));
end $$;
revoke all on function biisi.cleanup() from public,anon,authenticated;

-- Samanniminen ajastus korvaa vanhan. Aja siivous myös heti.
select cron.schedule('biisipeli-cleanup','*/15 * * * *','select biisi.cleanup();');
select biisi.cleanup() as siivoustulos;
commit;
