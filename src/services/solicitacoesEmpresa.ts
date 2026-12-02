import { empresaPodeAtenderCorrida } from '@/services/atendimentoEmpresa'
import type { AgendamentoVeiculo, AtribuicaoViagem, Empresa, Veiculo, Viagem } from '@/types'

const STATUS_OFERTA_ABERTA = new Set(['aguardando_empresa', 'oferta_enviada', 'paid'])

export type OfertaDisponivelEmpresa = {
  atribuicao: AtribuicaoViagem
  viagem: Viagem
}

/**
 * Ofertas que a empresa realmente pode aceitar (mesma regra da tela /empresa/solicitacoes).
 * Badge do menu deve usar só esta contagem.
 */
export function listarOfertasDisponiveisEmpresa(params: {
  empresa: Empresa
  atribuicoes: AtribuicaoViagem[]
  viagens: Viagem[]
  veiculos: Veiculo[]
  agendamentos?: AgendamentoVeiculo[]
}): OfertaDisponivelEmpresa[] {
  const { empresa, atribuicoes, viagens, veiculos, agendamentos } = params
  const vistas = new Set<string>()
  const lista: OfertaDisponivelEmpresa[] = []

  for (const atribuicao of atribuicoes) {
    if (atribuicao.empresa_id !== empresa.id || atribuicao.status !== 'oferecida') continue
    if (vistas.has(atribuicao.viagem_id)) continue
    const viagem = viagens.find((v) => v.id === atribuicao.viagem_id)
    if (!viagem || !STATUS_OFERTA_ABERTA.has(viagem.status)) continue
    if (
      !empresaPodeAtenderCorrida({
        empresa,
        viagem,
        veiculos,
        viagens,
        agendamentos,
      }).ok
    ) {
      continue
    }
    vistas.add(atribuicao.viagem_id)
    lista.push({ atribuicao, viagem })
  }

  return lista
}

export function contarOfertasDisponiveisEmpresa(
  params: Parameters<typeof listarOfertasDisponiveisEmpresa>[0],
) {
  return listarOfertasDisponiveisEmpresa(params).length
}
