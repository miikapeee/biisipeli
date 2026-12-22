-- Vain luku. Ei näytä käyttäjätunnisteita, IP-osoitteita tai huoneiden tietoja.
with job as (
 select jobid,active,command from cron.job
 where jobname='biisipeli-cleanup' and username=current_user
), latest as (
 select d.status,d.end_time from cron.job_run_details d join job j using(jobid)
 where d.command=j.command and d.end_time is not null
 order by d.end_time desc limit 1
)
select
 exists(select from job where active and command='select biisi.cleanup();') as ajastus_kaytossa,
 (select status from latest) as viimeisin_tila,
 (select end_time from latest) as viimeisin_ajo,
 (select count(*) from biisi.rooms) as huoneita,
 (select count(*) from auth.users where is_anonymous is true) as anonyymeja,
 (select count(*) from auth.sessions s join auth.users u on u.id=s.user_id where u.is_anonymous is true) as anonyymeja_istuntoja,
 (select count(*) from auth.users u left join biisi.limits c on c.uid=u.id and c.act='closed'
  where u.is_anonymous is true and not exists(select from biisi.members where uid=u.id)
   and not exists(select from biisi.rooms where host=u.id)
   and coalesce(c.start_at+interval '15 minutes', greatest(u.created_at,u.last_sign_in_at)+interval '1 hour')<=now()
 ) as poistoa_odottavia;
