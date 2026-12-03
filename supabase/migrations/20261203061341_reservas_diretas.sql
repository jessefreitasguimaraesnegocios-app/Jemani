-- The public link selects a company. Authorization always comes from the session.
create schema if not exists jemani_private;
revoke all on schema jemani_private from public;
grant usage on schema jemani_private to authenticated, service_role;
alter table public.companies add column slug_reservas text unique;
create function jemani_private.slug_empresa() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op = 'UPDATE' and old.slug_reservas is not null then
    new.slug_reservas := old.slug_reservas;
  else
    new.slug_reservas := coalesce(nullif(trim(both '-' from regexp_replace(lower(left(new.nome_comercial,80)), '[^a-z0-9]+','-','g')),''),'empresa') || '-' || replace(new.id::text,'-','');
  end if;
  return new;
end $$;
create trigger reservas_slug before insert or update of slug_reservas on public.companies
for each row execute function jemani_private.slug_empresa();
update public.companies set slug_reservas=null;
alter table public.companies alter column slug_reservas set not null;

alter table public.trips
  add column canal_reserva text not null default 'marketplace',
  add column empresa_destino_id uuid references public.companies,
  add column empresa_destino_nome text,
  add constraint reserva_canal_destino check (
    (canal_reserva='marketplace' and empresa_destino_id is null and empresa_destino_nome is null)
    or (canal_reserva='direta' and empresa_destino_id is not null and empresa_destino_nome is not null
        and (empresa_id is null or empresa_id=empresa_destino_id)));
create index trips_empresa_destino on public.trips(empresa_destino_id) where canal_reserva='direta';

create function public.empresa_reserva_direta(p_slug text)
returns table(id uuid,nome_comercial text,slug_reservas text)
language sql stable security definer set search_path='' as $$
  select c.id,c.nome_comercial,c.slug_reservas from public.companies c where
  c.slug_reservas=p_slug and c.status='ativa' and c.habilitada_receber
  and exists(select 1 from public.profiles p where p.id=c.usuario_id and p.ativo and p.tipo='empresa');
$$;
revoke all on function public.empresa_reserva_direta(text) from public;
grant execute on function public.empresa_reserva_direta(text) to anon,authenticated;

create function public.empresa_direta_elegivel(p_empresa uuid,p_viagem uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.companies c join public.trips t on t.id=p_viagem
 join public.vehicle_categories cat on cat.id=t.categoria_id and cat.ativo
 join public.profiles p on p.id=c.usuario_id and p.tipo='empresa' and p.ativo
 where c.id=p_empresa and c.status='ativa' and c.habilitada_receber
 and (coalesce(cardinality(c.categorias_ids),0)=0 or t.categoria_id=any(c.categorias_ids))
 and public.empresa_pode_receber_corrida(c.id,t.id));
$$;
revoke all on function public.empresa_direta_elegivel(uuid,uuid) from public,anon,authenticated;

create function jemani_private.membro(p_empresa uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.profiles p where p.id=auth.uid() and p.ativo and p.tipo='empresa'
  and (exists(select from public.companies c where c.id=p_empresa and c.usuario_id=p.id)
    or exists(select from public.company_users u where u.company_id=p_empresa and u.user_id=p.id)));
$$;
create function jemani_private.pode_ver(t public.trips) returns boolean language sql stable security definer set search_path='' as $$
 select t.canal_reserva='marketplace' or exists(select from public.profiles p where p.id=auth.uid() and p.ativo and
   (p.tipo='admin' or p.id=t.cliente_id or jemani_private.membro(t.empresa_destino_id)
    or (p.tipo='motorista' and exists(select from public.drivers d where d.id=t.motorista_id and d.usuario_id=p.id))));
$$;
create function jemani_private.acesso_relacionado(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select from public.trips t where t.id=p_id and not jemani_private.pode_ver(t));
$$;
create policy isolamento_direta on public.trips as restrictive to authenticated using(jemani_private.pode_ver(trips)) with check(jemani_private.pode_ver(trips));
create policy leitura_direta on public.trips for select to authenticated using(canal_reserva='direta' and jemani_private.pode_ver(trips));
create policy leitura_empresa_vinculada on public.companies for select to authenticated using(jemani_private.membro(id));
create policy oferta_empresa_vinculada on public.trip_assignments for select to authenticated using(jemani_private.membro(empresa_id));

