import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { viagemParaPagamento, abrirCheckout } from '../supabase/functions/_shared/checkoutReserva.js'

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'authorization,content-type,apikey,x-client-info')
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).end()
  const key = process.env.STRIPE_SECRET_KEY || ''
  if (!key.startsWith('sk_test_')) return res.status(503).json({ erro: 'Checkout de teste indisponível' })
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
    const admin = createClient(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
    const token = req.headers.authorization?.replace(/^Bearer /i, '')
    if (!token) return res.status(401).json({ erro: 'Sessão obrigatória' })
    const { data: { user } } = await admin.auth.getUser(token)
    if (!user) return res.status(401).json({ erro: 'Sessão inválida' })
    const { data: perfil } = await admin.from('profiles').select('tipo,ativo').eq('id',user.id).maybeSingle()
    if (!perfil?.ativo) return res.status(403).json({ erro: 'Perfil inativo' })
    const viagem = await viagemParaPagamento(admin,body.viagem_id,user.id,perfil.tipo === 'admin')
    const stripe = new Stripe(key)
    const origem = process.env.APP_URL || 'https://jemani.vercel.app'
    return res.status(200).json(await abrirCheckout(admin, stripe, viagem, body, origem))
  } catch (err) {
    return res.status(400).json({ erro: err.message || 'Falha no pagamento' })
  }
}
