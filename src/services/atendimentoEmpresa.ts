import { calcularDistanciaKm } from '@/services/mapasService'
import type { AgendamentoVeiculo, Empresa, Motorista, Veiculo, Viagem } from '@/types'

export const RAIO_PADRAO_KM = 80
export const DURACAO_PADRAO_MIN = 120

const ENCERRADAS = new Set(['viagem_finalizada', 'cancelada', 'expired'])

export function raioDaEmpresa(empresa: Pick<Empresa, 'raio_atendimento_km'>) {
  const n = Number(empresa.raio_atendimento_km)
  if (Number.isFinite(n) && n > 0) return n
  return RAIO_PADRAO_KM
}

export function raioInformadoValido(valor: string) {
  const n = Number(valor)
  return Number.isInteger(n) && n >= 1 && n <= 500
}

function minutosRelogio(horario: string) {
  const [hora, minuto] = horario.slice(0, 5).split(':').map(Number)
  if (!Number.isFinite(hora) || !Number.isFinite(minuto)) return 0
  return hora * 60 + minuto
}

function instanteLocal(data: string, horario: string) {
  const [ano, mes, dia] = data.split('-').map(Number)
  if (!ano || !mes || !dia) return NaN
  return Date.UTC(ano, mes - 1, dia, 0, minutosRelogio(horario))
}

export type JanelaHorario = { inicio: number; fim: number }

type CorridaComHorario = Pick<
  Viagem,
  | 'id'
  | 'data_viagem'
  | 'horario'
  | 'duracao_contratada_minutos'
  | 'inicio_agendado'
  | 'fim_agendado'
  | 'status'
  | 'veiculo_id'
  | 'motorista_id'
>

export function janelaDaCorrida(
  viagem: Pick<
    Viagem,
    'data_viagem' | 'horario' | 'duracao_contratada_minutos' | 'inicio_agendado' | 'fim_agendado'
  >,
): JanelaHorario {
  if (viagem.inicio_agendado && viagem.fim_agendado) {
    const inicio = new Date(viagem.inicio_agendado).getTime()
    const fim = new Date(viagem.fim_agendado).getTime()
    if (Number.isFinite(inicio) && Number.isFinite(fim) && fim > inicio) return { inicio, fim }
  }
  const inicio = instanteLocal(viagem.data_viagem, viagem.horario)
  const minutos =
    viagem.duracao_contratada_minutos && viagem.duracao_contratada_minutos > 0
      ? viagem.duracao_contratada_minutos
      : DURACAO_PADRAO_MIN
  return { inicio, fim: inicio + minutos * 60_000 }
}

export function janelasConflitam(a: JanelaHorario, b: JanelaHorario) {
  return a.inicio < b.fim && b.inicio < a.fim
}

function janelaServico(item: Pick<AgendamentoVeiculo, 'data' | 'horario'>): JanelaHorario {
  const inicio = instanteLocal(item.data, item.horario)
  return { inicio, fim: inicio + DURACAO_PADRAO_MIN * 60_000 }
}

export function veiculoLivreNoHorario(params: {
  veiculoId: string
  viagem: Pick<
    Viagem,
    'id' | 'data_viagem' | 'horario' | 'duracao_contratada_minutos' | 'inicio_agendado' | 'fim_agendado'
  >
  viagens: CorridaComHorario[]
  agendamentos?: AgendamentoVeiculo[]
}) {
  const janela = janelaDaCorrida(params.viagem)
  if (!Number.isFinite(janela.inicio)) return false
  const ocupado = params.viagens.some((outra) => {
    if (outra.id === params.viagem.id) return false
    if (outra.veiculo_id !== params.veiculoId) return false
    if (ENCERRADAS.has(outra.status)) return false
    return janelasConflitam(janela, janelaDaCorrida(outra))
  })
  if (ocupado) return false
  return !(params.agendamentos ?? []).some((item) => {
    if (item.veiculo_id !== params.veiculoId) return false
    return janelasConflitam(janela, janelaServico(item))
  })
}