do $$
declare r record;
begin
 for r in select * from (values
 ('trip_status_history','viagem_id'),('trip_assignments','viagem_id'),('payments','booking_id'),
 ('commissions','viagem_id'),('reviews','viagem_id'),('trip_extensions','viagem_id'),
 ('trip_hourly_alerts','viagem_id'),('distribution_attempts','viagem_id'),('trip_offer_invites','viagem_id'),
 ('trip_auto_acceptances','viagem_id'),('audit_logs','entidade_id')) x(tab,col)
 loop
   execute format('create policy isolamento_direta on public.%I as restrictive to authenticated using(jemani_private.acesso_relacionado(%I)) with check(jemani_private.acesso_relacionado(%I))',r.tab,r.col,r.col);
 end loop;
end $$;
create or replace function public.viagem_campos_identidade(p_id uuid)
returns table(cliente_id uuid,empresa_id uuid,motorista_id uuid) language sql stable security definer set search_path='' as $$
 select t.cliente_id,t.empresa_id,t.motorista_id from public.trips t where t.id=p_id and jemani_private.pode_ver(t);
$$;

create function jemani_private.integridade_viagem() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' and (new.canal_reserva,new.empresa_destino_id,new.empresa_destino_nome)
   is distinct from (old.canal_reserva,old.empresa_destino_id,old.empresa_destino_nome)
   and (old.canal_reserva='direta' or current_user in ('anon','authenticated')) then
   raise exception 'Canal e destino da reserva são imutáveis';
 end if;
 if new.canal_reserva='direta' then
   if tg_op='INSERT' and current_user in ('anon','authenticated') then raise exception 'Utilize o link de reserva'; end if;
   if tg_op='UPDATE' and old.canal_reserva='direta' and auth.uid() is not null and not jemani_private.pode_ver(old) then
     raise exception 'Reserva indisponível';
   end if;
   if tg_op='UPDATE' and (new.id,new.cliente_id) is distinct from (old.id,old.cliente_id) then raise exception 'Titular imutável'; end if;
   if new.motorista_id is not null and not exists(select from public.drivers d where d.id=new.motorista_id and d.empresa_id=new.empresa_id)
     or new.veiculo_id is not null and not exists(select from public.vehicles v where v.id=new.veiculo_id and v.empresa_id=new.empresa_id) then
     raise exception 'Equipe inválida';
   end if;
   if tg_op='UPDATE' and (new.empresa_id,new.motorista_id,new.veiculo_id) is distinct from
     (old.empresa_id,old.motorista_id,old.veiculo_id) and auth.uid() is not null
     and not (jemani_private.membro(new.empresa_destino_id) or public.eh_admin()) then raise exception 'Atribuição não autorizada'; end if;
   if tg_op='UPDATE' and old.empresa_id is null and new.empresa_id is not null and
     (current_user in ('authenticated','anon') or new.veiculo_id is null or old.payment_status<>'paid'
       or old.status not in ('paid','aguardando_empresa','oferta_enviada')) then raise exception 'Aceite inválido'; end if;
 end if;
 return new;
end $$;
create trigger integridade_reserva before insert or update on public.trips for each row execute function jemani_private.integridade_viagem();

create function jemani_private.integridade_oferta() returns trigger language plpgsql set search_path='' as $$
declare t public.trips;
begin
 if tg_op='UPDATE' and (old.viagem_id,old.empresa_id) is distinct from (new.viagem_id,new.empresa_id) then raise exception 'Oferta imutável';end if;
 select * into t from public.trips where id=new.viagem_id;
 if t.canal_reserva='direta' and (tg_table_name='trip_offer_invites' or t.empresa_destino_id<>new.empresa_id
     or current_user in ('authenticated','anon') or t.payment_status<>'paid'
     or (tg_op='UPDATE' and old.status in ('recusada','expirada') and new.status='oferecida')) then
   raise exception 'Oferta incompatível com a reserva direta';
 end if;
 return new;
end $$;
create trigger integridade_oferta before insert or update on public.trip_assignments for each row execute function jemani_private.integridade_oferta();
create function jemani_private.bloquear_convite() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.trips where id=new.viagem_id and canal_reserva='direta') then raise exception 'Reserva direta sem convite externo';end if;
 return new;
end $$;
create trigger integridade_convite before insert or update on public.trip_offer_invites for each row execute function jemani_private.bloquear_convite();

