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

function distanciaKm(lat1, lng1, lat2, lng2) {
  const r = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2
  return Math.round(r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 100) / 100
}

async function distribuirOfertasAposPagamento(admin, viagemId, motivo) {
  const { data: viagem, error: erroViagem } = await admin
    .from('trips')
    .select('id,categoria_id,origem_lat,origem_lng,payment_status,status,empresa_id,version,cliente_id')
    .eq('id', viagemId)
    .maybeSingle()

  if (erroViagem) throw new Error(erroViagem.message)
  if (!viagem) throw new Error('Viagem não encontrada')
  if (viagem.empresa_id) {
    return { ofertas: 0, status: String(viagem.status), ja_atribuida: true }
  }

  const agora = new Date().toISOString()

  if (viagem.payment_status !== 'paid') {
    const { error } = await admin
      .from('trips')
      .update({
        status: 'paid',
        payment_status: 'paid',
        updated_at: agora,
        version: Number(viagem.version ?? 1) + 1,
      })
      .eq('id', viagemId)
    if (error) throw new Error(error.message)
  }

  const { data: empresas, error: erroEmpresas } = await admin.rpc('empresas_para_distribuicao', {
    p_categoria_id: viagem.categoria_id,
  })
  if (erroEmpresas) throw new Error(erroEmpresas.message)

  const origemLat = viagem.origem_lat != null ? Number(viagem.origem_lat) : NaN
  const origemLng = viagem.origem_lng != null ? Number(viagem.origem_lng) : NaN
  const lista = Array.isArray(empresas) ? empresas : []
  const ofertas = lista.map((empresa) => {
    const lat = empresa.latitude != null ? Number(empresa.latitude) : NaN
    const lng = empresa.longitude != null ? Number(empresa.longitude) : NaN
    const km =
      Number.isFinite(origemLat) &&
      Number.isFinite(origemLng) &&
      Number.isFinite(lat) &&
      Number.isFinite(lng)
        ? distanciaKm(origemLat, origemLng, lat, lng)
        : null
    return {
      viagem_id: viagemId,
      empresa_id: String(empresa.id),
      status: 'oferecida',
      motivo,
      distancia_km: km,
      created_at: agora,
    }
  })

  if (ofertas.length > 0) {
    const { error: erroOfertas } = await admin.from('trip_assignments').upsert(ofertas, {
      onConflict: 'viagem_id,empresa_id',
    })
    if (erroOfertas) throw new Error(erroOfertas.message)
  }

  const { data: atual } = await admin
    .from('trips')
    .select('version')
    .eq('id', viagemId)
    .maybeSingle()

  const { error: erroStatus } = await admin
    .from('trips')
    .update({
      status: 'aguardando_empresa',
      payment_status: 'paid',
      updated_at: agora,
      version: Number(atual?.version ?? viagem.version ?? 1) + 1,
    })
    .eq('id', viagemId)
  if (erroStatus) throw new Error(erroStatus.message)

  return { ofertas: ofertas.length, status: 'aguardando_empresa' }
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
    if (auth.startsWith('Bearer ')) {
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
        .select('tipo')
        .eq('id', userData.user.id)
        .maybeSingle()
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

    const resultado = await distribuirOfertasAposPagamento(
      admin,
      viagemId,
      'pagamento_simulado',
    )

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
