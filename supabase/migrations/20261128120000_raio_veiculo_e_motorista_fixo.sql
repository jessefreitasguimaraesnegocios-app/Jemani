alter table public.companies
  add column if not exists raio_atendimento_km numeric(8,2) not null default 80;

alter table public.companies
  drop constraint if exists companies_raio_atendimento_km_check;

alter table public.companies
  add constraint companies_raio_atendimento_km_check
  check (raio_atendimento_km >= 1 and raio_atendimento_km <= 500);

alter table public.vehicles
  add column if not exists motorista_fixo_id uuid references public.drivers (id) on delete set null;

create index if not exists vehicles_motorista_fixo_idx
  on public.vehicles (motorista_fixo_id);

create or replace function public.distancia_km(
  lat1 numeric, lng1 numeric, lat2 numeric, lng2 numeric
) returns numeric
language sql
immutable
as $$
  select round((
    6371 * 2 * atan2(
      sqrt(greatest(
        power(sin(radians(lat2 - lat1) / 2), 2)
        + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2),
        0
      )),
      sqrt(greatest(1 - least(1,
        power(sin(radians(lat2 - lat1) / 2), 2)
        + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
      ), 0))
    )
  )::numeric, 2);
$$;

create or replace function public.inicio_corrida(
  p_inicio timestamptz, p_data date, p_horario time
) returns timestamptz
language sql
immutable
as $$
  select coalesce(p_inicio, (p_data + p_horario) at time zone 'America/Los_Angeles');
$$;

create or replace function public.fim_corrida(
  p_inicio timestamptz,
  p_fim timestamptz,
  p_data date,
  p_horario time,
  p_duracao integer
) returns timestamptz
language sql
immutable
as $$
  select coalesce(
    p_fim,
    public.inicio_corrida(p_inicio, p_data, p_horario)
      + make_interval(mins => greatest(coalesce(p_duracao, 120), 30))
  );
$$;

create or replace function public.tem_veiculo_livre_para_corrida(
  p_empresa uuid,
  p_categoria uuid,
  p_passageiros integer,
  p_viagem uuid,
  p_inicio timestamptz,
  p_fim timestamptz,
  p_data date,
  p_horario time,
  p_duracao integer
) returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from public.vehicles v
    where v.empresa_id = p_empresa
      and v.categoria_id = p_categoria
      and v.status is distinct from 'inativo'
      and v.capacidade >= greatest(coalesce(p_passageiros, 1), 1)
      and not exists (
        select 1
        from public.trips t
        where t.veiculo_id = v.id
          and t.id is distinct from p_viagem
          and t.status not in ('cancelada', 'expired', 'viagem_finalizada')
          and public.inicio_corrida(t.inicio_agendado, t.data_viagem, t.horario)
              < public.fim_corrida(p_inicio, p_fim, p_data, p_horario, p_duracao)
          and public.inicio_corrida(p_inicio, p_data, p_horario)
              < public.fim_corrida(
                  t.inicio_agendado, t.fim_agendado, t.data_viagem, t.horario, t.duracao_contratada_minutos
                )
      )
  );
$$;

create or replace function public.empresa_pode_receber_corrida(p_empresa uuid, p_viagem uuid)
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from public.companies c
    join public.trips t on t.id = p_viagem
    where c.id = p_empresa
      and c.latitude is not null
      and c.longitude is not null
      and t.origem_lat is not null
      and t.origem_lng is not null
      and public.distancia_km(t.origem_lat, t.origem_lng, c.latitude, c.longitude)
          <= coalesce(c.raio_atendimento_km, 80)
      and public.tem_veiculo_livre_para_corrida(
        c.id,
        t.categoria_id,
        t.passageiros,
        t.id,
        t.inicio_agendado,
        t.fim_agendado,
        t.data_viagem,
        t.horario,
        t.duracao_contratada_minutos
      )
  );
$$;