export function motoristaLivreNoHorario(params: {
  motoristaId: string
  viagem: Pick<
    Viagem,
    'id' | 'data_viagem' | 'horario' | 'duracao_contratada_minutos' | 'inicio_agendado' | 'fim_agendado'
  >
  viagens: CorridaComHorario[]
}) {
  const janela = janelaDaCorrida(params.viagem)
  if (!Number.isFinite(janela.inicio)) return false
  return !params.viagens.some((outra) => {
    if (outra.id === params.viagem.id) return false
    if (outra.motorista_id !== params.motoristaId) return false
    if (ENCERRADAS.has(outra.status)) return false
    return janelasConflitam(janela, janelaDaCorrida(outra))
  })
}

export function escolherVeiculoDaCorrida(params: {
  empresaId: string
  viagem: Viagem
  veiculos: Veiculo[]
  viagens: Viagem[]
  agendamentos?: AgendamentoVeiculo[]
  motoristas?: Motorista[]
  exigeShield?: boolean
}): { veiculo: Veiculo; motorista?: Motorista } | null {
  const passageiros = params.viagem.passageiros || 1
  const candidatos = params.veiculos.filter((veiculo) => {
    if (veiculo.empresa_id !== params.empresaId) return false
    if (veiculo.categoria_id !== params.viagem.categoria_id) return false
    if (veiculo.status === 'inativo') return false
    if (veiculo.capacidade < passageiros) return false
    return veiculoLivreNoHorario({
      veiculoId: veiculo.id,
      viagem: params.viagem,
      viagens: params.viagens,
      agendamentos: params.agendamentos,
    })
  })
  if (candidatos.length === 0) return null

  const porId = new Map((params.motoristas ?? []).map((motorista) => [motorista.id, motorista]))

  function motoristaDoVeiculo(veiculo: Veiculo) {
    if (!veiculo.motorista_fixo_id) return undefined
    const motorista = porId.get(veiculo.motorista_fixo_id)
    if (!motorista || motorista.status === 'inativo') return undefined
    if (motorista.empresa_id !== params.empresaId) return undefined
    if (params.exigeShield && !motorista.eh_categoria_shield) return undefined
    if (
      !motoristaLivreNoHorario({
        motoristaId: motorista.id,
        viagem: params.viagem,
        viagens: params.viagens,
      })
    ) {
      return undefined
    }
    return motorista
  }

  candidatos.sort((a, b) => {
    const peso = (veiculo: Veiculo) =>
      motoristaDoVeiculo(veiculo) ? 0 : veiculo.motorista_fixo_id ? 2 : 1
    return peso(a) - peso(b)
  })

  const veiculo = candidatos[0]
  return { veiculo, motorista: motoristaDoVeiculo(veiculo) }
}

export function empresaPodeAtenderCorrida(params: {
  empresa: Empresa
  viagem: Viagem
  veiculos: Veiculo[]
  viagens: Viagem[]
  agendamentos?: AgendamentoVeiculo[]
}): { ok: boolean; motivo?: string; distanciaKm?: number } {
  const { empresa, viagem } = params
  if (empresa.status !== 'ativa') return { ok: false, motivo: 'Empresa inativa' }
  if (!empresa.habilitada_receber) return { ok: false, motivo: 'Não habilitada a receber corridas' }
  if (empresa.categorias_ids.length > 0 && !empresa.categorias_ids.includes(viagem.categoria_id)) {
    return { ok: false, motivo: 'Categoria de veículo não atendida' }
  }
  const temBase =
    typeof empresa.latitude === 'number' &&
    typeof empresa.longitude === 'number' &&
    typeof viagem.origem_lat === 'number' &&
    typeof viagem.origem_lng === 'number'
  if (!temBase) return { ok: false, motivo: 'Sem endereço-base para medir o raio' }
  const distanciaKm = calcularDistanciaKm(
    viagem.origem_lat!,
    viagem.origem_lng!,
    empresa.latitude!,
    empresa.longitude!,
  )
  if (distanciaKm > raioDaEmpresa(empresa)) {
    return { ok: false, motivo: 'Fora do raio de atendimento', distanciaKm }
  }
  const reserva = escolherVeiculoDaCorrida({
    empresaId: empresa.id,
    viagem,
    veiculos: params.veiculos,
    viagens: params.viagens,
    agendamentos: params.agendamentos,
  })
  if (!reserva) {
    return { ok: false, motivo: 'Sem o veículo solicitado livre nesse horário', distanciaKm }
  }
  return { ok: true, distanciaKm }
}
