import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'

function distanciaKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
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

function instante(data: string, horario: string) {
  const [ano, mes, dia] = String(data).slice(0, 10).split('-').map(Number)
  const [hora, minuto] = String(horario).slice(0, 5).split(':').map(Number)
  if (!ano || !mes || !dia) return NaN
  return Date.UTC(ano, mes - 1, dia, hora || 0, minuto || 0)
}

function janelaCorrida(corrida: Record<string, unknown>) {
  const inicioIso = corrida.inicio_agendado ? new Date(String(corrida.inicio_agendado)).getTime() : NaN
  const fimIso = corrida.fim_agendado ? new Date(String(corrida.fim_agendado)).getTime() : NaN
  if (Number.isFinite(inicioIso) && Number.isFinite(fimIso) && fimIso > inicioIso) {
    return { inicio: inicioIso, fim: fimIso }
  }
  const inicio = instante(String(corrida.data_viagem ?? ''), String(corrida.horario ?? '00:00'))
  const minutos = Number(corrida.duracao_contratada_minutos)
  const duracao = Number.isFinite(minutos) && minutos > 0 ? minutos : 120
  return { inicio, fim: inicio + duracao * 60_000 }
}

function conflita(a: { inicio: number; fim: number }, b: { inicio: number; fim: number }) {
  return a.inicio < b.fim && b.inicio < a.fim
}

async function filtrarEmpresasComVeiculoLivre(
  admin: SupabaseClient,
  viagem: Record<string, unknown>,
  empresas: Record<string, unknown>[],
) {
  if (empresas.length === 0) return empresas
  const ids = empresas.map((empresa) => String(empresa.id))
  const { data: frota, error } = await admin
    .from('vehicles')
    .select('id,empresa_id,categoria_id,capacidade,status')
    .in('empresa_id', ids)
    .neq('status', 'inativo')
  if (error) throw new Error(error.message)

  const passageiros = Number(viagem.passageiros) || 1
  const categoria = String(viagem.categoria_id)
  const daCategoria = (frota ?? []).filter(
    (veiculo) =>
      String(veiculo.categoria_id) === categoria && Number(veiculo.capacidade) >= passageiros,
  )
  const veiculoIds = daCategoria.map((veiculo) => String(veiculo.id))
  let ocupadas: Record<string, unknown>[] = []
  if (veiculoIds.length > 0) {
    const { data, error: erroOcupadas } = await admin
      .from('trips')
      .select('id,veiculo_id,data_viagem,horario,duracao_contratada_minutos,inicio_agendado,fim_agendado,status')
      .in('veiculo_id', veiculoIds)
      .not('status', 'in', '("cancelada","expired","viagem_finalizada")')
    if (erroOcupadas) throw new Error(erroOcupadas.message)
    ocupadas = data ?? []
  }

  const janela = janelaCorrida(viagem)
  const livre = new Set<string>()
  for (const veiculo of daCategoria) {
    const bate = ocupadas.some((outra) => {
      if (String(outra.veiculo_id) !== String(veiculo.id)) return false
      if (String(outra.id) === String(viagem.id)) return false
      return conflita(janela, janelaCorrida(outra))
    })
    if (!bate) livre.add(String(veiculo.empresa_id))
  }

  const origemLat = viagem.origem_lat != null ? Number(viagem.origem_lat) : NaN
  const origemLng = viagem.origem_lng != null ? Number(viagem.origem_lng) : NaN
  return empresas.filter((empresa) => {
    const lat = empresa.latitude != null ? Number(empresa.latitude) : NaN
    const lng = empresa.longitude != null ? Number(empresa.longitude) : NaN
    const raioBruto = Number(empresa.raio_atendimento_km)
    const raio = Number.isFinite(raioBruto) && raioBruto > 0 ? raioBruto : 80
    if (![origemLat, origemLng, lat, lng].every(Number.isFinite)) return false
    if (distanciaKm(origemLat, origemLng, lat, lng) > raio) return false
    return livre.has(String(empresa.id))
  })
}

/**
 * Marca a viagem como aguardando_empresa e cria ofertas às empresas elegíveis.
 * Usa service role (admin client).
 */
export async function distribuirOfertasAposPagamento(
  admin: SupabaseClient,
  viagemId: string,
  motivo = 'pagamento_confirmado',
): Promise<{ ofertas: number; status: string }> {
  const { data: viagem, error: erroViagem } = await admin
    .from('trips')
    .select(
      'id,categoria_id,origem_lat,origem_lng,payment_status,status,empresa_id,version,passageiros,data_viagem,horario,duracao_contratada_minutos,inicio_agendado,fim_agendado',
    )
    .eq('id', viagemId)
    .maybeSingle()

  if (erroViagem) throw new Error(erroViagem.message)
  if (!viagem) throw new Error('Viagem não encontrada')
  if (viagem.empresa_id) {
    return { ofertas: 0, status: String(viagem.status) }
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

  const { data: empresas, error: erroEmpresas } = await admin.rpc(
    'empresas_para_distribuicao',
    { p_categoria_id: viagem.categoria_id },
  )
  if (erroEmpresas) throw new Error(erroEmpresas.message)

  const { data: empresaDaVez, error: erroQueda } = await admin.rpc('escolher_empresa_queda', {
    p_viagem_id: viagemId,
  })
  const quedaIndisponivel = Boolean(
    erroQueda &&
      /escolher_empresa_queda|schema cache|does not exist|Could not find the function/i.test(
        erroQueda.message,
      ),
  )
  if (erroQueda && !quedaIndisponivel) throw new Error(erroQueda.message)

  const origemLat =
    viagem.origem_lat != null ? Number(viagem.origem_lat) : NaN
  const origemLng =
    viagem.origem_lng != null ? Number(viagem.origem_lng) : NaN
  const listaBruta = Array.isArray(empresas) ? empresas : []
  const lista = quedaIndisponivel
    ? listaBruta
    : listaBruta.filter(
        (empresa: Record<string, unknown>) => String(empresa.id) === String(empresaDaVez ?? ''),
      )
  const elegiveis = await filtrarEmpresasComVeiculoLivre(admin, viagem, lista)
  const ofertas = elegiveis.map((empresa: Record<string, unknown>) => {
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