create or replace function public.escolher_veiculo_da_corrida(
  p_empresa uuid,
  p_viagem uuid
) returns table (veiculo_id uuid, motorista_id uuid)
language sql
stable
as $$
  with corrida as (
    select *
    from public.trips
    where id = p_viagem
  ),
  candidatos as (
    select
      v.id as veiculo_id,
      case
        when d.id is not null
         and d.status is distinct from 'inativo'
         and d.empresa_id = v.empresa_id
         and (
           c.slug is distinct from 'jemani-shield'
           or d.eh_categoria_shield
         )
         and not exists (
           select 1
           from public.trips t
           where t.motorista_id = d.id
             and t.id is distinct from corrida.id
             and t.status not in ('cancelada', 'expired', 'viagem_finalizada')
             and public.inicio_corrida(t.inicio_agendado, t.data_viagem, t.horario)
                 < public.fim_corrida(
                     corrida.inicio_agendado, corrida.fim_agendado, corrida.data_viagem,
                     corrida.horario, corrida.duracao_contratada_minutos
                   )
             and public.inicio_corrida(
                   corrida.inicio_agendado, corrida.data_viagem, corrida.horario
                 )
                 < public.fim_corrida(
                     t.inicio_agendado, t.fim_agendado, t.data_viagem, t.horario, t.duracao_contratada_minutos
                   )
         )
        then d.id
      end as motorista_id
    from corrida
    join public.vehicles v
      on v.empresa_id = p_empresa
     and v.categoria_id = corrida.categoria_id
     and v.status is distinct from 'inativo'
     and v.capacidade >= greatest(coalesce(corrida.passageiros, 1), 1)
    left join public.vehicle_categories c on c.id = v.categoria_id
    left join public.drivers d on d.id = v.motorista_fixo_id
    where public.tem_veiculo_livre_para_corrida(
      p_empresa,
      corrida.categoria_id,
      corrida.passageiros,
      corrida.id,
      corrida.inicio_agendado,
      corrida.fim_agendado,
      corrida.data_viagem,
      corrida.horario,
      corrida.duracao_contratada_minutos
    )
      and not exists (
        select 1
        from public.trips t
        where t.veiculo_id = v.id
          and t.id is distinct from corrida.id
          and t.status not in ('cancelada', 'expired', 'viagem_finalizada')
          and public.inicio_corrida(t.inicio_agendado, t.data_viagem, t.horario)
              < public.fim_corrida(
                  corrida.inicio_agendado, corrida.fim_agendado, corrida.data_viagem,
                  corrida.horario, corrida.duracao_contratada_minutos
                )
          and public.inicio_corrida(
                corrida.inicio_agendado, corrida.data_viagem, corrida.horario
              )
              < public.fim_corrida(
                  t.inicio_agendado, t.fim_agendado, t.data_viagem, t.horario, t.duracao_contratada_minutos
                )
      )
  )
  select candidatos.veiculo_id, candidatos.motorista_id
  from candidatos
  order by (candidatos.motorista_id is null), candidatos.veiculo_id
  limit 1;
$$;

create or replace function public.empresas_para_distribuicao(p_categoria_id uuid)
returns table (
  id uuid,
  usuario_id uuid,
  nome_comercial text,
  razao_social text,
  cnpj text,
  telefone text,
  email text,
  cidade text,
  endereco_base text,
  latitude numeric,
  longitude numeric,
  regioes_atendidas text[],
  categorias_ids uuid[],
  status public.status_empresa,
  habilitada_receber boolean,
  avaliacao_media numeric,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.id,
    c.usuario_id,
    c.nome_comercial,
    ''::text as razao_social,
    ''::text as cnpj,
    c.telefone,
    c.email,
    c.cidade,
    c.endereco_base,
    c.latitude,
    c.longitude,
    c.regioes_atendidas,
    c.categorias_ids,
    c.status,
    c.habilitada_receber,
    c.avaliacao_media,
    c.created_at,
    c.updated_at
  from public.companies c
  where c.status = 'ativa'
    and c.habilitada_receber = true
    and (
      cardinality(c.categorias_ids) = 0
      or p_categoria_id = any (c.categorias_ids)
    )
    and exists (
      select 1
      from public.vehicles v
      where v.empresa_id = c.id
        and v.categoria_id = p_categoria_id
        and v.status is distinct from 'inativo'
    );
$$;

revoke all on function public.empresas_para_distribuicao(uuid) from public;
grant execute on function public.empresas_para_distribuicao(uuid) to authenticated;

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
  if not exists (select 1 from public.company_auto_accept_settings where ligada) then
    return 0;
  end if;

  for corrida in
    select t.*
    from public.trips t
    where t.empresa_id is null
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

revoke all on function public.distancia_km(numeric, numeric, numeric, numeric),
  public.inicio_corrida(timestamptz, date, time),
  public.fim_corrida(timestamptz, timestamptz, date, time, integer),
  public.tem_veiculo_livre_para_corrida(uuid, uuid, integer, uuid, timestamptz, timestamptz, date, time, integer),
  public.empresa_pode_receber_corrida(uuid, uuid),
  public.escolher_veiculo_da_corrida(uuid, uuid)
  from public, anon, authenticated;
