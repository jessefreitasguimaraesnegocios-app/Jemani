import { escolherVeiculoDaCorrida, raioDaEmpresa } from '@/services/atendimentoEmpresa'
import { calcularDistanciaKm } from '@/services/mapasService'
import type { AgendamentoVeiculo, Empresa, HistoricoDistribuicao, Veiculo, Viagem } from '@/types'
import { gerarId, agoraIso } from '@/utils/format'

const STATUS_AGUARDANDO_OFERTA = new Set(['aguardando_empresa', 'oferta_enviada', 'paid'])

/** Corridas pagas ainda sem empresa, prontas para oferta por e-mail. */
export function listarCorridasAguardandoOferta(viagens: Viagem[]): Viagem[] {
  return viagens
    .filter(
      (viagem) =>
        viagem.payment_status === 'paid' &&
        STATUS_AGUARDANDO_OFERTA.has(viagem.status) &&
        !viagem.empresa_id,
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export interface EmpresaComDistancia {
  empresa: Empresa
  distancia_km: number
}

export type ContextoDistribuicao = {
  viagem?: Viagem
  viagens?: Viagem[]
  agendamentos?: AgendamentoVeiculo[]
}

export function empresaElegivel(
  empresa: Empresa,
  categoriaId: string,
  veiculos?: Veiculo[],
  contexto?: ContextoDistribuicao,
): { ok: boolean; motivo?: string } {
  if (empresa.status !== 'ativa') return { ok: false, motivo: 'Empresa inativa' }
  if (!empresa.habilitada_receber) return { ok: false, motivo: 'Não habilitada a receber corridas' }
  if (
    empresa.categorias_ids.length > 0 &&
    !empresa.categorias_ids.includes(categoriaId)
  ) {
    return { ok: false, motivo: 'Categoria de veículo não atendida' }
  }
  if (veiculos) {
    const daCategoria = veiculos.filter(
      (veiculo) =>
        veiculo.empresa_id === empresa.id &&
        veiculo.status !== 'inativo' &&
        veiculo.categoria_id === categoriaId,
    )
    if (daCategoria.length === 0) {
      return { ok: false, motivo: 'Sem o veículo solicitado na frota' }
    }
    if (contexto?.viagem) {
      const livre = escolherVeiculoDaCorrida({
        empresaId: empresa.id,
        viagem: contexto.viagem,
        veiculos,
        viagens: contexto.viagens ?? [],
        agendamentos: contexto.agendamentos,
      })
      if (!livre) {
        return { ok: false, motivo: 'Veículo indisponível nesse dia e horário' }
      }
    }
  }
  return { ok: true }
}

/** Ordena empresas elegíveis da mais próxima à mais distante do embarque. */
export function ordenarEmpresasPorProximidade(
  empresas: Empresa[],
  origemLat: number,
  origemLng: number,
  categoriaId: string,
  veiculos?: Veiculo[],
  contexto?: ContextoDistribuicao,
): { ordenadas: EmpresaComDistancia[]; historico: HistoricoDistribuicao[]; viagemId?: string } {
  const historico: HistoricoDistribuicao[] = []
  const elegiveis: EmpresaComDistancia[] = []

  for (const empresa of empresas) {
    const temCoords =
      typeof empresa.latitude === 'number' &&
      typeof empresa.longitude === 'number' &&
      Number.isFinite(empresa.latitude) &&
      Number.isFinite(empresa.longitude)
    const distanciaMedida = temCoords
      ? calcularDistanciaKm(origemLat, origemLng, empresa.latitude!, empresa.longitude!)
      : -1
    const check = empresaElegivel(empresa, categoriaId, veiculos, contexto)
    if (!check.ok) {
      historico.push({
        id: gerarId(),
        viagem_id: '',
        empresa_id: empresa.id,
        distancia_km: distanciaMedida,
        resultado: 'indisponivel',
        motivo: check.motivo,
        created_at: agoraIso(),
      })
      continue
    }
    if (!temCoords || distanciaMedida > raioDaEmpresa(empresa)) {
      historico.push({
        id: gerarId(),
        viagem_id: '',
        empresa_id: empresa.id,
        distancia_km: distanciaMedida,
        resultado: 'indisponivel',
        motivo: temCoords ? 'Fora do raio de atendimento' : 'Sem endereço-base para medir o raio',
        created_at: agoraIso(),
      })
      continue
    }
    elegiveis.push({ empresa, distancia_km: distanciaMedida })
  }

  elegiveis.sort((a, b) => a.distancia_km - b.distancia_km)
  return { ordenadas: elegiveis, historico }
}

function empresaPodeReceberEmail(
  empresa: Empresa,
  categoriaId: string,
  veiculos?: Veiculo[],
): { ok: boolean; motivo?: string } {
  if (empresa.status !== 'ativa') return { ok: false, motivo: 'Empresa inativa' }
  if (!empresa.habilitada_receber) return { ok: false, motivo: 'Não habilitada a receber corridas' }
  if (empresa.categorias_ids.length > 0 && !empresa.categorias_ids.includes(categoriaId)) {
    return { ok: false, motivo: 'Categoria de veículo não atendida' }
  }
  if (veiculos) {
    const frotaAtiva = veiculos.filter(
      (veiculo) => veiculo.empresa_id === empresa.id && veiculo.status !== 'inativo',
    )
    if (
      frotaAtiva.length > 0 &&
      !frotaAtiva.some((veiculo) => veiculo.categoria_id === categoriaId)
    ) {
      return { ok: false, motivo: 'Sem veículo dessa categoria na frota' }
    }
  }
  return { ok: true }
}

/** Lista do admin para enviar e-mail: todas as empresas da categoria, da mais próxima à mais distante. */
export function ordenarEmpresasParaEmail(
  empresas: Empresa[],
  origemLat: number,
  origemLng: number,
  categoriaId: string,
  veiculos?: Veiculo[],
): EmpresaComDistancia[] {
  const lista: EmpresaComDistancia[] = []
  for (const empresa of empresas) {
    if (!empresaPodeReceberEmail(empresa, categoriaId, veiculos).ok) continue
    const temCoords =
      typeof empresa.latitude === 'number' &&
      typeof empresa.longitude === 'number' &&
      Number.isFinite(empresa.latitude) &&
      Number.isFinite(empresa.longitude)
    const distancia_km = temCoords
      ? calcularDistanciaKm(origemLat, origemLng, empresa.latitude!, empresa.longitude!)
      : 9999
    lista.push({ empresa, distancia_km })
  }
  lista.sort((a, b) => a.distancia_km - b.distancia_km)
  return lista
}

export function anexarViagemAoHistorico(
  historico: HistoricoDistribuicao[],
  viagemId: string,
): HistoricoDistribuicao[] {
  return historico.map((h) => ({ ...h, viagem_id: viagemId || h.viagem_id }))
}
