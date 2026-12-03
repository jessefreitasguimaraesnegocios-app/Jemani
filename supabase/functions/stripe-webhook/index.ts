import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { CORS, json } from '../_shared/cors.ts'
import { criarClienteStripe } from '../_shared/stripe.ts'
import { confirmarSessao } from '../_shared/checkoutReserva.js'

/**
 * Webhook Stripe — confirma pagamento só se valor bater com a viagem (ou metadata).
 */
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ erro: 'Método não permitido' }, 405)

  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET')
  if (!secret) return json({ erro: 'STRIPE_WEBHOOK_SECRET não configurada' }, 500)

  const assinatura = req.headers.get('stripe-signature')
  if (!assinatura) return json({ erro: 'Assinatura ausente' }, 400)

  const bruto = await req.text()
  const stripe = criarClienteStripe()

  let evento
  try {
    evento = await stripe.webhooks.constructEventAsync(bruto, assinatura, secret)
  } catch (err) {
    const mensagem = err instanceof Error ? err.message : 'Assinatura inválida'
    return json({ erro: mensagem }, 400)
  }

  if (
    evento.type !== 'checkout.session.completed' &&
    evento.type !== 'checkout.session.async_payment_succeeded'
  ) {
    return json({ recebido: true, ignorado: evento.type })
  }

  const session = evento.data.object as {
    id: string
    payment_status?: string
    amount_total?: number | null
    payment_intent?: string | { id?: string }
    metadata?: Record<string, string>
  }

  const viagemId = session.metadata?.viagem_id
  if (!viagemId) return json({ recebido: true, aviso: 'sem viagem_id' })

  if (session.metadata?.extensao_id || session.payment_status !== 'paid') return json({ recebido: true })
  const url = Deno.env.get('SUPABASE_URL')
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !service) return json({ erro: 'Supabase indisponível' }, 503)
  const admin = createClient(url, service)
  const { data: viagem, error } = await admin.from('trips').select('id,cliente_id,preco_total').eq('id',viagemId).maybeSingle()
  if (error || !viagem) return json({ erro: 'Reserva indisponível' }, 503)
  try { return json(await confirmarSessao(admin,session,viagem)) }
  catch { return json({ erro: 'Falha ao confirmar a reserva' }, 409) }
})
