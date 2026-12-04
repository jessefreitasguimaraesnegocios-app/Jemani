create table jemani_private.cupons_corrida (
  codigo text primary key,
  percentual smallint not null check (percentual between 1 and 99),
  criado_em timestamptz not null default now(),
  reserva_id uuid unique
);

alter table jemani_private.cupons_corrida enable row level security;
revoke all on table jemani_private.cupons_corrida from public, anon, authenticated, service_role;

alter table public.trips
  add column desconto_percentual smallint,
  add column desconto_valor numeric(12,2),
  add constraint viagens_desconto_valido check (
    (desconto_percentual is null and desconto_valor is null)
    or (desconto_percentual is not null and desconto_percentual between 1 and 99
        and desconto_valor is not null and desconto_valor > 0)
  );

create function public.gerar_cupons_corrida(p_quantidade integer, p_percentual integer)
returns table(codigo text, percentual smallint, criado_em timestamptz, utilizado boolean)
language plpgsql security definer set search_path = '' as $$
declare
  token text;
  novo text;
  entropia bytea;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and tipo = 'admin' and ativo) then
    raise exception 'Apenas administradores podem gerar cupons.' using errcode = '42501';
  end if;
  if p_quantidade is null or p_quantidade not between 1 and 500
     or p_percentual is null or p_percentual not between 1 and 99 then
    raise exception 'Informe de 1 a 500 cupons e um desconto de 1 a 99%%.' using errcode = '22023';
  end if;

  for i in 1..p_quantidade loop
    loop
      entropia := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
      token := upper(translate(encode(entropia, 'base64'), '+/', '_-'));
      novo := 'JM-' || substr(token, 1, 6) || '-' || substr(token, 10, 6) || (get_byte(entropia, 15) % 10)::text;
      insert into jemani_private.cupons_corrida as c (codigo, percentual)
      values (novo, p_percentual)
      on conflict on constraint cupons_corrida_pkey do nothing
      returning c.codigo, c.percentual, c.criado_em, false
      into codigo, percentual, criado_em, utilizado;
      exit when found;
    end loop;
    return next;
  end loop;
end;
$$;

create function public.listar_cupons_corrida()
returns table(codigo text, percentual smallint, criado_em timestamptz, utilizado boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and tipo = 'admin' and ativo) then
    raise exception 'Apenas administradores podem consultar cupons.' using errcode = '42501';
  end if;
  return query
    select c.codigo, c.percentual, c.criado_em, c.reserva_id is not null
    from jemani_private.cupons_corrida c
    order by c.criado_em desc, c.codigo
    limit 500;
end;
$$;

-- Executa após os gatilhos de precificação existentes para congelar a cotação com desconto.
create function jemani_private.proteger_desconto_corrida()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.desconto_percentual is not null or new.desconto_valor is not null then
      raise exception 'Use o fluxo de reserva com cupom.' using errcode = '42501';
    end if;
    return new;
  end if;

  if (new.desconto_percentual, new.desconto_valor)
       is distinct from (old.desconto_percentual, old.desconto_valor) then
    if current_user in ('authenticated', 'anon', 'service_role')
       or old.desconto_percentual is not null or old.status <> 'pending_payment'
       or old.payment_status <> 'pending_payment' or new.desconto_percentual is null then
      raise exception 'Desconto da reserva protegido.' using errcode = '42501';
    end if;
    new.desconto_valor := round(old.preco_total * new.desconto_percentual / 100, 2);
    new.preco_total := old.preco_total - new.desconto_valor;
    if new.preco_total < 0.50 or new.desconto_valor <= 0 then
      raise exception 'Cupom indisponível para este valor de corrida.' using errcode = '22023';
    end if;
    new.comissao_percentual := old.comissao_percentual;
    new.valor_plataforma := round(new.preco_total * new.comissao_percentual / 100, 2);
    new.valor_empresa := new.preco_total - new.valor_plataforma;
  elsif old.desconto_percentual is not null and old.payment_status = 'pending_payment' then
    if (new.categoria_id, new.modalidade, new.data_viagem, new.horario, new.passageiros,
        new.duracao_contratada_minutos, new.inicio_agendado, new.fim_agendado,
        new.origem, new.destino, new.origem_lat, new.origem_lng, new.destino_lat, new.destino_lng)
      is distinct from
       (old.categoria_id, old.modalidade, old.data_viagem, old.horario, old.passageiros,
        old.duracao_contratada_minutos, old.inicio_agendado, old.fim_agendado,
        old.origem, old.destino, old.origem_lat, old.origem_lng, old.destino_lat, old.destino_lng) then
      raise exception 'A cotação com cupom está vinculada ao trecho e ao horário originais.' using errcode = '22023';
    end if;
    new.preco_base := old.preco_base;
    new.taxas := old.taxas;
    new.preco_total := old.preco_total;
    new.comissao_percentual := old.comissao_percentual;
    new.valor_plataforma := old.valor_plataforma;
    new.valor_empresa := old.valor_empresa;
  end if;
  return new;