create function public.criar_viagem_direta(
  p_slug text,
  p_categoria_id uuid,
  p_modalidade text,
  p_origem text,
  p_destino text,
  p_data_viagem date,
  p_horario time,
  p_passageiros integer,
  p_origem_lat double precision default null,
  p_origem_lng double precision default null,
  p_destino_lat double precision default null,
  p_destino_lng double precision default null,
  p_origem_place_id text default null,
  p_destino_place_id text default null,
  p_duracao_minutos integer default null,
  p_malas integer default null,
  p_numero_voo text default null,
  p_nome_passageiro text default null,
  p_observacoes text default null,
  p_id uuid default null
)
returns public.trips language plpgsql security definer set search_path='' as $$
declare c record; t public.trips;
begin
 if not exists(select from public.profiles where id=auth.uid() and ativo and tipo='cliente') then raise exception 'Conta de cliente necessária'; end if;
 select * into strict c from public.empresa_reserva_direta(p_slug);
 select * into t from public.criar_viagem(p_categoria_id, p_modalidade, p_origem, p_destino, p_data_viagem, p_horario, p_passageiros, p_origem_lat, p_origem_lng, p_destino_lat, p_destino_lng, p_origem_place_id, p_destino_place_id, p_duracao_minutos, p_malas, p_numero_voo, p_nome_passageiro, p_observacoes, p_id);
 if not public.empresa_direta_elegivel(c.id,t.id) then raise exception 'Empresa indisponível para este embarque, categoria ou horário'; end if;
 update public.trips set canal_reserva='direta',empresa_destino_id=c.id,empresa_destino_nome=c.nome_comercial where id=t.id returning * into t;
 return t;
end $$;
revoke all on function public.criar_viagem_direta from public,anon;
grant execute on function public.criar_viagem_direta to authenticated;

create function jemani_private.responder_direta(p_viagem_id uuid,p_empresa_id uuid,p_aceitar boolean)
returns public.trips language plpgsql set search_path='' as $$
declare t public.trips; v record; novo public.status_viagem; anterior public.status_viagem;
begin
 select * into strict t from public.trips where id=p_viagem_id and canal_reserva='direta' and empresa_destino_id=p_empresa_id for update;
 if t.payment_status<>'paid' or t.empresa_id is not null or t.status not in ('paid','aguardando_empresa','oferta_enviada')
    or not exists(select from public.trip_assignments where viagem_id=t.id and empresa_id=p_empresa_id and status='oferecida') then
   raise exception 'Oferta indisponível'; end if;
 anterior:=t.status;
 perform 1 from public.companies where id=p_empresa_id for update;
 if p_aceitar and public.empresa_direta_elegivel(p_empresa_id,t.id)
   and public.inicio_corrida(t.inicio_agendado,t.data_viagem,t.horario)>now() then
   select * into v from public.escolher_veiculo_da_corrida(p_empresa_id,t.id);
   update public.trips set empresa_id=p_empresa_id,veiculo_id=v.veiculo_id,
     status='empresa_confirmada',version=version+1 where id=t.id returning * into t;
   if v.motorista_id is not null then
     update public.trips set motorista_id=v.motorista_id,status='motorista_atribuido',version=version+1 where id=t.id returning * into t;
   end if;
   update public.trip_assignments set status='aceita',respondido_em=now() where viagem_id=t.id and status='oferecida';
 else
   update public.trip_assignments set status=case when p_aceitar then 'expirada' else 'recusada' end::public.status_atribuicao,
     respondido_em=now() where viagem_id=t.id and status='oferecida';
   update public.trips set status='expired',version=version+1 where id=t.id returning * into t;
 end if;
 novo:=t.status;
 insert into public.trip_status_history(viagem_id,status_anterior,status_novo,usuario_id)
 values(t.id,anterior,novo,auth.uid());
 insert into public.notifications(usuario_id,titulo,mensagem,tipo,referencia_id)
 values(t.cliente_id,case when novo='expired' then 'Reserva direta sem atendimento' else 'Empresa confirmada' end,
        t.empresa_destino_nome || ' · ' || t.codigo,'status',t.id);
 return t;
end $$;
revoke all on function jemani_private.responder_direta(uuid,uuid,boolean) from public,anon,authenticated;

create function public.aceitar_viagem_direta(p_viagem_id uuid,p_empresa_id uuid) returns public.trips language plpgsql security definer set search_path='' as $$
begin
 if not jemani_private.membro(p_empresa_id) then raise exception 'Empresa não autorizada';end if;
 return jemani_private.responder_direta(p_viagem_id,p_empresa_id,true);
end $$;
revoke all on function public.aceitar_viagem_direta(uuid,uuid) from public,anon;
grant execute on function public.aceitar_viagem_direta(uuid,uuid) to authenticated;

create function public.recusar_viagem_direta(p_viagem_id uuid,p_empresa_id uuid) returns public.trips language plpgsql security definer set search_path='' as $$
begin
 if not jemani_private.membro(p_empresa_id) then raise exception 'Empresa não autorizada';end if;
 return jemani_private.responder_direta(p_viagem_id,p_empresa_id,false);
end $$;
revoke all on function public.recusar_viagem_direta(uuid,uuid) from public,anon;
grant execute on function public.recusar_viagem_direta(uuid,uuid) to authenticated;

