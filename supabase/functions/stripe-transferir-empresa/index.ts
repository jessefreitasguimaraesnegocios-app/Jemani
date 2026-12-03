import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { CORS, json } from '../_shared/cors.ts'
import { exigirUsuario, ehAdmin, RespostaAuth } from '../_shared/auth.ts'
import { limitarTaxa, resposta429 } from '../_shared/rateLimit.ts'
import { criarClienteStripe, valorEmCentavos } from '../_shared/stripe.ts'

/**
 * Repasse Connect: só empresa dona da corrida (ou admin), viagem paga,
 * valor e conta lidos do banco.
 */
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ erro: 'Método não permitido' }, 405)

  try {
    const { user, perfil } = await exigirUsuario(req)
    const limite = await limitarTaxa({
      chave: `stripe-transferir-empresa:user:${user.id}`,
      limite: 20,
      janelaSegundos: 60,
    })
    if (!limite.ok) return resposta429(limite.retryAfterSegundos)

    const body = await req.json()
    const viagemId = String(body.viagem_id ?? '').trim()
    if (!viagemId) return json({ erro: 'viagem_id obrigatório' }, 400)

    const url = Deno.env.get('SUPABASE_URL')
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!url || !service) return json({ erro: 'Supabase admin não configurado' }, 500)
    const admin = createClient(url, service)

    const { data: viagem } = await admin
      .from('trips')
      .select('id,codigo,empresa_id,payment_status,valor_empresa,status')
      .eq('id', viagemId)
      .maybeSingle()

    if (!viagem) return json({ erro: 'Viagem não encontrada' }, 404)
    if (viagem.payment_status !== 'paid') {
      return json({ erro: 'Viagem ainda não paga' }, 409)
    }
    if (!viagem.empresa_id) {
      return json({ erro: 'Viagem sem empresa atribuída' }, 409)
    }

    const { data: empresa } = await admin
      .from('companies')
      .select('id,usuario_id,stripe_account_id')
      .eq('id', viagem.empresa_id)
      .maybeSingle()

    if (!empresa) return json({ erro: 'Empresa não encontrada' }, 404)

    const dono = empresa.usuario_id === user.id
    const membro = !dono && perfil.tipo === 'empresa' && (await admin.from('company_users')
      .select('company_id').eq('company_id',empresa.id).eq('user_id',user.id).maybeSingle()).data
    if (!ehAdmin(perfil) && !dono && !membro) {
      return json({ erro: 'Sem permissão para transferir' }, 403)
    }

    const stripeAccountId = String(empresa.stripe_account_id ?? '').trim()
    if (!stripeAccountId.startsWith('acct_')) {
      return json({ erro: 'Empresa sem conta Connect configurada' }, 400)
    }

    const amount = Number(viagem.valor_empresa)
    if (!Number.isFinite(amount) || amount <= 0) {
      return json({ erro: 'valor_empresa inválido' }, 400)
    }

    const { data: pagamentos, error: erroPagamentos } = await admin.from('payments')
      .select('id,stripe_transfer_id,confirma_reserva,created_at').eq('booking_id', viagemId)
      .order('created_at').limit(100)
    if (erroPagamentos) throw erroPagamentos
    const anterior = pagamentos?.find((p) => p.stripe_transfer_id)
    if (anterior) return json({ transfer_id: anterior.stripe_transfer_id, ja_transferido: true })
    const pagamento = pagamentos?.find((p) => p.confirma_reserva) ?? pagamentos?.[0]
    const { error: erroRegistro } = await admin.from('reserva_repasses')
      .upsert({ viagem_id: viagemId, destino: stripeAccountId, centavos: valorEmCentavos(amount) },
        { onConflict: 'viagem_id', ignoreDuplicates: true })
    if (erroRegistro) throw erroRegistro
    const { data: registro, error } = await admin.from('reserva_repasses')
      .select('*').eq('viagem_id',viagemId).single()
    if (error) throw error
    if (registro.stripe_transfer_id) return json({ transfer_id: registro.stripe_transfer_id, ja_transferido: true })

    const stripe = criarClienteStripe()
    let transfer
    if (Date.now() - Date.parse(registro.iniciado_em) >= 23 * 3600_000) {
      const anteriores = await stripe.transfers.list({ transfer_group: viagemId, limit: 2 })
      transfer = anteriores.data.find((t) => t.metadata.viagem_id === viagemId && t.destination === registro.destino && t.amount === Number(registro.centavos))
      if (!transfer) return json({ erro: 'Repasse pendente de conciliação' }, 409)
    } else {
      transfer = await stripe.transfers.create({ amount: Number(registro.centavos), currency: 'usd',
        destination: registro.destino, transfer_group: viagemId, metadata: { viagem_id: viagemId } },
        { idempotencyKey: 'jemani-repasse-' + viagemId })
    }
    if (pagamento) {
      const { error } = await admin.from('payments').update({ stripe_transfer_id: transfer.id }).eq('id', pagamento.id)
      if (error) throw error
    }
    const { error: erroRepasse } = await admin.from('reserva_repasses')
      .update({ stripe_transfer_id: transfer.id }).eq('viagem_id',viagemId)
    if (erroRepasse) throw erroRepasse

    return json({
      transfer_id: transfer.id,
      amount: transfer.amount,
      destination: transfer.destination,
    })
  } catch (err) {
    if (err instanceof RespostaAuth) return json({ erro: err.message }, err.status)
    const mensagem = err instanceof Error ? err.message : 'Erro ao transferir'
    return json({ erro: mensagem }, 500)
  }
})
