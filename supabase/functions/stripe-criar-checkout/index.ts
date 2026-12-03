import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { CORS, json } from '../_shared/cors.ts'
import { clienteAdmin, exigirUsuario, RespostaAuth } from '../_shared/auth.ts'
import { limitarTaxa, resposta429 } from '../_shared/rateLimit.ts'
import { criarClienteStripe } from '../_shared/stripe.ts'
import { viagemParaPagamento, abrirCheckout } from '../_shared/checkoutReserva.js'

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ erro: 'Método não permitido' }, 405)
  try {
    const { user, perfil } = await exigirUsuario(req)
    const limite = await limitarTaxa({
      chave: `stripe-criar-checkout:${user.id}`,
      limite: 10,
      janelaSegundos: 60,
    })
    if (!limite.ok) return resposta429(limite.retryAfterSegundos)

    const body = await req.json()
    const admin = clienteAdmin()
    const viagem = await viagemParaPagamento(admin, body.viagem_id, user.id, perfil.tipo === 'admin')
    const stripe = criarClienteStripe()
    const origem = Deno.env.get('APP_URL') || 'https://jemani.vercel.app'
    return json(await abrirCheckout(admin, stripe, viagem, body, origem))
  } catch (err) {
    return json({ erro: err instanceof Error ? err.message : 'Falha no pagamento' }, err instanceof RespostaAuth ? err.status : 400)
  }
})