create or replace function public.reservar_email_oferta()
returns setof public.offer_email_jobs
language plpgsql
set search_path = ''
as $$
declare
  config public.offer_email_automation;
  job public.offer_email_jobs;
  candidate record;
  token text;
begin
  select * into config from public.offer_email_automation where id for update;
  if not config.enabled then return; end if;

  -- Aguarda o lease do worker antes de substituir um envio que usava o endereço antigo.
  with outdated as (
    update public.offer_email_jobs j set state = 'failed', payload = '{}'::jsonb
    from public.companies c
    where c.id = j.company_id and j.state = 'pending' and j.next_attempt_at <= now()
      and lower(btrim(c.email)) is distinct from j.payload->>'email'
    returning j.id
  )
  update public.trip_offer_invites i set revoked_at = now()
  from outdated where i.id = outdated.id and i.accepted_at is null and i.revoked_at is null;

  -- Retry inside Resend's 24-hour idempotency window.
  update public.offer_email_jobs j set state = 'failed', payload = '{}'::jsonb
  where j.state = 'pending' and (
    j.created_at <= now() - interval '20 hours' or j.expires_at <= now()
    or (j.attempts >= 3 and j.next_attempt_at <= now())
    or not exists (
      select from public.trips t where t.id = j.trip_id and t.empresa_id is null
        and t.payment_status = 'paid' and t.status in ('paid', 'aguardando_empresa', 'oferta_enviada')
    )
    or not exists (
      select from public.companies c where c.id = j.company_id and c.status = 'ativa'
        and c.habilitada_receber
    )
    or not exists (select from public.trip_offer_invites i where i.id = j.id and i.revoked_at is null)
  );

  select * into job from public.offer_email_jobs
  where state = 'pending' and next_attempt_at <= now()
  order by next_attempt_at, id limit 1;
  if found then
    update public.offer_email_jobs set next_attempt_at = now() + interval '5 minutes', attempts = attempts + 1
    where id = job.id;
    return next job;
    return;
  end if;

  with usage as (
    select company_id, count(*) as used
    from public.offer_email_jobs where cycle = config.cycle and state in ('sent', 'pending')
    group by company_id
  )
  select t.id as trip_id, t.codigo, t.origem, t.destino, t.data_viagem, t.horario,
    t.passageiros, t.valor_empresa, c.id as company_id, c.nome_comercial,
    lower(btrim(c.email)) as email,
    coalesce(t.inicio_agendado, (t.data_viagem + t.horario) at time zone 'America/Los_Angeles') as expires_at,
    case when c.latitude is not null and c.longitude is not null
      and t.origem_lat is not null and t.origem_lng is not null
      then round(public.distancia_km_haversine(t.origem_lat, t.origem_lng, c.latitude, c.longitude)::numeric, 2)
    end as distance
  into candidate
  from public.trips t
  cross join public.companies c
  left join usage u on u.company_id = c.id
  left join lateral (
    select r.value, r.ordinality from jsonb_array_elements(config.rules) with ordinality r
    where r.value->>'company_id' = c.id::text order by r.ordinality limit 1
  ) rule on true
  where t.canal_reserva='marketplace' and t.payment_status = 'paid' and t.empresa_id is null
    and t.status in ('paid', 'aguardando_empresa', 'oferta_enviada')
    and coalesce(t.inicio_agendado, (t.data_viagem + t.horario) at time zone 'America/Los_Angeles') > now()
    and not exists (
      select from public.offer_email_jobs j where j.trip_id = t.id
        and (j.state = 'pending' or j.sent_at > now() - make_interval(mins => j.wait_minutes))
    )
    and not exists (
      select from public.offer_email_jobs j where j.trip_id = t.id and j.company_id = c.id
        and (j.state <> 'failed' or (
          (j.recipient_hash is null or j.recipient_hash = sha256(convert_to(lower(btrim(c.email)), 'UTF8')))
          and (j.provider_status is null or (j.provider_status = 403 and j.next_attempt_at > now())
            or j.provider_status in (400, 422))
        ))
    )
    and not exists (
      select from public.trip_offer_invites i where i.viagem_id = t.id
        and i.revoked_at is null and i.expires_at > now()
        and (i.empresa_id = c.id or i.created_at > now() - interval '15 minutes')
    )
    and not exists (
      select from public.trip_assignments a where a.viagem_id = t.id
        and ((a.email_enviado_em > now() - interval '15 minutes' and not exists (
          select from public.offer_email_jobs sent where sent.trip_id = a.viagem_id
            and sent.company_id = a.empresa_id and sent.state = 'sent'
        ))
          or (a.empresa_id = c.id and (a.email_enviado_em is not null or a.status = 'recusada')))
    )
    and not exists (
      select from public.audit_logs a where a.entidade_id = t.id and a.acao = 'email_oferta_enviado'
        and (a.created_at > now() - interval '15 minutes' or a.metadados->>'empresa_id' = c.id::text)
    )
    and c.status = 'ativa' and c.habilitada_receber and btrim(c.email) ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    and (coalesce(cardinality(c.categorias_ids), 0) = 0 or t.categoria_id = any(c.categorias_ids))
    and (
      not exists (select from public.vehicles v where v.empresa_id = c.id and v.status <> 'inativo')
      or exists (select from public.vehicles v where v.empresa_id = c.id and v.status <> 'inativo' and v.categoria_id = t.categoria_id)
    )
    and coalesce(u.used, 0) < case when rule.value->>'quota' ~ '^[0-9]{1,5}$'
      then least((rule.value->>'quota')::integer, 10000) else config.default_quota end
  order by exists (
    select from public.offer_email_jobs j where j.trip_id = t.id and j.company_id = c.id
      and (j.recipient_hash is null or j.recipient_hash = sha256(convert_to(lower(btrim(c.email)), 'UTF8')))
  ), case when rule.value->>'priority' = 'true' then rule.ordinality end nulls last,
    distance nulls last, t.created_at, t.id, c.id
  limit 1 for update of t skip locked;

  if not found then return; end if;
  token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.offer_email_jobs (trip_id, company_id, cycle, payload, expires_at, next_attempt_at, attempts, wait_minutes, recipient_hash)
  values (candidate.trip_id, candidate.company_id, config.cycle,
    to_jsonb(candidate) || jsonb_build_object('token', token, 'janela_minutos', config.wait_minutes),
    candidate.expires_at, now() + interval '5 minutes', 1, config.wait_minutes, sha256(convert_to(candidate.email, 'UTF8')))
  returning * into job;

  insert into public.trip_offer_invites (id, viagem_id, empresa_id, token_hash, expires_at)
  values (job.id, job.trip_id, job.company_id, public.hash_token_convite(token),
    least(job.expires_at, now() + make_interval(mins => job.wait_minutes)));
  return next job;
