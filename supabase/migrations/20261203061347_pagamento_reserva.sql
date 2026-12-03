-- Uma confirmação da reserva por viagem. Extensões têm seus próprios pagamentos.
alter table public.payments add column confirma_reserva boolean not null default false;
create unique index payments_uma_confirmacao_reserva on public.payments(booking_id) where confirma_reserva;
create unique index payments_sessao_confirmada on public.payments(stripe_checkout_session_id)
  where confirma_reserva and stripe_checkout_session_id is not null;

create function public.confirmar_pagamento_reserva(
  p_viagem_id uuid, p_motivo text, p_payment_id text default null,
  p_session_id text default null, p_centavos bigint default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  viagem public.trips;
  pagamento public.payments;
  destino uuid;
  agora timestamptz := now();
  estado public.status_viagem;
  ofertas integer := 0;
  simulacao boolean := p_motivo = 'pagamento_simulado';
begin
  select * into strict viagem from public.trips where id = p_viagem_id for update;
  select * into pagamento from public.payments where booking_id = viagem.id and confirma_reserva;
  if found then
    if not simulacao and p_session_id is distinct from pagamento.stripe_checkout_session_id then
      raise exception 'Outro pagamento já registrado para esta viagem';
    end if;
    return jsonb_build_object('ofertas', 0, 'status', viagem.status);
  end if;

  if not simulacao and (nullif(p_payment_id, '') is null or nullif(p_session_id, '') is null
      or p_centavos is distinct from round(viagem.preco_total * 100)::bigint) then
    raise exception 'Pagamento divergente da viagem';
  end if;

  -- Registros anteriores à migration, incluindo viagens pagas que já entraram na operação.
  if viagem.payment_status = 'paid' and viagem.status not in ('pending_payment', 'paid') then
    return jsonb_build_object('ofertas', 0, 'status', viagem.status);
  end if;
  if simulacao and viagem.status in ('cancelada','expired','viagem_finalizada') then
    raise exception 'Viagem encerrada';
  end if;

  select p.* into pagamento from public.payments p
    where p.booking_id = viagem.id
      and not exists (select 1 from public.trip_extensions e where e.payment_id = p.id)
      and (p.status in ('pendente','pending_payment') or p.stripe_checkout_session_id = p_session_id)
    order by p.created_at limit 1;
  if pagamento.id is null then
    insert into public.payments(booking_id, amount, platform_fee, company_amount)
       values (viagem.id, viagem.preco_total, viagem.valor_plataforma, viagem.valor_empresa)
       returning * into pagamento;
  end if;
  update public.payments set confirma_reserva = true, status = 'pago',
    payment_id = coalesce(p_payment_id, 'dev_' || viagem.id::text),
    provider = case when simulacao then 'dev_simulado' else 'stripe' end,
    payment_method = case when simulacao then 'dev_simulado' else 'stripe_checkout' end,
    stripe_checkout_session_id = p_session_id, updated_at = agora where id = pagamento.id;

  estado := viagem.status;
  if viagem.empresa_id is null and estado in ('pending_payment','solicitada','paid','aguardando_empresa','oferta_enviada') then
    estado := 'aguardando_empresa';
    if viagem.canal_reserva = 'direta' then
      if public.empresa_direta_elegivel(viagem.empresa_destino_id, viagem.id) then
        destino := viagem.empresa_destino_id;
      else
        estado := 'expired';
      end if;
    else
      destino := public.escolher_empresa_queda_interna(viagem.id);
    end if;
  end if;

  update public.trips set status = estado, payment_status = 'paid', updated_at = agora,
    version = version + 1 where id = viagem.id;
  if destino is not null then
    insert into public.trip_assignments(viagem_id, empresa_id, status, motivo, distancia_km)
      select viagem.id, c.id, 'oferecida', case when viagem.canal_reserva='direta' then 'reserva_direta' else p_motivo end,
        public.distancia_km(viagem.origem_lat, viagem.origem_lng, c.latitude, c.longitude)
      from public.companies c where c.id = destino
      on conflict (viagem_id, empresa_id) do nothing;
    get diagnostics ofertas = row_count;
  end if;
  if viagem.canal_reserva = 'direta' then
    insert into public.notifications(usuario_id, titulo, mensagem, tipo, referencia_id) values (
      viagem.cliente_id, 'Pagamento confirmado',
      case when estado in ('expired','cancelada') then
        'Pagamento recebido. A reserva não pode ser atendida. Consulte o atendimento.'
      else 'Pagamento recebido para sua reserva direta ' || viagem.codigo || '.' end,
      'status', viagem.id::text);
    if ofertas > 0 then
      insert into public.notifications(usuario_id, titulo, mensagem, tipo, referencia_id)
        select p.id, 'Nova reserva direta', 'Solicitação ' || viagem.codigo || ' aguardando aceite.',
          'nova_solicitacao', viagem.id::text
        from public.profiles p
        where p.ativo and p.tipo = 'empresa'
          and (exists (select 1 from public.companies c where c.id = destino and c.usuario_id = p.id)
            or exists (select 1 from public.company_users cu where cu.company_id = destino and cu.user_id = p.id));
    end if;
  end if;
  return jsonb_build_object('ofertas', ofertas, 'status', estado);
end;
$$;
revoke all on function public.confirmar_pagamento_reserva(uuid,text,text,text,bigint) from public,anon,authenticated;
grant execute on function public.confirmar_pagamento_reserva(uuid,text,text,text,bigint) to service_role;

-- Reserva persistente dos parâmetros enviados ao Stripe. Nunca reutilizar uma nova chave
-- após uma resposta perdida. O worker reconcilia pendências antigas antes de outro envio.
create table public.reserva_repasses (
  viagem_id uuid primary key references public.trips(id),
  destino text not null, centavos bigint not null check (centavos > 0),
  iniciado_em timestamptz not null default now(), stripe_transfer_id text
);
alter table public.reserva_repasses enable row level security;
revoke all on public.reserva_repasses from public,anon,authenticated;
grant select, insert, update on public.reserva_repasses to service_role;
