alter table jemani_private.cupons_corrida
  add column excluido_em timestamptz;

-- Mantém uma janela por cliente, inclusive quando a tentativa de cupom falha.
create table jemani_private.tentativas_cupom (
  cliente_id uuid primary key references public.profiles(id) on delete cascade,
  janela timestamptz not null,
  quantidade integer not null check (quantidade between 1 and 21)
);
alter table jemani_private.tentativas_cupom enable row level security;
revoke all on table jemani_private.tentativas_cupom from public, anon, authenticated, service_role;

create or replace function public.gerar_cupons_corrida(p_quantidade integer, p_percentual integer)
returns table(codigo text, percentual smallint, criado_em timestamptz, utilizado boolean)
language plpgsql security definer set search_path = '' as $$
declare
  alfabeto constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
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
      token := '';
      for j in 0..4 loop
        token := token || substr(alfabeto, (get_byte(entropia, j) % 32) + 1, 1);
      end loop;
      novo := 'JM-' || token || '-' || p_percentual;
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

create or replace function public.listar_cupons_corrida()
returns table(codigo text, percentual smallint, criado_em timestamptz, utilizado boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and tipo = 'admin' and ativo) then
    raise exception 'Apenas administradores podem consultar cupons.' using errcode = '42501';
  end if;
  return query
    select c.codigo, c.percentual, c.criado_em, c.reserva_id is not null
    from jemani_private.cupons_corrida c
    where c.excluido_em is null
    order by c.criado_em desc, c.codigo
    limit 500;
end;
$$;

create function public.excluir_cupom_corrida(p_codigo text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and tipo = 'admin' and ativo) then
    raise exception 'Apenas administradores podem excluir cupons.' using errcode = '42501';
  end if;

  -- O código continua reservado para evitar reemissão e preservar o histórico da corrida.
  update jemani_private.cupons_corrida
  set excluido_em = now()
  where codigo = upper(btrim(p_codigo)) and excluido_em is null;
end;
$$;

revoke all on function public.excluir_cupom_corrida(text) from public, anon;
grant execute on function public.excluir_cupom_corrida(text) to authenticated;

create or replace function public.criar_viagem_com_cupom(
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
  cliente uuid := auth.uid();
  codigo_normalizado text;
  codigo_curto boolean;
  minuto timestamptz := date_trunc('minute', statement_timestamp());
  tentativas integer;
begin
  if not exists (select 1 from public.profiles where id = cliente and tipo = 'cliente' and ativo) then
    raise exception 'Conta de cliente necessária.' using errcode = '42501';
  end if;
  if p_codigo is null or length(p_codigo) > 32 then
    raise exception 'Cupom inválido ou já utilizado.' using errcode = '22023';
  end if;
  codigo_normalizado := upper(btrim(p_codigo));
  codigo_curto := codigo_normalizado ~ '^JM-[0-9A-Z]{5}-[1-9][0-9]?$';

  if codigo_curto then
    insert into jemani_private.tentativas_cupom as t (cliente_id, janela, quantidade)
    values (cliente, minuto, 1)
    on conflict (cliente_id) do update
      set janela = excluded.janela,
          quantidade = case when t.janela = excluded.janela then t.quantidade + 1 else 1 end
    returning quantidade into tentativas;
    if tentativas > 20 then
      raise sqlstate 'PT429' using message = 'Muitas tentativas de cupom. Aguarde um minuto.';
    end if;
  end if;

  select * into cupom
  from jemani_private.cupons_corrida
  where codigo = codigo_normalizado
  for update;
  if cupom.reserva_id = p_id then
    select * into viagem from public.trips where id = p_id and cliente_id = cliente;
    if found then return viagem; end if;
  end if;

  if cupom.codigo is null or cupom.reserva_id is not null or cupom.excluido_em is not null then
    -- Uma resposta normal preserva o contador de tentativas para códigos curtos inválidos.
    if codigo_curto then return null; end if;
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