end;
$$;

create or replace function public.escolher_empresa_queda_interna(p_viagem_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  atual uuid;
  v_modo text;
  v_ponteiro integer;
  v_categoria uuid;
  ids uuid[] := '{}';
  pesos integer[] := '{}';
  disp boolean[] := '{}';
  ciclo uuid[] := '{}';
  rec record;
  recebidas integer;
  ultima timestamptz;
  inicio timestamptz;
  escolhida uuid;
  indice integer;
  passo integer;
  n integer;
begin
  if exists(select from public.trips where id=p_viagem_id and canal_reserva='direta') then return null; end if;
  if p_viagem_id is null then
    raise exception 'Viagem obrigatória' using errcode = '22023';
  end if;

  select t.categoria_id
    into v_categoria
  from public.trips t
  where t.id = p_viagem_id;

  if not found then
    raise exception 'Viagem não encontrada' using errcode = 'P0002';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('jemani.queda_corridas', 0));

  select f.empresa_id
    into atual
  from public.trip_ride_falls f
  where f.viagem_id = p_viagem_id
    and f.conta;
  if atual is not null then
    return atual;
  end if;

  select cfg.modo, cfg.ponteiro
    into v_modo, v_ponteiro
  from public.ride_fall_config cfg
  where cfg.id;

  v_modo := coalesce(v_modo, 'rodizio');
  v_ponteiro := coalesce(v_ponteiro, 0);

  for rec in
    select
      c.id,
      c.nome_comercial,
      coalesce(s.participa, true) as participa,
      s.limite,
      coalesce(s.periodo, 'diario') as periodo,
      s.intervalo_minutos,
      coalesce(s.prioridade, 1) as prioridade,
      coalesce(s.ordem, 0) as ordem,
      s.contador_reiniciado_em
    from public.empresas_para_distribuicao(v_categoria) e
    join public.companies c on c.id = e.id
    left join public.company_ride_fall_settings s on s.empresa_id = c.id
    where not exists (
      select 1
      from public.trip_ride_fall_recusas r
      where r.viagem_id = p_viagem_id
        and r.empresa_id = c.id
    )
      and public.empresa_pode_receber_corrida(c.id, p_viagem_id)
    order by coalesce(s.ordem, 0), c.nome_comercial, c.id
  loop
    if not rec.participa then
      continue;
    end if;
    inicio := public.inicio_periodo_distribuicao(rec.periodo);
    select count(*)::integer
      into recebidas
    from public.trip_ride_falls f
    where f.empresa_id = rec.id
      and f.conta
      and f.caida_em >= inicio
      and (rec.contador_reiniciado_em is null or f.caida_em > rec.contador_reiniciado_em);

    select max(f.caida_em)
      into ultima
    from public.trip_ride_falls f
    where f.empresa_id = rec.id
      and f.conta;

    ids := ids || rec.id;
    pesos := pesos || rec.prioridade::integer;
    disp := disp || (
      (rec.limite is null or recebidas < rec.limite)
      and (
        rec.intervalo_minutos is null
        or ultima is null
        or ultima <= now() - make_interval(mins => rec.intervalo_minutos)
      )
    );
  end loop;

  ciclo := public.ciclo_queda(ids, pesos, v_modo);
  n := coalesce(array_length(ciclo, 1), 0);
  if n = 0 then
    return null;
  end if;

  for passo in 0..n - 1 loop
    indice := ((v_ponteiro + passo) % n) + 1;
    escolhida := ciclo[indice];
    if disp[array_position(ids, escolhida)] then
      insert into public.trip_ride_falls (viagem_id, empresa_id, conta)
      values (p_viagem_id, escolhida, true)
      on conflict (viagem_id) do update
        set empresa_id = excluded.empresa_id,
            caida_em = now(),
            conta = true
      where public.trip_ride_falls.conta = false;

      update public.ride_fall_config
         set ponteiro = indice % n,
             atualizado_em = now()
       where id;
      return escolhida;
    end if;
  end loop;

  return null;
