// Shared by the Vercel handlers and Supabase Edge Functions.
export async function viagemParaPagamento(db, viagemId, usuarioId, admin) {
  const { data, error } = await db.from('trips')
    .select('id,codigo,cliente_id,preco_total,valor_empresa,valor_plataforma,payment_status,status')
    .eq('id', viagemId).maybeSingle()
  if (error) throw error
  if (!data || (!admin && data.cliente_id !== usuarioId)) throw new Error('Reserva indisponível')
  return data
}

export async function abrirCheckout(db, stripe, viagem, body, origem) {
  let preco = Number(viagem.preco_total)
  const metadata = { viagem_id: viagem.id, cliente_id: viagem.cliente_id, codigo: viagem.codigo }
  if (body.extensao_id) {
    const { data, error } = await db.from('trip_extensions').select('id,preco_adicional,status')
      .eq('id', body.extensao_id).eq('viagem_id', viagem.id).maybeSingle()
    if (error || !data || data.status !== 'pendente') throw new Error('Extensão indisponível')
    preco = Number(data.preco_adicional)
    metadata.extensao_id = data.id
  } else if (viagem.payment_status === 'paid' || ['expired','cancelada'].includes(viagem.status)) {
    throw new Error('Reserva indisponível para pagamento')
  }
  if (!Number.isFinite(preco) || preco <= 0) throw new Error('Preço inválido')
  let retorno = origem
  try {
    const local = new URL(body.app_url)
    if (local.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(local.hostname)) retorno = local.origin
  } catch { /* use the configured origin */ }
  const detalhe = retorno + '/app/viagens/' + viagem.id
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: [{ quantity: 1, price_data: { currency: 'usd', unit_amount: Math.round(preco * 100),
      product_data: { name: 'Jemani · ' + viagem.codigo } } }],
    metadata, payment_intent_data: { metadata },
    success_url: detalhe + '?pagamento=ok&session_id={CHECKOUT_SESSION_ID}',
    cancel_url: detalhe + '?pagamento=cancelado',
  })
  return { session_id: session.id, url: session.url, amount: preco }
}

export async function confirmarSessao(db, session, viagem) {
  if (session.metadata?.viagem_id !== viagem.id || session.mode !== 'payment' || session.currency !== 'usd'
      || (session.metadata.cliente_id && session.metadata.cliente_id !== viagem.cliente_id)) throw new Error('Sessão incompatível')
  const pago = session.payment_status === 'paid'
  const paymentId = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id
  let dist
  if (pago && !session.metadata.extensao_id) {
    if (session.amount_total !== Math.round(Number(viagem.preco_total) * 100) || !paymentId) throw new Error('Pagamento divergente')
    const { data, error } = await db.rpc('confirmar_pagamento_reserva', {
      p_viagem_id: viagem.id, p_motivo: 'stripe_checkout', p_payment_id: paymentId,
      p_session_id: session.id, p_centavos: session.amount_total,
    })
    if (error) throw error
    dist = data
  }
  return { pago, session_id: session.id, payment_intent: paymentId, ofertas: dist?.ofertas, status_viagem: dist?.status }
}
