import { createClient } from '@supabase/supabase-js'

function liberarCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type, apikey, x-client-info')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
}

function simulacaoPermitida() {
  const bruto = process.env.ALLOW_DEV_PAYMENT
  if (bruto == null || String(bruto).trim() === '') return true
  const flag = String(bruto).trim().toLowerCase()
  return flag !== 'false' && flag !== '0' && flag !== 'off' && flag !== 'no'
}

export default async function handler(req, res) {
  liberarCors(res)
  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }
  if (req.method !== 'POST') {
    res.status(405).json({ erro: 'Método não permitido' })
    return
  }

  if (!simulacaoPermitida()) {
    res.status(403).json({ erro: 'Simulação de pagamento desligada no servidor' })
    return
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
    const viagemId = String(body.viagem_id ?? '').trim()
    if (!viagemId) {
      res.status(400).json({ erro: 'viagem_id obrigatório' })
      return
    }

    const url =
      process.env.SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      'https://qdiocaeoevxhdsrtcahn.supabase.co'
    const service = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
    const anon = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || ''
    const auth = req.headers.authorization || ''

    if (!service) {
      // Sem service role na Vercel: tenta a Edge Function do Supabase.
      if (!anon) {
        res.status(500).json({ erro: 'Supabase admin não configurado' })
        return
      }
      const resp = await fetch(`${url}/functions/v1/pagamento-simulado`, {
        method: 'POST',
        headers: {
          Authorization: auth || `Bearer ${anon}`,
          apikey: anon,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ viagem_id: viagemId }),
      })
      const data = await resp.json().catch(() => ({}))
      if (!resp.ok) {
        res.status(resp.status).json({ erro: data.erro || 'Falha ao simular pagamento' })
        return
      }
      res.status(200).json(data)
      return
    }

    const admin = createClient(url, service)

    // Valida o JWT do cliente e se ele é dono da corrida (ou admin).
    if (!auth.startsWith('Bearer ')) return res.status(401).json({ erro: 'Sessão obrigatória' })
    {
      const token = auth.slice(7)
      const userClient = createClient(url, anon || service, {
        global: { headers: { Authorization: `Bearer ${token}` } },
      })
      const { data: userData, error: userErro } = await userClient.auth.getUser(token)
      if (userErro || !userData?.user) {
        res.status(401).json({ erro: 'Não autenticado' })
        return
      }
      const { data: viagem } = await admin
        .from('trips')
        .select('id,cliente_id,empresa_id')
        .eq('id', viagemId)
        .maybeSingle()
      if (!viagem) {
        res.status(404).json({ erro: 'Viagem não encontrada' })
        return
      }
      const { data: perfil } = await admin
        .from('profiles')
        .select('tipo,ativo')
        .eq('id', userData.user.id)
        .maybeSingle()
      if (!perfil?.ativo) return res.status(403).json({ erro: 'Perfil inativo' })
      const adminOk = perfil?.tipo === 'admin'
      if (!adminOk && viagem.cliente_id !== userData.user.id) {
        res.status(403).json({ erro: 'Sem permissão' })
        return
      }
      if (viagem.empresa_id) {
        res.status(200).json({ pago: true, ja_atribuida: true, ofertas: 0 })
        return
      }
    }

    const {data: resultado,error} = await admin.rpc('confirmar_pagamento_reserva', {
      p_viagem_id: viagemId, p_motivo:'pagamento_simulado' })
    if (error) throw error

    res.status(200).json({
      pago: true,
      ofertas: resultado.ofertas,
      status: resultado.status,
    })
  } catch (err) {
    const mensagem = err instanceof Error ? err.message : 'Erro ao simular pagamento'
    res.status(500).json({ erro: mensagem })
  }
}