end;
$$;

create or replace function public.avancar_queda_corrida(p_viagem_id uuid, p_empresa_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists(select from public.trips where id=p_viagem_id and canal_reserva='direta') then return null; end if;
  if p_viagem_id is null or p_empresa_id is null then
    raise exception 'Viagem e empresa são obrigatórias' using errcode = '22023';
  end if;
  if coalesce(auth.role(), '') is distinct from 'service_role'
    and not exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.ativo
        and (
          p.tipo = 'admin'
          or (p.tipo = 'empresa' and p_empresa_id = public.minha_empresa_id())
        )
    )
  then
    raise exception 'Sem permissão para passar esta corrida' using errcode = '42501';
  end if;

  insert into public.trip_ride_fall_recusas (viagem_id, empresa_id)
  values (p_viagem_id, p_empresa_id)
  on conflict do nothing;

  update public.trip_ride_falls
     set conta = false
   where viagem_id = p_viagem_id
     and empresa_id = p_empresa_id;

  return public.escolher_empresa_queda_interna(p_viagem_id);
end;
$$;

create or replace function public.processar_aceites_automaticos()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  agora timestamptz := now();
  hora_local timestamp := agora at time zone 'America/Los_Angeles';
  hoje date := hora_local::date;
  corrida public.trips;
  vencedora uuid;
  v_veiculo uuid;
  v_motorista uuid;
  total integer := 0;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('jemani.aceites_automaticos', 0)) then
    return 0;
  end if;
  -- Private trips use their own company's settings without entering quota or rotation.
  for corrida in
    select t.* from public.trips t
    join public.trip_assignments a on a.viagem_id=t.id and a.empresa_id=t.empresa_destino_id and a.status='oferecida'
    left join public.company_auto_accept_settings cfg on cfg.empresa_id=a.empresa_id
    where t.canal_reserva='direta' and t.payment_status='paid' and t.empresa_id is null
      and t.status in ('paid','aguardando_empresa','oferta_enviada')
      and (public.inicio_corrida(t.inicio_agendado,t.data_viagem,t.horario)<=now()
        or not public.empresa_direta_elegivel(a.empresa_id,t.id)
        or (cfg.liberada and cfg.ligada and a.created_at>=cfg.ativada_em and t.valor_empresa>=cfg.valor_minimo_usd))
    order by t.data_viagem,t.horario,t.id limit 100 for update of t skip locked
  loop
    perform jemani_private.responder_direta(corrida.id,corrida.empresa_destino_id,true);
    total:=total+1;
  end loop;
  if not exists (select 1 from public.company_auto_accept_settings where ligada) then
    return total;
  end if;

  for corrida in
    select t.*
    from public.trips t
    where t.canal_reserva='marketplace' and t.empresa_id is null
      and t.payment_status = 'paid'
      and t.status in ('paid', 'aguardando_empresa', 'oferta_enviada')
      and (t.data_viagem, t.horario) > (hoje, hora_local::time)
      and not exists (select 1 from public.trip_auto_acceptances x where x.viagem_id = t.id)
      and exists (
        select 1
        from public.trip_assignments a
        join public.company_auto_accept_settings cfg on cfg.empresa_id = a.empresa_id
        join public.empresas_para_distribuicao(t.categoria_id) elegivel on elegivel.id = a.empresa_id
        where a.viagem_id = t.id and a.status = 'oferecida'
          and cfg.liberada and cfg.ligada and a.created_at >= cfg.ativada_em
          and t.valor_empresa >= cfg.valor_minimo_usd
          and public.empresa_pode_receber_corrida(a.empresa_id, t.id)
          and (cfg.limite_diario is null or cfg.limite_diario > (
            select count(*) from public.trip_auto_acceptances x
            where x.empresa_id = cfg.empresa_id
              and x.dia_operacional = hoje
              and x.conta_limite
              and x.viagem_id is not null
          ))
          and (
            cfg.limite_distribuicao is null
            or public.aceites_distribuidos_no_periodo(
              cfg.empresa_id, cfg.periodo_distribuicao, cfg.contador_reiniciado_em
            ) < cfg.limite_distribuicao
          )
      )
    order by t.data_viagem, t.horario, t.id
    limit 100
    for update of t skip locked
  loop
    select a.empresa_id into vencedora
    from public.trip_assignments a
    join public.company_auto_accept_settings cfg on cfg.empresa_id = a.empresa_id
    join public.empresas_para_distribuicao(corrida.categoria_id) elegivel on elegivel.id = a.empresa_id
    where a.viagem_id = corrida.id and a.status = 'oferecida'
      and cfg.liberada and cfg.ligada and a.created_at >= cfg.ativada_em
      and corrida.valor_empresa >= cfg.valor_minimo_usd
      and public.empresa_pode_receber_corrida(a.empresa_id, corrida.id)
      and (cfg.limite_diario is null or cfg.limite_diario > (
        select count(*) from public.trip_auto_acceptances x
        where x.empresa_id = cfg.empresa_id
          and x.dia_operacional = hoje
          and x.conta_limite
          and x.viagem_id is not null
      ))
      and (
        cfg.limite_distribuicao is null
        or public.aceites_distribuidos_no_periodo(
          cfg.empresa_id, cfg.periodo_distribuicao, cfg.contador_reiniciado_em
        ) < cfg.limite_distribuicao
      )
    order by cfg.ultima_distribuicao_em nulls first, a.empresa_id
    limit 1
    for update of a, cfg skip locked;

    if vencedora is null then continue; end if;

    select r.veiculo_id, r.motorista_id
      into v_veiculo, v_motorista
    from public.escolher_veiculo_da_corrida(vencedora, corrida.id) r;
    if v_veiculo is null then continue; end if;

    insert into public.trip_auto_acceptances (viagem_id, empresa_id, dia_operacional)
    values (corrida.id, vencedora, hoje)
    on conflict (viagem_id) do nothing;
    if not found then continue; end if;

    update public.trips
       set empresa_id = vencedora,
           veiculo_id = v_veiculo,
           status = 'empresa_confirmada',
           version = version + 1,
           updated_at = agora
     where id = corrida.id
       and empresa_id is null;

    if not found then
      delete from public.trip_auto_acceptances
       where viagem_id = corrida.id
         and empresa_id = vencedora;
      continue;
    end if;

    update public.company_auto_accept_settings
       set ultima_distribuicao_em = clock_timestamp()
     where empresa_id = vencedora;

    insert into public.trip_status_history (viagem_id, status_anterior, status_novo, observacao)
    values (corrida.id, corrida.status, 'empresa_confirmada', 'Aceite automático');

    if v_motorista is not null then
      update public.trips
         set motorista_id = v_motorista,
             status = 'motorista_atribuido',
             version = version + 1,
             updated_at = agora
       where id = corrida.id
         and empresa_id = vencedora;

      insert into public.trip_status_history (viagem_id, status_anterior, status_novo, observacao)
      values (corrida.id, 'empresa_confirmada', 'motorista_atribuido', 'Motorista fixo do veículo');

      insert into public.notifications (usuario_id, titulo, mensagem, tipo, referencia_id)
      select d.usuario_id,
             'Nova viagem atribuída',
             corrida.codigo || ': ' || corrida.origem || ' → ' || corrida.destino,
             'atribuicao',
             corrida.id::text
      from public.drivers d
      where d.id = v_motorista
        and d.usuario_id is not null;
    end if;

    insert into public.notifications (usuario_id, titulo, mensagem, tipo, referencia_id)
    select corrida.cliente_id, 'Empresa confirmada',
           'A empresa aceitou sua viagem ' || corrida.codigo || '.',
           'status', corrida.id::text
    union all
    select c.usuario_id, 'Corrida aceita automaticamente',
           'A viagem ' || corrida.codigo || ' está em Viagens.',
           'status', corrida.id::text
      from public.companies c
     where c.id = vencedora and c.usuario_id is not null;

    total := total + 1;
  end loop;
  return total;