end;
$$;

create trigger zzz_proteger_desconto_corrida
before insert or update on public.trips
for each row execute function jemani_private.proteger_desconto_corrida();

-- Registros de pagamento antigos podem ter sido abertos com uma cotação anterior.
create function jemani_private.valor_pagamento_com_cupom()
returns trigger language plpgsql set search_path = '' as $$
declare
  viagem public.trips;
begin
  select * into viagem from public.trips where id = new.booking_id and desconto_percentual is not null;
  if found then
    new.amount := viagem.preco_total;
    new.platform_fee := viagem.valor_plataforma;
    new.company_amount := viagem.valor_empresa;
  end if;
  return new;
end;
$$;

create trigger valor_pagamento_com_cupom
before update of confirma_reserva on public.payments
for each row
when (new.confirma_reserva and not old.confirma_reserva)
execute function jemani_private.valor_pagamento_com_cupom();

revoke all on function public.gerar_cupons_corrida(integer, integer), public.listar_cupons_corrida()
from public, anon;
grant execute on function public.gerar_cupons_corrida(integer, integer), public.listar_cupons_corrida()
to authenticated;

create function public.criar_viagem_com_cupom(
  p_codigo text,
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
  p_id uuid default null,
  p_slug text default null
)
returns public.trips
language plpgsql security definer set search_path = '' as $$
declare
  cupom jemani_private.cupons_corrida;
  viagem public.trips;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and tipo = 'cliente' and ativo) then
    raise exception 'Conta de cliente necessária.' using errcode = '42501';
  end if;
  if p_codigo is null or length(p_codigo) > 32 then
    raise exception 'Cupom inválido ou já utilizado.' using errcode = '22023';
  end if;
  select * into cupom
  from jemani_private.cupons_corrida
  where codigo = upper(btrim(p_codigo))
  for update;
  if not found then
    raise exception 'Cupom inválido ou já utilizado.' using errcode = '22023';
  end if;

  if cupom.reserva_id is not null then
    if cupom.reserva_id = p_id then
      select * into viagem from public.trips where id = p_id and cliente_id = auth.uid();
      if found then return viagem; end if;
    end if;
    raise exception 'Cupom inválido ou já utilizado.' using errcode = '22023';
  end if;

  if p_slug is null then
    viagem := public.criar_viagem(p_categoria_id, p_modalidade, p_origem, p_destino, p_data_viagem, p_horario, p_passageiros, p_origem_lat, p_origem_lng, p_destino_lat, p_destino_lng, p_origem_place_id, p_destino_place_id, p_duracao_minutos, p_malas, p_numero_voo, p_nome_passageiro, p_observacoes, p_id);
  else
    viagem := public.criar_viagem_direta(p_slug, p_categoria_id, p_modalidade, p_origem, p_destino, p_data_viagem, p_horario, p_passageiros, p_origem_lat, p_origem_lng, p_destino_lat, p_destino_lng, p_origem_place_id, p_destino_place_id, p_duracao_minutos, p_malas, p_numero_voo, p_nome_passageiro, p_observacoes, p_id);
  end if;

  update public.trips set desconto_percentual = cupom.percentual
  where id = viagem.id
  returning * into viagem;

  update jemani_private.cupons_corrida set reserva_id = viagem.id
  where codigo = cupom.codigo;
  return viagem;
end;
$$;

revoke all on function public.criar_viagem_com_cupom from public, anon;
grant execute on function public.criar_viagem_com_cupom to authenticated;