end;
$$;
-- O aceite automático continua ligado. Em vez de chamar a função pesada a cada 10s,
-- o cron só entra nela quando existe empresa ligada e corrida paga sem empresa.
-- Nos outros ticks fica um SELECT curto, e o intervalo passa de 10s para 30s.

select cron.unschedule(jobid)
from cron.job
where jobname = 'jemani-auto-accept';

select cron.schedule(
  'jemani-auto-accept',
  '30 seconds',
  $cron$
  select case
    when (exists (
      select 1 from public.company_auto_accept_settings where ligada
    ) or exists (select from public.trips where canal_reserva='direta' and empresa_id is null and status='aguardando_empresa')) and exists (
      select 1
      from public.trips
      where empresa_id is null
        and payment_status = 'paid'
        and status in ('paid', 'aguardando_empresa', 'oferta_enviada')
    )
    then public.processar_aceites_automaticos()
    else 0
  end
  $cron$
);

-- Return only eligible vehicle identifiers, never another passenger's itinerary.
create function public.frota_reserva_direta(p_slug text,p_data date,p_hora time,p_minutos integer,
 p_passageiros integer,p_lat numeric,p_lng numeric) returns table(id uuid)
language sql stable security definer set search_path='' as $$
 with janela as (select (p_data+p_hora) at time zone 'America/Los_Angeles' as inicio)
 select v.id from public.empresa_reserva_direta(p_slug) e join public.companies c on c.id=e.id
 join public.vehicles v on v.empresa_id=c.id join public.vehicle_categories cat on cat.id=v.categoria_id
 cross join janela j
 where cat.ativo and v.status<>'inativo' and v.capacidade>=p_passageiros and p_minutos>0
 and (coalesce(cardinality(c.categorias_ids),0)=0 or v.categoria_id=any(c.categorias_ids))
 and public.distancia_km(p_lat,p_lng,c.latitude,c.longitude)<=coalesce(c.raio_atendimento_km,80)
 and not exists(select from public.trips t where t.veiculo_id=v.id and t.status not in ('expired','cancelada','viagem_finalizada')
   and public.inicio_corrida(t.inicio_agendado,t.data_viagem,t.horario)<j.inicio+make_interval(mins=>p_minutos)
   and public.fim_corrida(t.inicio_agendado,t.fim_agendado,t.data_viagem,t.horario,t.duracao_contratada_minutos)>j.inicio);
$$;
revoke all on function public.frota_reserva_direta from public,anon;
grant execute on function public.frota_reserva_direta to authenticated;

-- Validate the recipient even when a privileged cross-user notification RPC is used.
create function jemani_private.validar_destinatario_direto() returns trigger
language plpgsql security definer set search_path='' as $$
declare t public.trips;
begin
 if new.referencia_id is null or new.referencia_id !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return new; end if;
 select * into t from public.trips where id=new.referencia_id::uuid and canal_reserva='direta';
 if not found then return new; end if;
 if (auth.uid() is not null and not jemani_private.pode_ver(t))
    or not exists(select from public.profiles p where p.id=new.usuario_id and p.ativo and (
      p.id=t.cliente_id or p.tipo='admin' or (p.tipo='empresa' and (
        exists(select from public.companies c where c.id=t.empresa_destino_id and c.usuario_id=p.id) or
        exists(select from public.company_users u where u.company_id=t.empresa_destino_id and u.user_id=p.id)))
      or (p.tipo='motorista' and exists(select from public.drivers d where d.id=t.motorista_id and d.usuario_id=p.id)))) then
   raise exception 'Destinatário indisponível';
 end if;
 return new;
end $$;
create trigger destinatario_reserva_direta before insert or update of usuario_id,referencia_id on public.notifications
 for each row execute function jemani_private.validar_destinatario_direto();

-- Price remains server-calculated. Resolve the company's share before checkout so
-- the payment receipt and subsequent Connect transfer use the same allocation.
create function jemani_private.comissao_direta() returns trigger language plpgsql security definer set search_path='' as $$
declare percentual numeric;
begin
 select coalesce(c.comissao_percentual,new.comissao_percentual) into strict percentual
 from public.companies c where c.id=new.empresa_destino_id;
 new.comissao_percentual:=percentual;
 new.valor_plataforma:=round(new.preco_total*percentual/100,2);
 new.valor_empresa:=new.preco_total-new.valor_plataforma;
 return new;
end $$;
create trigger zz_comissao_reserva_direta before update on public.trips for each row
 when (new.canal_reserva='direta' and new.payment_status='pending_payment')
 execute function jemani_private.comissao_direta();
