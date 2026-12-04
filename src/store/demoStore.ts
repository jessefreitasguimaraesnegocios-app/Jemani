import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { storageZustandPorAba } from '@/lib/storageZustandPorAba'
import { fundirCatalogoComFrota } from '@/data/catalogoFotosFrota'
import { completarCatalogo, criarDadosIniciais, SLUG_SHIELD } from '@/data/seed'
import {
  calcularRepasseComissao,
  lerComissaoPadrao,
  obterComissaoDaEmpresa,
} from '@/services/comissaoService'
import {
  escolherVeiculoDaCorrida,
  empresaPodeAtenderCorrida,
  motoristaLivreNoHorario,
  veiculoLivreNoHorario,
} from '@/services/atendimentoEmpresa'
import {
  anexarViagemAoHistorico,
  ordenarEmpresasPorProximidade,
} from '@/services/distribuicaoService'
import { avancarQuedaLocal, registrarQuedaLocal } from '@/services/quedaCorridas'
import {
  avancarQuedaNuvem,
  escolherEmpresaQuedaNuvem,
  quedaNuvemAusente,
} from '@/services/quedaCorridasNuvem'
import { statusPeloGps } from '@/services/statusPeloGps'
import { fundirViagemNuvem, nuvemEstaAtrasada } from '@/services/fundirViagemNuvem'
import { calcularDistanciaKm } from '@/services/mapasService'
import { marcarPagamentoSimulado, transferirParaEmpresa } from '@/lib/stripeApi'
import { emitirAvisoSistema } from '@/utils/avisoSistema'
import {
  deveGravarPosicaoTurnoNuvem,
  deveGravarPosicaoViagemNuvem,
  LIMIAR_LOCAL_GRAUS,
  posicaoMudouBastante,
  registrarEnvioPosicaoTurno,
  registrarEnvioPosicaoViagem,
  statusExigeGpsCorrida,
} from '@/services/gpsMotorista'
import { usarNuvemComoFonte } from '@/lib/nuvemAtiva'
import {
  cadastrarClienteNuvem,
  entrarContaNuvem,
  gravarOfertasNuvem,
  listarEmpresasParaDistribuicaoNuvem,
  sairNuvem,
  buscarViagemNuvem,
  gravarPosicaoNuvem,
  gravarViagemNuvem,
  gravarViagensNuvem,
} from '@/services/nuvemCorrida'
import {
  CHAVES_CONFIG_NUVEM,
  gravarCategoriaNuvem,
  gravarConfiguracaoNuvem,
  gravarEmpresaNuvem,
  gravarEmpresasNuvem,
  gravarRegraPrecoNuvem,
} from '@/services/nuvemCatalogo'
import {
  lerParadasPorBloco,
  lerRaioParadasKm,
  liberadasDaViagem,
  slotsParadaRestantes,
  validarParadaNoRaio,
} from '@/services/paradasHourly'
import { gravarComissaoNuvem } from '@/services/nuvemComissoes'
import { alinharCategoriaIdVeiculo } from '@/services/frotaCliente'
import { apagarVeiculoNuvem, gravarVeiculoNuvem } from '@/services/nuvemVeiculos'
import {
  apagarNotificacoesNuvem,
  gravarNotificacaoNuvem,
  marcarNotificacaoLidaNuvem,
} from '@/services/nuvemNotificacoes'
import {
  confirmarExtensaoNaNuvem,
  gravarExtensaoNuvem,
} from '@/services/nuvemExtensoes'
import { gravarAvaliacaoNuvem } from '@/services/nuvemAvaliacoes'
import {
  atualizarMotoristaNuvem,
  criarMotoristaNoSupabase,
} from '@/services/motoristaEmpresaService'
import {
  apagarAgendamentoNuvem,
  gravarAgendamentoNuvem,
  gravarHistoricoNuvem,
  gravarMensagemNuvem,
  gravarTurnoNuvem,
} from '@/services/nuvemOperacao'
import {
  confirmarSessaoCheckoutStripe,
  permitirSimulacaoPagamentoDev,
  simularPagamentoDev,
} from '@/services/pagamentoService'
import {
  calcularPrecoExtensao,
  calcularPrecoHourly,
  ehHourly,
  formatarExtensaoConfirmada,
  hourlyConfigurado,
  montarJanelaHourly,
  motoristaTemConflito,
  OPCOES_EXTENSAO_MINUTOS,
  avisoPendente,
  rotuloDuracao,
} from '@/services/hourlyChauffeur'
import { calcularPrecoViagem } from '@/services/precoService'
import {
  enderecoTemCoordenadas,
  validarAntecedenciaMinima,
} from '@/services/reservaValidacao'
import type {
  Avaliacao,
  AtribuicaoViagem,
  AgendamentoVeiculo,
  AuditLog,
  AvisoHourly,
  CategoriaVeiculo,
  Comissao,
  ConfiguracaoPlataforma,
  DespesaEmpresa,
  DespesaPlataforma,
  Empresa,
  EnderecoLocal,
  ExtensaoViagem,
  FotoCatalogoVeiculo,
  ConviteOferta,
  HistoricoDistribuicao,
  HistoricoStatus,
  MensagemEmpresa,
  MensalidadeEmpresa,
  ModalidadeViagem,
  Motorista,
  Notificacao,
  Pagamento,
  ParadaHourly,
  Perfil,
  PlanoAcessoEmpresa,
  RegraPreco,
  StatusMensalidade,
  StatusViagem,
  TipoServicoVeiculo,
  TipoUsuario,
  TurnoMotorista,
  Veiculo,
  Viagem,
  VinculoMotoristaVeiculo,
} from '@/types'
import {
  apagarDespesaEmpresaNuvem,
  gravarDespesaEmpresaNuvem,
} from '@/services/nuvemDespesasEmpresa'
import {
  apagarVinculoMotoristaNuvem,
  gravarVinculoMotoristaNuvem,
} from '@/services/nuvemVinculosMotorista'
import { supabase } from '@/lib/supabase'
import {
  calcularExpiracaoConvite,
  gerarTokenConvite,
  hashearTokenConvite,
  montarUrlConvite,
  situacaoConvite,
  type SituacaoConvite,
} from '@/services/conviteOferta'
import { nuvemAtiva } from '@/lib/nuvemAtiva'
import {
  aceitarConviteNuvem,
  consultarConviteNuvem,
  gravarConviteNuvem,
  revogarConvitesAbertosNuvem,
  type RespostaConsultaConvite,
} from '@/services/nuvemConvite'
import { enderecoProntoParaReserva } from '@/utils/endereco'
import { dispararFeedbackAlerta } from '@/utils/feedbackAlerta'
import { agoraIso, gerarCodigoViagem, gerarId } from '@/utils/format'
import { enviarOfertaEmailAutomatico, ErroEnvioOfertaEmail } from '@/services/enviarOfertaEmail'
import {
  abrirGmailCompose,
  corpoOfertaCorrida,
  corpoOfertaCorridaHtml,
} from '@/utils/gmailCompose'

export type VisaoConvitePublico = {
  situacao: SituacaoConvite
  codigo: string
  origem: string
  destino: string
  data_viagem: string
  horario: string
  valor_empresa?: number
  passageiros?: number
  empresa_nome?: string
  expires_at?: string
  accepted_at?: string
}

export interface DadosReserva {
  codigoCupom?: string
  idReservaCupom?: string
  slugReservaDireta?: string
  modalidade?: ModalidadeViagem
  origemEndereco: EnderecoLocal
  destinoEndereco?: EnderecoLocal | null
  data_viagem: string
  horario: string
  passageiros: number
  categoria_id: string
  duracao_minutos?: number
  malas?: number
  numero_voo?: string
  nome_passageiro?: string
  observacoes?: string
  distancia_km?: number
}

interface EstadoDemo {
  empresaDaSessaoId?: string
  sessaoId: string | null
  perfis: Perfil[]
  senhas: Record<string, string>
  empresas: Empresa[]
  categorias: CategoriaVeiculo[]
  veiculos: Veiculo[]
  motoristas: Motorista[]
  configuracoes: ConfiguracaoPlataforma[]
  regrasPreco: RegraPreco[]
  viagens: Viagem[]
  historicos: HistoricoStatus[]
  atribuicoes: AtribuicaoViagem[]
  convitesOferta: ConviteOferta[]
  pagamentos: Pagamento[]
  comissoes: Comissao[]
  vinculosMotoristaVeiculo: VinculoMotoristaVeiculo[]
  despesasEmpresa: DespesaEmpresa[]
  despesasPlataforma: DespesaPlataforma[]
  mensalidades: MensalidadeEmpresa[]
  /** Preferências locais de plano (sobrevivem ao refresh da nuvem). */
  planosAcessoEmpresas: Record<
    string,
    { plano_acesso: PlanoAcessoEmpresa; valor_mensalidade?: number; updated_at: string }
  >
  notificacoes: Notificacao[]
  avaliacoes: Avaliacao[]
  distribuicoes: HistoricoDistribuicao[]
  auditLogs: AuditLog[]
  turnos: TurnoMotorista[]
  mensagensEmpresa: MensagemEmpresa[]
  agendamentosVeiculo: AgendamentoVeiculo[]
  extensoesViagem: ExtensaoViagem[]
  avisosHourly: AvisoHourly[]
  veiculosExcluidos: string[]
  fotosCatalogoVeiculo: FotoCatalogoVeiculo[]

  resetarDemo: () => void
  obterUsuario: () => Perfil | null
  entrar: (email: string, senha: string) => Promise<Perfil>
  cadastrar: (dados: {
    nome: string
    email: string
    senha: string
    telefone?: string
    tipo?: TipoUsuario
  }) => Promise<Perfil>
  sair: () => void

  calcularPreco: (
    categoriaId: string,
    horario: string,
    distanciaKm?: number,
  ) => ReturnType<typeof calcularPrecoViagem>
  calcularPrecoHourlyReserva: (
    categoriaId: string,
    horario: string,
    duracaoMinutos: number,
  ) => ReturnType<typeof calcularPrecoHourly>
  criarViagem: (clienteId: string, dados: DadosReserva) => Promise<Viagem>
  aplicarContaNuvem: (conta: {
    perfil: Perfil
    empresa?: Empresa
    motorista?: Motorista
  }) => void
  substituirViagensNuvem: (viagens: Viagem[]) => void
  substituirOfertasNuvem: (ofertas: AtribuicaoViagem[]) => void
  solicitarExtensaoHourly: (
    viagemId: string,
    minutos: number,
    clienteId: string,
    idempotencyKey?: string,
  ) => Promise<ExtensaoViagem>
  confirmarExtensaoHourlyPaga: (
    extensaoId: string,
    usuarioId: string,
    opcoes?: { provider?: Pagamento['provider']; sessionId?: string },
  ) => Promise<ExtensaoViagem>
  aplicarExtensaoNuvem: (ext: ExtensaoViagem) => void
  aplicarAvaliacaoNuvem: (item: Avaliacao) => void
  verificarAvisosHourly: (agora?: Date) => void
  adicionarParadaHourly: (viagemId: string, endereco: EnderecoLocal) => ParadaHourly
  marcarParadaHourlyChegou: (viagemId: string, paradaId: string) => void
  simularPagamentoEDistribuir: (viagemId: string, usuarioId: string) => Promise<Viagem>
  confirmarPagamentoStripe: (
    viagemId: string,
    usuarioId: string,
    sessionId: string,
  ) => Promise<Viagem>
  iniciarDistribuicaoAposPagamento: (viagemId: string) => Viagem
  completarOfertasComNuvem: (viagemId: string) => Promise<void>
  retomarCorridasPagas: () => void
  garantirOfertasAbertas: () => void
  enviarOfertaEmailEmpresa: (
    viagemId: string,
    empresaId: string,
    adminId?: string,
  ) => Promise<{ viagem: Viagem; urlConvite: string; enviado: boolean; modo: 'automatico' | 'gmail' }>
  consultarConvitePublico: (token: string) => Promise<VisaoConvitePublico>
  aceitarConvitePublico: (token: string) => Promise<VisaoConvitePublico>
  aceitarViagem: (viagemId: string, empresaId: string) => Promise<Viagem>
  recusarViagem: (viagemId: string, empresaId: string) => Promise<void>
  atribuirEquipe: (viagemId: string, motoristaId: string, veiculoId: string) => Viagem
  atualizarStatus: (viagemId: string, status: StatusViagem, usuarioId?: string) => Viagem
  atualizarPosicaoMotorista: (viagemId: string, latitude: number, longitude: number) => void
  aplicarViagemNuvem: (viagem: Viagem, silencioso?: boolean) => void
  aplicarOfertaNuvem: (oferta: AtribuicaoViagem, silencioso?: boolean) => void
  aplicarMensagemNuvem: (mensagem: MensagemEmpresa, silencioso?: boolean) => void
  aplicarTurnoNuvem: (turno: TurnoMotorista) => void
  aplicarAgendamentoNuvem: (item: AgendamentoVeiculo, silencioso?: boolean) => void
  removerAgendamentoNuvem: (id: string) => void
  aplicarHistoricoNuvem: (item: HistoricoStatus) => void
  aplicarNotificacaoNuvem: (item: Notificacao) => void
  limparDuplicatasNuvem: () => void
  aplicarPerfisNuvem: (perfis: Perfil[]) => void
  substituirClientesNuvem: (clientes: Perfil[]) => void
  removerUsuarioLocal: (usuarioId: string) => void
  removerEmpresaLocal: (empresaId: string) => void
  aplicarMotoristasNuvem: (
    motoristas: Motorista[],
    opcoes?: { substituirTodos?: boolean; substituirEmpresaId?: string },
  ) => void
  substituirCatalogoFotosVeiculo: (fotos: FotoCatalogoVeiculo[]) => void
  adicionarFotoCatalogoVeiculo: (foto: FotoCatalogoVeiculo) => void
  removerFotoCatalogoVeiculoLocal: (id: string) => void
  aplicarVeiculosNuvem: (veiculos: Veiculo[]) => void
  aplicarCategoriasNuvem: (categorias: CategoriaVeiculo[]) => void
  aplicarRegrasPrecoNuvem: (regras: RegraPreco[]) => void
  aplicarConfiguracoesNuvem: (configs: ConfiguracaoPlataforma[]) => void
  aplicarEmpresasNuvem: (empresas: Empresa[]) => void
  aplicarComissoesNuvem: (comissoes: Comissao[]) => void
  aplicarVinculosMotoristaNuvem: (vinculos: VinculoMotoristaVeiculo[]) => void
  aplicarDespesasEmpresaNuvem: (despesas: DespesaEmpresa[]) => void
  alternarVinculoMotoristaVeiculo: (dados: {
    empresaId: string
    motoristaId: string
    veiculoId: string
  }) => Promise<VinculoMotoristaVeiculo | null>
  salvarDespesaEmpresa: (
    dados: Omit<DespesaEmpresa, 'id' | 'created_at' | 'updated_at'> & { id?: string },
  ) => Promise<{ despesa: DespesaEmpresa; avisoNuvem?: string }>
  excluirDespesaEmpresa: (id: string) => Promise<{ avisoNuvem?: string }>
  salvarDespesaPlataforma: (
    dados: Omit<DespesaPlataforma, 'id' | 'created_at' | 'updated_at'> & { id?: string },
  ) => DespesaPlataforma
  excluirDespesaPlataforma: (id: string) => void
  solicitarFinalizacao: (viagemId: string) => { ok: boolean; mensagem: string }
  confirmarFinalizacao: (viagemId: string, usuarioId: string, confirmado: boolean) => Viagem
  cancelarViagem: (viagemId: string, usuarioId: string, motivo: string) => Viagem
  criarAvaliacao: (dados: Omit<Avaliacao, 'id' | 'created_at'>) => Promise<Avaliacao>
  marcarNotificacaoLida: (id: string) => void
  /** Remove alertas com mais de 24h se o usuário não estiver em corrida ativa. */
  limparNotificacoesExpiradas: (usuarioId: string) => void
  registrarAudit: (acao: string, usuarioId?: string, entidadeTipo?: string, entidadeId?: string, metadados?: Record<string, unknown>) => void
  atualizarConfiguracao: (chave: string, valor: string) => void
  atualizarRegraPreco: (id: string, patch: Partial<RegraPreco>) => void
  salvarCategoria: (cat: Partial<CategoriaVeiculo> & { nome: string }) => CategoriaVeiculo
  salvarEmpresa: (patch: Partial<Empresa> & { id: string }) => Empresa
  definirPlanoEmpresa: (
    empresaId: string,
    plano: PlanoAcessoEmpresa,
    valorMensalidade?: number,
  ) => Empresa
  marcarMensalidade: (
    empresaId: string,
    competencia: string,
    status: StatusMensalidade,
    valor?: number,
  ) => MensalidadeEmpresa
  aplicarComissaoTodasEmpresas: (percentual: number) => void
  criarEmpresa: (empresa: Empresa, senhaAcesso?: string) => Empresa
  salvarMotorista: (
    dados: Partial<Motorista> & {
      empresa_id: string
      nome: string
      telefone: string
      cnh: string
      email?: string
      senha?: string
    },
  ) => Promise<Motorista>
  salvarVeiculo: (
    dados: Partial<Veiculo> & { empresa_id: string; marca: string; modelo: string; categoria_id: string },
  ) => Promise<Veiculo>
  excluirVeiculo: (id: string) => void
  atualizarAvatarCliente: (usuarioId: string, avatarUrl?: string | null) => void
  obterEmpresaDoUsuario: (usuarioId: string) => Empresa | undefined
  obterMotoristaDoUsuario: (usuarioId: string) => Motorista | undefined
  iniciarTurno: (motoristaId: string) => void
  encerrarTurno: (motoristaId: string) => void
  atualizarPosicaoTurno: (motoristaId: string, latitude: number, longitude: number) => void
  enviarMensagemEmpresa: (dados: {
    empresaId: string
    motoristaId: string
    autor: MensagemEmpresa['autor']
    texto: string
  }) => void
  agendarServicoVeiculo: (dados: {
    veiculoId: string
    empresaId: string
    tipo: TipoServicoVeiculo
    data: string
    horario: string
    observacao?: string
    motoristaId?: string
  }) => void
  removerAgendamentoVeiculo: (id: string) => void
}

function normalizarViagem(v: Viagem): Viagem {
  return {
    ...v,
    modalidade: v.modalidade === 'hourly' ? 'hourly' : 'one_way',
  }
}

function limparDadosPrivados() {
  return { empresaDaSessaoId: undefined, perfis: [], empresas: [], veiculos: [], motoristas: [],
    viagens: [], historicos: [], atribuicoes: [], convitesOferta: [], pagamentos: [], comissoes: [],
    despesasEmpresa: [], mensalidades: [], notificacoes: [], avaliacoes: [], auditLogs: [],
    distribuicoes: [], turnos: [], mensagensEmpresa: [], agendamentosVeiculo: [], extensoesViagem: [],
    avisosHourly: [], vinculosMotoristaVeiculo: [], planosAcessoEmpresas: {}, senhas: {} }
}

function estadoInicial() {
  const dados = criarDadosIniciais()
  return {
    sessaoId: null as string | null,
    veiculosExcluidos: [] as string[],
    fotosCatalogoVeiculo: fundirCatalogoComFrota([]),
    ...dados,
    viagens: (dados.viagens ?? []).map(normalizarViagem),
    convitesOferta: [] as ConviteOferta[],
    extensoesViagem: dados.extensoesViagem ?? [],
    avisosHourly: dados.avisosHourly ?? [],
    mensalidades: (dados as { mensalidades?: MensalidadeEmpresa[] }).mensalidades ?? [],
    planosAcessoEmpresas: {} as Record<
      string,
      { plano_acesso: PlanoAcessoEmpresa; valor_mensalidade?: number; updated_at: string }
    >,
  }
}

function aplicarPlanoLocal(
  empresa: Empresa,
  planos: EstadoDemo['planosAcessoEmpresas'],
): Empresa {
  const local = planos[empresa.id]
  if (!local) {
    return {
      ...empresa,
      plano_acesso: empresa.plano_acesso ?? 'assinatura',
    }
  }
  return {
    ...empresa,
    plano_acesso: local.plano_acesso,
    valor_mensalidade:
      local.valor_mensalidade != null ? local.valor_mensalidade : empresa.valor_mensalidade,
  }
}

function visaoDeRespostaNuvem(resposta: RespostaConsultaConvite): VisaoConvitePublico {
  const situacao = (resposta.situacao ?? 'indisponivel') as SituacaoConvite
  return {
    situacao,
    codigo: resposta.codigo ?? '—',
    origem: resposta.origem ?? '—',
    destino: resposta.destino ?? '—',
    data_viagem: String(resposta.data_viagem ?? '').slice(0, 10),
    horario: String(resposta.horario ?? '').slice(0, 5),
    valor_empresa:
      typeof resposta.valor_empresa === 'number' ? Number(resposta.valor_empresa) : undefined,
    passageiros: resposta.passageiros,
    empresa_nome: resposta.empresa_nome,
    expires_at: resposta.expires_at,
    accepted_at: resposta.accepted_at,
  }
}

function chaveNotificacao(n: Pick<Notificacao, 'usuario_id' | 'tipo' | 'titulo' | 'referencia_id'>) {
  return `${n.usuario_id}|${n.tipo}|${n.titulo}|${n.referencia_id ?? ''}`
}

const LIMITE_ALERTA_MS = 24 * 60 * 60 * 1000

const STATUS_CORRIDA_ATIVA: StatusViagem[] = [
  'empresa_confirmada',
  'motorista_atribuido',
  'motorista_a_caminho',
  'motorista_chegou',
  'passageiro_embarcou',
  'viagem_em_andamento',
]

function usuarioTemCorridaAtiva(get: () => EstadoDemo, usuarioId: string) {
  const state = get()
  const ativa = (status: StatusViagem) => STATUS_CORRIDA_ATIVA.includes(status)
  if (state.viagens.some((v) => v.cliente_id === usuarioId && ativa(v.status))) return true
  const motorista = state.obterMotoristaDoUsuario(usuarioId)
  if (
    motorista &&
    state.viagens.some((v) => v.motorista_id === motorista.id && ativa(v.status))
  ) {
    return true
  }
  const empresa = state.obterEmpresaDoUsuario(usuarioId)
  if (
    empresa &&
    state.viagens.some((v) => v.empresa_id === empresa.id && ativa(v.status))
  ) {
    return true
  }
  return false
}

function notificacaoExpirada(createdAt: string, agora = Date.now()) {
  const marca = new Date(createdAt).getTime()
  if (!Number.isFinite(marca)) return false
  return agora - marca >= LIMITE_ALERTA_MS
}

function chaveHistorico(h: Pick<HistoricoStatus, 'viagem_id' | 'status_anterior' | 'status_novo'>) {
  return `${h.viagem_id}|${h.status_anterior ?? ''}|${h.status_novo}`
}

function prioridadeOferta(status: AtribuicaoViagem['status']) {
  if (status === 'aceita') return 4
  if (status === 'oferecida') return 3
  if (status === 'recusada') return 2
  return 1
}

function deduplicarAtribuicoes(lista: AtribuicaoViagem[]) {
  const mapa = new Map<string, AtribuicaoViagem>()
  for (const oferta of lista) {
    const chave = `${oferta.viagem_id}|${oferta.empresa_id}`
    const atual = mapa.get(chave)
    if (!atual) {
      mapa.set(chave, oferta)
      continue
    }
    const pNova = prioridadeOferta(oferta.status)
    const pAtual = prioridadeOferta(atual.status)
    if (pNova > pAtual || (pNova === pAtual && oferta.created_at >= atual.created_at)) {
      mapa.set(chave, oferta)
    }
  }
  return [...mapa.values()].sort((a, b) => b.created_at.localeCompare(a.created_at))
}

function deduplicarHistoricos(lista: HistoricoStatus[]) {
  const mapa = new Map<string, HistoricoStatus>()
  for (const item of lista) {
    const chave = chaveHistorico(item)
    const atual = mapa.get(chave)
    if (!atual || item.created_at < atual.created_at) mapa.set(chave, item)
  }
  return [...mapa.values()].sort((a, b) => b.created_at.localeCompare(a.created_at))
}

function deduplicarNotificacoes(lista: Notificacao[]) {
  const mapa = new Map<string, Notificacao>()
  for (const item of lista) {
    const chave = chaveNotificacao(item)
    const atual = mapa.get(chave)
    if (!atual || item.created_at > atual.created_at) mapa.set(chave, item)
  }
  return [...mapa.values()].sort((a, b) => b.created_at.localeCompare(a.created_at))
}

function notificar(
  set: (fn: (s: EstadoDemo) => Partial<EstadoDemo>) => void,
  get: () => EstadoDemo,
  usuarioId: string,
  titulo: string,
  mensagem: string,
  tipo: string,
  referenciaId?: string,
  silencioso = false,
) {
  const chave = chaveNotificacao({
    usuario_id: usuarioId,
    tipo,
    titulo,
    referencia_id: referenciaId,
  })
  if (get().notificacoes.some((n) => chaveNotificacao(n) === chave)) return
  const n: Notificacao = {
    id: gerarId(),
    usuario_id: usuarioId,
    titulo,
    mensagem,
    tipo,
    lida: false,
    referencia_id: referenciaId,
    created_at: agoraIso(),
  }
  set(() => ({ notificacoes: [n, ...get().notificacoes] }))
  if (get().sessaoId === usuarioId && !silencioso) {
    dispararFeedbackAlerta(get().configuracoes, tipo)
    emitirAvisoSistema(titulo, mensagem)
  }
  // Sempre sobe para o Supabase (próprio usuário ou RPC cross-user).
  void gravarNotificacaoNuvem(n)
}

/** Alerta do cliente após pagamento (simulado ou Stripe). Idempotente por título+viagem. */
function avisarClientePagamentoConfirmado(
  set: (fn: (s: EstadoDemo) => Partial<EstadoDemo>) => void,
  get: () => EstadoDemo,
  viagem: Pick<Viagem, 'id' | 'codigo' | 'cliente_id' | 'canal_reserva'>,
) {
  if (!viagem.cliente_id || viagem.canal_reserva === 'direta') return
  notificar(
    set,
    get,
    viagem.cliente_id,
    'Pagamento confirmado',
    `Sua viagem ${viagem.codigo} foi paga e enviada às empresas parceiras.`,
    'status',
    viagem.id,
  )
}

function registrarHistorico(
  set: (fn: (s: EstadoDemo) => Partial<EstadoDemo>) => void,
  get: () => EstadoDemo,
  viagemId: string,
  anterior: StatusViagem | undefined,
  novo: StatusViagem,
  usuarioId?: string,
  observacao?: string,
  enviarParaNuvem = true,
) {
  const chave = chaveHistorico({
    viagem_id: viagemId,
    status_anterior: anterior,
    status_novo: novo,
  })
  const existente = get().historicos.find((h) => chaveHistorico(h) === chave)
  if (existente) return existente
  const h: HistoricoStatus = {
    id: gerarId(),
    viagem_id: viagemId,
    status_anterior: anterior,
    status_novo: novo,
    usuario_id: usuarioId,
    observacao,
    created_at: agoraIso(),
  }
  set(() => ({ historicos: [h, ...get().historicos] }))
  if (enviarParaNuvem) void gravarHistoricoNuvem(h)
  return h
}

export const useDemoStore = create<EstadoDemo>()(
  persist(
    (set, get) => ({
      ...estadoInicial(),

      resetarDemo: () => set({ ...estadoInicial() }),

      obterUsuario: () => {
        const { sessaoId, perfis } = get()
        return perfis.find((p) => p.id === sessaoId) ?? null
      },

      aplicarContaNuvem: (conta) => {
        const trocar = usarNuvemComoFonte() && get().sessaoId !== conta.perfil.id
        if (trocar) set(limparDadosPrivados())
        const state = get()
        const emailLimpo = conta.perfil.email.toLowerCase()
        const perfis = [
          ...state.perfis.filter(
            (p) => p.id !== conta.perfil.id && p.email.toLowerCase() !== emailLimpo,
          ),
          conta.perfil,
        ]
        let empresas = state.empresas
        let veiculos = state.veiculos
        let motoristas = state.motoristas
        if (conta.empresa) {
          const jaTem = empresas.some((e) => e.id === conta.empresa!.id)
          empresas = jaTem
            ? empresas.map((e) => (e.id === conta.empresa!.id ? { ...e, ...conta.empresa } : e))
            : [conta.empresa, ...empresas]
          const catalogo = completarCatalogo({
            categorias: state.categorias,
            empresas,
            veiculos,
            motoristas,
            veiculosExcluidos: state.veiculosExcluidos,
          })
          empresas = catalogo.empresas
          veiculos = catalogo.veiculos
          motoristas = catalogo.motoristas
        }
        if (conta.motorista) {
          const jaTem = motoristas.some((m) => m.id === conta.motorista!.id)
          motoristas = jaTem
            ? motoristas.map((m) =>
                m.id === conta.motorista!.id ? { ...m, ...conta.motorista } : m,
              )
            : [conta.motorista, ...motoristas]
        }
        set({
          perfis,
          empresas,
          veiculos,
          motoristas,
          sessaoId: conta.perfil.id,
          empresaDaSessaoId: conta.empresa?.id,
        })
      },

      entrar: async (email, senha) => {
        const emailLimpo = email.trim().toLowerCase()
        const state = get()
        const local = state.perfis.find((p) => p.email.toLowerCase() === emailLimpo)
        const senhaLocalOk = Boolean(local && state.senhas[local.email] === senha)

        if (usarNuvemComoFonte()) {
          const conta = await entrarContaNuvem(emailLimpo, senha)
          if (!conta) throw new Error('E-mail ou senha inválidos')
          if (!conta.perfil.ativo) {
            await sairNuvem()
            throw new Error('Usuário inativo')
          }
          get().aplicarContaNuvem(conta)
          set({ senhas: { ...get().senhas, [conta.perfil.email]: senha } })
          return conta.perfil
        }

        const conta = await entrarContaNuvem(emailLimpo, senha)
        if (!conta && !senhaLocalOk) throw new Error('E-mail ou senha inválidos')
        if (!conta && local) {
          if (!local.ativo) throw new Error('Usuário inativo')
          set({
            sessaoId: local.id,
            senhas: { ...state.senhas, [local.email]: senha },
          })
          return local
        }
        if (!conta) throw new Error('E-mail ou senha inválidos')
        if (!conta.perfil.ativo) {
          await sairNuvem()
          throw new Error('Usuário inativo')
        }
        get().aplicarContaNuvem(conta)
        set({ senhas: { ...get().senhas, [conta.perfil.email]: senha } })
        return conta.perfil
      },

      cadastrar: async ({ nome, email, senha, telefone }) => {
        const state = get()
        const emailLimpo = email.trim().toLowerCase()
        if (state.perfis.some((p) => p.email.toLowerCase() === emailLimpo)) {
          throw new Error('E-mail já cadastrado')
        }
        if (usarNuvemComoFonte()) {
          const id = await cadastrarClienteNuvem({
            nome,
            email: emailLimpo,
            senha,
            telefone,
          })
          const agora = agoraIso()
          const perfil: Perfil = {
            id,
            email: emailLimpo,
            nome,
            telefone,
            tipo: 'cliente',
            ativo: true,
            created_at: agora,
            updated_at: agora,
          }
          set({
            perfis: [...state.perfis, perfil],
            senhas: { ...state.senhas, [perfil.email]: senha },
            sessaoId: perfil.id,
          })
          return perfil
        }
        const id = supabase
          ? await cadastrarClienteNuvem({ nome, email: emailLimpo, senha, telefone })
          : gerarId()
        const agora = agoraIso()
        const perfil: Perfil = {
          id,
          email: emailLimpo,
          nome,
          telefone,
          tipo: 'cliente',
          ativo: true,
          created_at: agora,
          updated_at: agora,
        }
        set({
          perfis: [...state.perfis, perfil],
          senhas: { ...state.senhas, [perfil.email]: senha },
          sessaoId: perfil.id,
        })
        return perfil
      },

      sair: () => set({ ...(usarNuvemComoFonte() ? limparDadosPrivados() : {}), sessaoId: null }),

      calcularPreco: (categoriaId, horario, distanciaKm) => {
        const state = get()
        const categoria = state.categorias.find((c) => c.id === categoriaId)
        const regra = state.regrasPreco.find((r) => r.ativo)
        if (!categoria || !regra) throw new Error('Configuração de preço indisponível')
        return calcularPrecoViagem({
          categoria,
          horario,
          regra,
          configuracoes: state.configuracoes,
          distanciaKm,
        })
      },

      calcularPrecoHourlyReserva: (categoriaId, horario, duracaoMinutos) => {
        const state = get()
        const categoria = state.categorias.find((c) => c.id === categoriaId)
        const regra = state.regrasPreco.find((r) => r.ativo)
        if (!categoria || !regra) throw new Error('Configuração de preço indisponível')
        return calcularPrecoHourly({
          categoria,
          horario,
          regra,
          configuracoes: state.configuracoes,
          duracaoMinutos,
        })
      },

      criarViagem: async (clienteId, dados) => {
        const modalidade: ModalidadeViagem = dados.modalidade === 'hourly' ? 'hourly' : 'one_way'
        const checkOrigem = enderecoProntoParaReserva(dados.origemEndereco)
        if (!checkOrigem.ok) {
          throw new Error(`Embarque: ${checkOrigem.mensagem}`)
        }
        if (!enderecoTemCoordenadas(dados.origemEndereco)) {
          throw new Error('Selecione um endereço de origem válido com coordenadas.')
        }

        if (!dados.destinoEndereco) {
          throw new Error(
            modalidade === 'hourly'
              ? 'Informe onde o passageiro será deixado.'
              : 'Informe o destino.',
          )
        }
        const checkDestino = enderecoProntoParaReserva(dados.destinoEndereco)
        if (!checkDestino.ok) {
          throw new Error(
            modalidade === 'hourly'
              ? `Desembarque: ${checkDestino.mensagem}`
              : `Destino: ${checkDestino.mensagem}`,
          )
        }
        if (!enderecoTemCoordenadas(dados.destinoEndereco)) {
          throw new Error(
            modalidade === 'hourly'
              ? 'Selecione um endereço de desembarque válido com coordenadas.'
              : 'Selecione um endereço de destino válido com coordenadas.',
          )
        }
        if (
          dados.origemEndereco.latitude === dados.destinoEndereco.latitude &&
          dados.origemEndereco.longitude === dados.destinoEndereco.longitude
        ) {
          throw new Error(
            modalidade === 'hourly'
              ? 'Embarque e desembarque precisam ser diferentes.'
              : 'Origem e destino precisam ser diferentes.',
          )
        }

        const validacao = validarAntecedenciaMinima(dados.data_viagem, dados.horario)
        if (!validacao.valido) {
          throw new Error(validacao.mensagem ?? 'Horário inválido')
        }

        const state = get()
        const agora = agoraIso()
        const destino = dados.destinoEndereco!
        let duracaoMinutos: number | undefined

        if (modalidade === 'hourly') {
          duracaoMinutos = dados.duracao_minutos
          if (!duracaoMinutos) throw new Error('Selecione a duração contratada.')
        }

        if (dados.codigoCupom && !usarNuvemComoFonte()) {
          throw new Error('Cupons de desconto exigem conexão com o Jemani.')
        }

        if (usarNuvemComoFonte()) {
          const { assegurarSessaoParaEmail, obterSessaoAuthValida } = await import(
            '@/services/sessaoAuth'
          )
          const { criarViagemNuvem } = await import('@/services/nuvemCorrida')
          const perfil = get().perfis.find((p) => p.id === clienteId)
          const email = perfil?.email
          const senha = email ? get().senhas[email] : undefined
          if (email) await assegurarSessaoParaEmail(email, senha)
          const sessaoAuth = await obterSessaoAuthValida()
          const uid = sessaoAuth?.user.id
          if (!uid) throw new Error('Sessão expirada. Saia e entre de novo.')

          const criada = await criarViagemNuvem({
            id: dados.idReservaCupom,
            codigoCupom: dados.codigoCupom,
            slugReservaDireta: dados.slugReservaDireta,
            categoria_id: dados.categoria_id,
            modalidade,
            origem: dados.origemEndereco.formatted,
            destino: destino.formatted,
            data_viagem: dados.data_viagem,
            horario: dados.horario,
            passageiros: dados.passageiros,
            origem_lat: dados.origemEndereco.latitude,
            origem_lng: dados.origemEndereco.longitude,
            destino_lat: destino.latitude,
            destino_lng: destino.longitude,
            origem_place_id: dados.origemEndereco.place_id,
            destino_place_id: destino.place_id,
            duracao_minutos: duracaoMinutos,
            malas: dados.malas,
            numero_voo: dados.numero_voo,
            nome_passageiro: dados.nome_passageiro,
            observacoes: dados.observacoes,
          })
          if (!criada.ok) {
            if (dados.codigoCupom) throw new Error(criada.erro)
            throw new Error(
              criada.erro
                ? `Não foi possível salvar a corrida no Supabase: ${criada.erro}`
                : 'Não foi possível salvar a corrida no Supabase. Verifique a conexão e tente de novo.',
            )
          }

          const viagem: Viagem = {
            ...criada.viagem,
            origem_endereco: dados.origemEndereco,
            destino_endereco: destino,
          }

          if (uid !== clienteId) {
            set((s) => ({
              sessaoId: uid,
              perfis: s.perfis.map((p) => (p.id === clienteId ? { ...p, id: uid } : p)),
            }))
          }

          const pagamento: Pagamento = {
            id: gerarId(),
            booking_id: viagem.id,
            payment_id: `pending_${viagem.id.slice(0, 8)}`,
            amount: viagem.preco_total,
            platform_fee: viagem.valor_plataforma,
            company_amount: viagem.valor_empresa,
            status: 'pending_payment',
            payment_method: 'pendente',
            provider: 'teste',
            created_at: agora,
            updated_at: agora,
          }

          set((s) => ({
            viagens: [viagem, ...s.viagens.filter((v) => v.id !== viagem.id)],
            pagamentos: [pagamento, ...s.pagamentos],
          }))

          const historicoInicial = registrarHistorico(
            set,
            get,
            viagem.id,
            undefined,
            'pending_payment',
            uid,
            undefined,
            false,
          )
          void gravarHistoricoNuvem(historicoInicial)

          notificar(
            set,
            get,
            uid,
            'Reserva criada — aguardando pagamento',
            `Viagem ${viagem.codigo} criada. A confirmação definitiva ocorre após o pagamento.`,
            'pagamento',
            viagem.id,
          )


          return viagem
        }

        const direta = dados.slugReservaDireta === undefined ? undefined
          : state.empresas.find((empresa) => empresa.slug_reservas === dados.slugReservaDireta)
        if (dados.slugReservaDireta !== undefined && !direta) throw new Error('Empresa indisponível')
        let precoTotal: ReturnType<typeof calcularPrecoViagem> & {
          franquia_milhas?: number
        }
        let janela: { inicioIso: string; fimIso: string } | undefined
        let franquiaMilhas: number | undefined

        if (modalidade === 'hourly') {
          const calc = get().calcularPrecoHourlyReserva(
            dados.categoria_id,
            dados.horario,
            duracaoMinutos!,
          )
          precoTotal = calc
          franquiaMilhas = calc.franquia_milhas
          janela = montarJanelaHourly(dados.data_viagem, dados.horario, duracaoMinutos!)
        } else {
          const distancia =
            dados.distancia_km ??
            calcularDistanciaKm(
              dados.origemEndereco.latitude,
              dados.origemEndereco.longitude,
              destino.latitude,
              destino.longitude,
            )
          precoTotal = get().calcularPreco(dados.categoria_id, dados.horario, distancia)
        }

        const viagem: Viagem = {
          id: gerarId(),
          canal_reserva: direta ? 'direta' : 'marketplace',
          empresa_destino_id: direta?.id,
          empresa_destino_nome: direta?.nome_comercial,
          codigo: gerarCodigoViagem(),
          cliente_id: clienteId,
          categoria_id: dados.categoria_id,
          modalidade,
          origem: dados.origemEndereco.formatted,
          destino: destino.formatted,
          origem_endereco: dados.origemEndereco,
          destino_endereco: destino,
          origem_lat: dados.origemEndereco.latitude,
          origem_lng: dados.origemEndereco.longitude,
          destino_lat: destino.latitude,
          destino_lng: destino.longitude,
          origem_place_id: dados.origemEndereco.place_id,
          destino_place_id: destino.place_id,
          data_viagem: dados.data_viagem,
          horario: dados.horario,
          duracao_contratada_minutos: duracaoMinutos,
          inicio_agendado: janela?.inicioIso,
          fim_agendado: janela?.fimIso,
          franquia_milhas: franquiaMilhas,
          paradas_liberadas:
            modalidade === 'hourly' ? lerParadasPorBloco(state.configuracoes) : 0,
          paradas: modalidade === 'hourly' ? [] : undefined,
          passageiros: dados.passageiros,
          malas: dados.malas,
          numero_voo: dados.numero_voo,
          nome_passageiro: dados.nome_passageiro,
          observacoes: dados.observacoes,
          distancia_km: precoTotal.distancia_km,
          preco_base: precoTotal.preco_base,
          taxas: precoTotal.taxas,
          preco_total: precoTotal.total,
          comissao_percentual: precoTotal.comissao_percentual,
          valor_plataforma: precoTotal.valor_plataforma,
          valor_empresa: precoTotal.valor_empresa,
          status: 'pending_payment',
          payment_status: 'pending_payment',
          version: 1,
          created_at: agora,
          updated_at: agora,
        }

        if (direta && !empresaPodeAtenderCorrida({ empresa: direta, viagem, veiculos: state.veiculos,
          viagens: state.viagens, agendamentos: state.agendamentosVeiculo }).ok) {
          throw new Error('Empresa indisponível para este embarque, categoria ou horário')
        }

        const pagamento: Pagamento = {
          id: gerarId(),
          booking_id: viagem.id,
          payment_id: `pending_${viagem.id.slice(0, 8)}`,
          amount: viagem.preco_total,
          platform_fee: viagem.valor_plataforma,
          company_amount: viagem.valor_empresa,
          status: 'pending_payment',
          payment_method: 'pendente',
          provider: 'teste',
          created_at: agora,
          updated_at: agora,
        }

        set({
          viagens: [viagem, ...state.viagens],
          pagamentos: [pagamento, ...state.pagamentos],
        })

        const historicoInicial = registrarHistorico(
          set,
          get,
          viagem.id,
          undefined,
          'pending_payment',
          clienteId,
          undefined,
          false,
        )

        void gravarViagemNuvem(viagem).then((gravou) => {
          if (gravou) void gravarHistoricoNuvem(historicoInicial)
        })

        notificar(
          set,
          get,
          clienteId,
          'Reserva criada — aguardando pagamento',
          `Viagem ${viagem.codigo} criada. A confirmação definitiva ocorre após o pagamento.`,
          'pagamento',
          viagem.id,
        )


        return viagem
      },

      solicitarExtensaoHourly: async (viagemId, minutos, clienteId, idempotencyKey) => {
        const state = get()
        const viagem = state.viagens.find((v) => v.id === viagemId)
        if (!viagem || !ehHourly(viagem)) throw new Error('Reserva hourly não encontrada.')
        if (viagem.cliente_id !== clienteId) throw new Error('Sem permissão para esta reserva.')
        if (!['viagem_em_andamento', 'passageiro_embarcou', 'motorista_chegou', 'motorista_a_caminho', 'motorista_atribuido', 'empresa_confirmada'].includes(viagem.status)) {
          throw new Error('Extensão disponível apenas com a reserva em operação.')
        }
        if (!(OPCOES_EXTENSAO_MINUTOS as readonly number[]).includes(minutos)) {
          throw new Error('Opção de extensão inválida.')
        }
        const chave = idempotencyKey?.trim() || `ext-${viagemId}-${minutos}-${Date.now()}`
        const existente = state.extensoesViagem.find(
          (e) => e.viagem_id === viagemId && e.idempotency_key === chave,
        )
        if (existente) return existente
        if (state.extensoesViagem.some((e) => e.viagem_id === viagemId && e.status === 'pendente')) {
          throw new Error('Já existe uma extensão aguardando pagamento.')
        }

        const categoria = state.categorias.find((c) => c.id === viagem.categoria_id)
        const regra = state.regrasPreco.find((r) => r.ativo)
        if (!categoria || !regra || !hourlyConfigurado(regra)) {
          throw new Error('Preço por hora não configurado.')
        }
        const preco = calcularPrecoExtensao({
          categoria,
          regra,
          configuracoes: state.configuracoes,
          minutos,
        })
        const fimBase = viagem.fim_agendado ?? agoraIso()
        const fimNovo = new Date(new Date(fimBase).getTime() + minutos * 60_000).toISOString()
        if (
          viagem.motorista_id &&
          motoristaTemConflito({
            viagens: state.viagens,
            motoristaId: viagem.motorista_id,
            viagemId: viagem.id,
            fimAtual: fimBase,
            novoFimIso: fimNovo,
          })
        ) {
          throw new Error('Motorista indisponível para esta extensão (conflito de agenda).')
        }

        const ext: ExtensaoViagem = {
          id: gerarId(),
          viagem_id: viagemId,
          minutos,
          preco_adicional: preco.total,
          valor_plataforma: preco.valor_plataforma,
          valor_empresa: preco.valor_empresa,
          status: 'pendente',
          idempotency_key: chave,
          fim_anterior: fimBase,
          fim_novo: fimNovo,
          solicitado_por: clienteId,
          created_at: agoraIso(),
        }
        set({ extensoesViagem: [ext, ...state.extensoesViagem] })
        if (usarNuvemComoFonte()) {
          try {
            const remota = await gravarExtensaoNuvem(ext)
            set({
              extensoesViagem: get().extensoesViagem.map((e) =>
                e.id === ext.id ? remota : e,
              ),
            })
            return remota
          } catch (err) {
            set({
              extensoesViagem: get().extensoesViagem.filter((e) => e.id !== ext.id),
            })
            throw err instanceof Error
              ? err
              : new Error('Não foi possível salvar a extensão no Supabase.')
          }
        }
        void gravarExtensaoNuvem(ext).catch(() => undefined)
        return ext
      },

      confirmarExtensaoHourlyPaga: async (extensaoId, usuarioId, opcoes) => {
        const state = get()
        const ext = state.extensoesViagem.find((e) => e.id === extensaoId)
        if (!ext) throw new Error('Extensão não encontrada.')
        if (ext.status === 'pago') return ext
        if (ext.status !== 'pendente') throw new Error('Extensão não está pendente.')
        const viagem = state.viagens.find((v) => v.id === ext.viagem_id)
        if (!viagem || viagem.cliente_id !== usuarioId) throw new Error('Sem permissão.')
        const simulando =
          opcoes?.provider === 'dev_simulado' && permitirSimulacaoPagamentoDev()
        if (!simulando && (opcoes?.provider !== 'stripe' || !opcoes.sessionId)) {
          throw new Error('Extensão só confirma após pagamento.')
        }

        if (usarNuvemComoFonte()) {
          if (!simulando) {
            const sessao = await confirmarSessaoCheckoutStripe(opcoes!.sessionId!, viagem.id)
            if (sessao.status !== 'pago') {
              throw new Error('Pagamento Stripe da extensão não confirmado.')
            }
          }
          const resultado = await confirmarExtensaoNaNuvem({
            extensaoId,
            provider: simulando ? 'dev_simulado' : 'stripe',
            sessionId: opcoes?.sessionId,
          })
          const confirmada = resultado.extensao
          get().aplicarExtensaoNuvem(confirmada)
          const remota = await buscarViagemNuvem(viagem.id)
          if (remota) get().aplicarViagemNuvem(remota, false)
          const texto = formatarExtensaoConfirmada(confirmada)
          notificar(set, get, viagem.cliente_id, 'RESERVATION EXTENDED', texto, 'status', confirmada.id)
          if (viagem.motorista_id) {
            const motorista = get().motoristas.find((m) => m.id === viagem.motorista_id)
            if (motorista?.usuario_id) {
              notificar(
                set,
                get,
                motorista.usuario_id,
                'RESERVATION EXTENDED',
                texto,
                'status',
                confirmada.id,
              )
            }
          }
          const empresa = get().empresas.find((e) => e.id === viagem.empresa_id)
          if (empresa?.usuario_id) {
            notificar(set, get, empresa.usuario_id, 'RESERVATION EXTENDED', texto, 'status', confirmada.id)
          }
          for (const admin of get().perfis.filter((p) => p.tipo === 'admin' && p.ativo)) {
            notificar(set, get, admin.id, 'Extensão hourly confirmada', texto, 'sistema', confirmada.id)
          }
          return confirmada
        }

        let paymentId = `dev_ext_${extensaoId.slice(0, 8)}_${Date.now()}`
        let sessionIdStripe: string | undefined
        if (!simulando) {
          const sessao = await confirmarSessaoCheckoutStripe(opcoes!.sessionId!, viagem.id)
          if (sessao.status !== 'pago') {
            throw new Error('Pagamento Stripe da extensão não confirmado.')
          }
          paymentId = sessao.paymentId
          sessionIdStripe = opcoes!.sessionId
        }
        if (
          viagem.motorista_id &&
          motoristaTemConflito({
            viagens: state.viagens,
            motoristaId: viagem.motorista_id,
            viagemId: viagem.id,
            fimAtual: ext.fim_anterior ?? viagem.fim_agendado,
            novoFimIso: ext.fim_novo ?? agoraIso(),
          })
        ) {
          set({
            extensoesViagem: state.extensoesViagem.map((e) =>
              e.id === extensaoId
                ? { ...e, status: 'cancelado', motivo_recusa: 'conflito_agenda_motorista' }
                : e,
            ),
          })
          throw new Error('Motorista indisponível para a extensão.')
        }

        const agora = agoraIso()
        const pagamento: Pagamento = {
          id: gerarId(),
          booking_id: viagem.id,
          payment_id: paymentId,
          amount: ext.preco_adicional,
          platform_fee: ext.valor_plataforma,
          company_amount: ext.valor_empresa,
          status: 'pago',
          payment_method: simulando ? 'dev_simulado' : 'stripe_checkout',
          provider: simulando ? 'dev_simulado' : 'stripe',
          stripe_checkout_session_id: sessionIdStripe,
          created_at: agora,
          updated_at: agora,
        }

        const confirmada: ExtensaoViagem = {
          ...ext,
          status: 'pago',
          payment_id: pagamento.id,
          confirmed_at: agora,
        }
        const blocoParadas = lerParadasPorBloco(state.configuracoes)
        const atualizada: Viagem = {
          ...viagem,
          duracao_contratada_minutos:
            (viagem.duracao_contratada_minutos ?? 0) + ext.minutos,
          fim_agendado: ext.fim_novo,
          preco_total: viagem.preco_total + ext.preco_adicional,
          valor_plataforma: viagem.valor_plataforma + ext.valor_plataforma,
          valor_empresa: viagem.valor_empresa + ext.valor_empresa,
          franquia_milhas:
            (viagem.franquia_milhas ?? 0) +
            (ext.minutos / 60) *
              Number(state.regrasPreco.find((r) => r.ativo)?.franquia_milhas_por_hora ?? 0),
          paradas_liberadas: liberadasDaViagem(viagem, state.configuracoes) + blocoParadas,
          updated_at: agora,
          version: viagem.version + 1,
        }

        set({
          pagamentos: [pagamento, ...state.pagamentos],
          extensoesViagem: state.extensoesViagem.map((e) =>
            e.id === extensaoId ? confirmada : e,
          ),
          viagens: state.viagens.map((v) => (v.id === viagem.id ? atualizada : v)),
        })
        void gravarViagemNuvem(atualizada)

        const texto = formatarExtensaoConfirmada(confirmada)
        notificar(set, get, viagem.cliente_id, 'RESERVATION EXTENDED', texto, 'status', confirmada.id)
        if (viagem.motorista_id) {
          const motorista = get().motoristas.find((m) => m.id === viagem.motorista_id)
          if (motorista?.usuario_id) {
            notificar(
              set,
              get,
              motorista.usuario_id,
              'RESERVATION EXTENDED',
              texto,
              'status',
              confirmada.id,
            )
          }
        }
        const empresa = get().empresas.find((e) => e.id === viagem.empresa_id)
        if (empresa?.usuario_id) {
          notificar(set, get, empresa.usuario_id, 'RESERVATION EXTENDED', texto, 'status', confirmada.id)
        }
        for (const admin of get().perfis.filter((p) => p.tipo === 'admin' && p.ativo)) {
          notificar(set, get, admin.id, 'Extensão hourly confirmada', texto, 'sistema', confirmada.id)
        }
        return confirmada
      },

      aplicarExtensaoNuvem: (ext) => {
        const lista = get().extensoesViagem
        if (lista.some((e) => e.id === ext.id)) {
          set({
            extensoesViagem: lista.map((e) => (e.id === ext.id ? { ...e, ...ext } : e)),
          })
          return
        }
        set({ extensoesViagem: [ext, ...lista] })
        if (ext.status === 'pago' && get().sessaoId) {
          const sessao = get().sessaoId!
          const viagem = get().viagens.find((v) => v.id === ext.viagem_id)
          const motorista = viagem?.motorista_id
            ? get().motoristas.find((m) => m.id === viagem.motorista_id)
            : undefined
          if (
            viagem &&
            (viagem.cliente_id === sessao ||
              motorista?.usuario_id === sessao ||
              get().empresas.find((e) => e.id === viagem.empresa_id)?.usuario_id === sessao)
          ) {
            notificar(
              set,
              get,
              sessao,
              'RESERVATION EXTENDED',
              formatarExtensaoConfirmada(ext),
              'status',
              ext.id,
            )
          }
        }
      },

      aplicarAvaliacaoNuvem: (item) => {
        const lista = get().avaliacoes
        if (lista.some((a) => a.id === item.id || a.viagem_id === item.viagem_id)) {
          set({
            avaliacoes: lista.map((a) =>
              a.id === item.id || a.viagem_id === item.viagem_id ? { ...a, ...item } : a,
            ),
          })
          return
        }
        set({ avaliacoes: [item, ...lista] })
      },

      verificarAvisosHourly: (agora = new Date()) => {
        const state = get()
        for (const viagem of state.viagens) {
          if (!ehHourly(viagem) || !viagem.fim_agendado) continue
          const marca = avisoPendente(viagem, state.avisosHourly, agora)
          if (!marca) {
            const restam = Math.ceil(
              (new Date(viagem.fim_agendado).getTime() - agora.getTime()) / 60_000,
            )
            if (
              restam <= 0 &&
              !viagem.horario_vencido_em &&
              !['viagem_finalizada', 'cancelada', 'expired'].includes(viagem.status)
            ) {
              const atualizada = {
                ...viagem,
                horario_vencido_em: agora.toISOString(),
                updated_at: agoraIso(),
                version: viagem.version + 1,
              }
              set({
                viagens: get().viagens.map((v) => (v.id === viagem.id ? atualizada : v)),
              })
              notificar(
                set,
                get,
                viagem.cliente_id,
                'Período contratado encerrado',
                `A reserva ${viagem.codigo} atingiu o horário oficial de término. Oriente a conclusão segura do atendimento.`,
                'status',
                `${viagem.id}|vencido|${viagem.fim_agendado}`,
              )
              if (viagem.motorista_id) {
                const m = get().motoristas.find((x) => x.id === viagem.motorista_id)
                if (m?.usuario_id) {
                  notificar(
                    set,
                    get,
                    m.usuario_id,
                    'Período contratado encerrado',
                    `Reserva ${viagem.codigo}: horário oficial vencido. Conclua com segurança — não abandone o passageiro.`,
                    'status',
                    `${viagem.id}|vencido-mot|${viagem.fim_agendado}`,
                  )
                }
              }
            }
            continue
          }
          const aviso: AvisoHourly = {
            id: gerarId(),
            viagem_id: viagem.id,
            minutos_restantes: marca,
            fim_agendado_ref: viagem.fim_agendado,
            created_at: agoraIso(),
          }
          set({ avisosHourly: [aviso, ...get().avisosHourly] })
          const titulo = `${marca} minutos restantes`
          const msg = `Sua reserva hourly ${viagem.codigo} termina em cerca de ${marca} minutos (${rotuloDuracao(viagem.duracao_contratada_minutos ?? 0)} contratados).`
          notificar(
            set,
            get,
            viagem.cliente_id,
            titulo,
            msg,
            'status',
            `${viagem.id}|aviso|${marca}|${viagem.fim_agendado}`,
          )
          if (viagem.motorista_id) {
            const m = get().motoristas.find((x) => x.id === viagem.motorista_id)
            if (m?.usuario_id) {
              notificar(
                set,
                get,
                m.usuario_id,
                titulo,
                `Hourly ${viagem.codigo}: ${marca} min restantes.`,
                'status',
                `${viagem.id}|aviso-mot|${marca}|${viagem.fim_agendado}`,
              )
            }
          }
        }
      },

      adicionarParadaHourly: (viagemId, endereco) => {
        const state = get()
        const viagem = state.viagens.find((v) => v.id === viagemId)
        if (!viagem || !ehHourly(viagem)) throw new Error('Reserva hourly não encontrada.')
        if (viagem.payment_status !== 'paid') throw new Error('Pagamento pendente.')
        if (
          ![
            'empresa_confirmada',
            'motorista_atribuido',
            'motorista_a_caminho',
            'motorista_chegou',
            'passageiro_embarcou',
            'viagem_em_andamento',
          ].includes(viagem.status)
        ) {
          throw new Error('Roteiro disponível após a empresa aceitar a corrida.')
        }
        if (slotsParadaRestantes(viagem, state.configuracoes) <= 0) {
          throw new Error(
            'Limite de endereços deste bloco. Estenda a reserva hourly para liberar mais.',
          )
        }
        const empresa = state.empresas.find((e) => e.id === viagem.empresa_id)
        const noRaio = validarParadaNoRaio({
          viagem,
          empresa,
          endereco,
          raioKm: lerRaioParadasKm(state.configuracoes),
        })
        if (!noRaio.ok) throw new Error(noRaio.mensagem)

        const agora = agoraIso()
        const parada: ParadaHourly = {
          id: gerarId(),
          ordem: (viagem.paradas?.length ?? 0) + 1,
          endereco: endereco.formatted,
          latitude: endereco.latitude,
          longitude: endereco.longitude,
          place_id: endereco.place_id,
          status: 'pendente',
          created_at: agora,
        }
        const atualizada: Viagem = {
          ...viagem,
          paradas: [...(viagem.paradas ?? []), parada],
          updated_at: agora,
          version: viagem.version + 1,
        }
        set({
          viagens: state.viagens.map((v) => (v.id === viagemId ? atualizada : v)),
        })
        void gravarViagemNuvem(atualizada)
        if (viagem.motorista_id) {
          const m = get().motoristas.find((x) => x.id === viagem.motorista_id)
          if (m?.usuario_id) {
            notificar(
              set,
              get,
              m.usuario_id,
              'Novo endereço no roteiro',
              `${viagem.codigo}: ${parada.endereco}`,
              'status',
              parada.id,
            )
          }
        }
        return parada
      },

      marcarParadaHourlyChegou: (viagemId, paradaId) => {
        const state = get()
        const viagem = state.viagens.find((v) => v.id === viagemId)
        if (!viagem || !ehHourly(viagem)) throw new Error('Reserva hourly não encontrada.')
        const lista = viagem.paradas ?? []
        const alvo = lista.find((p) => p.id === paradaId)
        if (!alvo) throw new Error('Parada não encontrada.')
        if (alvo.status === 'chegou') return
        const pendenteAnterior = lista
          .filter((p) => p.status === 'pendente')
          .sort((a, b) => a.ordem - b.ordem)[0]
        if (pendenteAnterior && pendenteAnterior.id !== paradaId) {
          throw new Error('Conclua o endereço atual antes do próximo.')
        }
        const agora = agoraIso()
        const atualizada: Viagem = {
          ...viagem,
          paradas: lista.map((p) =>
            p.id === paradaId ? { ...p, status: 'chegou', chegou_em: agora } : p,
          ),
          updated_at: agora,
          version: viagem.version + 1,
        }
        set({
          viagens: state.viagens.map((v) => (v.id === viagemId ? atualizada : v)),
        })
        void gravarViagemNuvem(atualizada)
        notificar(
          set,
          get,
          viagem.cliente_id,
          'Motorista chegou ao endereço',
          `${viagem.codigo}: ${alvo.endereco}`,
          'status',
          paradaId,
        )
      },

      simularPagamentoEDistribuir: async (viagemId, usuarioId) => {
        if (!permitirSimulacaoPagamentoDev()) {
          throw new Error('Simulação de pagamento permitida apenas em desenvolvimento.')
        }
        const state = get()
        const viagem = state.viagens.find((v) => v.id === viagemId)
        if (!viagem) throw new Error('Viagem não encontrada')
        if (viagem.payment_status === 'paid') {
          avisarClientePagamentoConfirmado(set, get, viagem)
          try {
            get().iniciarDistribuicaoAposPagamento(viagemId)
          } catch {
            /* já paga */
          }
          await get().completarOfertasComNuvem(viagemId)
          return get().viagens.find((v) => v.id === viagemId) ?? viagem
        }
        if (
          viagem.status !== 'pending_payment' &&
          viagem.payment_status !== 'pending_payment'
        ) {
          throw new Error('Viagem não está aguardando pagamento')
        }

        const resultado = await simularPagamentoDev({
          bookingId: viagem.id,
          amount: viagem.preco_total,
          platformFee: viagem.valor_plataforma,
          companyAmount: viagem.valor_empresa,
        })

        // Servidor (service role): só ele pode marcar payment_status=paid (trigger RLS).
        if (usarNuvemComoFonte()) {
          let remota = await buscarViagemNuvem(viagem.id)
          if (!remota) {
            const gravou = await gravarViagemNuvem(viagem)
            if (!gravou) {
              throw new Error(
                'Corrida ainda não está no Supabase. Aguarde a sincronização e tente de novo.',
              )
            }
            remota = await buscarViagemNuvem(viagem.id)
          }
          if (remota?.payment_status !== 'paid') {
            try {
              await marcarPagamentoSimulado(viagem.id)
            } catch (erro) {
              throw new Error(
                erro instanceof Error
                  ? `Não foi possível confirmar o pagamento na nuvem: ${erro.message}`
                  : 'Não foi possível confirmar o pagamento na nuvem.',
              )
            }
          }
          const confirmada = await buscarViagemNuvem(viagem.id)
          if (viagem.canal_reserva === 'direta' && confirmada?.payment_status !== 'paid') throw new Error('Aguardando confirmação do servidor')
          if (confirmada?.payment_status === 'paid') {
            get().aplicarViagemNuvem(confirmada, true)
          }
        } else {
          await marcarPagamentoSimulado(viagem.id).catch(() => undefined)
        }

        const agora = agoraIso()
        const atual = get().viagens.find((v) => v.id === viagemId) ?? viagem
        const viagemPaga: Viagem = {
          ...atual,
          status:
            atual.payment_status === 'paid' && atual.status !== 'pending_payment'
              ? atual.status
              : 'aguardando_empresa',
          payment_status: 'paid',
          version: Math.max(atual.version, viagem.version) + (atual.payment_status === 'paid' ? 0 : 1),
          updated_at: agora,
        }
        set((s) => ({
          pagamentos: s.pagamentos.map((p) =>
            p.booking_id === viagemId
              ? {
                  ...p,
                  payment_id: resultado.paymentId,
                  status: 'pago',
                  provider: 'dev_simulado',
                  payment_method: 'dev_simulado',
                  updated_at: agora,
                }
              : p,
          ),
          viagens: s.viagens.map((v) => (v.id === viagemId ? viagemPaga : v)),
          auditLogs: [
            {
              id: gerarId(),
              acao: 'pagamento_dev_simulado',
              usuario_id: usuarioId,
              entidade_tipo: 'viagem',
              entidade_id: viagemId,
              metadados: { payment_id: resultado.paymentId },
              created_at: agora,
            },
            ...s.auditLogs,
          ],
        }))

        registrarHistorico(set, get, viagemId, 'pending_payment', 'paid', usuarioId, 'DEV simulado')
        avisarClientePagamentoConfirmado(set, get, viagemPaga)
        // Offertas: edge já criou na nuvem; completa/mescla no store local sem regravar payment_status.
        try {
          get().iniciarDistribuicaoAposPagamento(viagemId)
        } catch (erro) {
          console.warn(
            'Distribuição local adiada',
            erro instanceof Error ? erro.message : erro,
          )
        }
        await get().completarOfertasComNuvem(viagemId)
        return get().viagens.find((v) => v.id === viagemId) ?? viagemPaga
      },

      confirmarPagamentoStripe: async (viagemId, usuarioId, sessionId) => {
        const state = get()
        const viagem = state.viagens.find((v) => v.id === viagemId)
        if (!viagem) throw new Error('Viagem não encontrada')
        if (viagem.payment_status === 'paid') {
          avisarClientePagamentoConfirmado(set, get, viagem)
          try {
            get().iniciarDistribuicaoAposPagamento(viagemId)
          } catch (erro) {
            console.warn(
              'Redistribuição após Stripe adiada',
              erro instanceof Error ? erro.message : erro,
            )
          }
          await get().completarOfertasComNuvem(viagemId)
          return get().viagens.find((v) => v.id === viagemId) ?? viagem
        }
        if (viagem.status !== 'pending_payment') {
          throw new Error('Viagem não está aguardando pagamento')
        }

        // Edge Function (service role) confirma Stripe + marca pago + cria ofertas.
        const resultado = await confirmarSessaoCheckoutStripe(sessionId, viagemId)
        const agora = agoraIso()
        if (viagem.canal_reserva === 'direta' && usarNuvemComoFonte()) {
          const confirmada = await buscarViagemNuvem(viagem.id)
          if (!confirmada || confirmada.payment_status !== 'paid') throw new Error('Aguardando confirmação do servidor')
          if (get().sessaoId === state.sessaoId) get().aplicarViagemNuvem(confirmada, true)
          return confirmada
        }
        const viagemPaga: Viagem = {
          ...viagem,
          status: 'aguardando_empresa',
          payment_status: 'paid',
          version: viagem.version + 1,
          updated_at: agora,
        }
        set({
          pagamentos: state.pagamentos.map((p) =>
            p.booking_id === viagemId
              ? {
                  ...p,
                  payment_id: resultado.paymentId,
                  stripe_checkout_session_id: resultado.sessionId ?? sessionId,
                  status: 'pago',
                  provider: 'stripe',
                  payment_method: 'stripe_checkout',
                  updated_at: agora,
                }
              : p,
          ),
          viagens: state.viagens.map((v) => (v.id === viagemId ? viagemPaga : v)),
          auditLogs: [
            {
              id: gerarId(),
              acao: 'pagamento_stripe_checkout',
              usuario_id: usuarioId,
              entidade_tipo: 'viagem',
              entidade_id: viagemId,
              metadados: { payment_id: resultado.paymentId, session_id: sessionId },
              created_at: agora,
            },
            ...state.auditLogs,
          ],
        })

        registrarHistorico(
          set,
          get,
          viagemId,
          'pending_payment',
          'paid',
          usuarioId,
          'Stripe Checkout',
        )
        avisarClientePagamentoConfirmado(set, get, viagemPaga)
        try {
          get().iniciarDistribuicaoAposPagamento(viagemId)
        } catch (erro) {
          console.warn(
            'Distribuição local após Stripe adiada',
            erro instanceof Error ? erro.message : erro,
          )
        }
        await get().completarOfertasComNuvem(viagemId)
        return get().viagens.find((v) => v.id === viagemId) ?? viagemPaga
      },

      iniciarDistribuicaoAposPagamento: (viagemId) => {
        const state = get()
        const viagem = state.viagens.find((v) => v.id === viagemId)
        if (!viagem) throw new Error('Viagem não encontrada')
        if (viagem.payment_status !== 'paid') {
          throw new Error('Distribuição só ocorre após pagamento aprovado')
        }
        if (
          typeof viagem.origem_lat !== 'number' ||
          typeof viagem.origem_lng !== 'number'
        ) {
          throw new Error('Embarque sem coordenadas — distribuição por proximidade impossível')
        }

        if (viagem.canal_reserva === 'direta') {
          // The server atomically records the confirmation, offer and notifications.
          if (usarNuvemComoFonte() || viagem.empresa_id || !['paid','aguardando_empresa'].includes(viagem.status)
            || state.atribuicoes.some((a) => a.viagem_id === viagemId)) return viagem
          const empresa = state.empresas.find((e) => e.id === viagem.empresa_destino_id)
          const disponivel = empresa && empresaPodeAtenderCorrida({ empresa, viagem,
            veiculos: state.veiculos, viagens: state.viagens, agendamentos: state.agendamentosVeiculo }).ok
          const atualizada: Viagem = { ...viagem, status: disponivel ? 'aguardando_empresa' : 'expired' }
          set({ viagens: state.viagens.map((v) => v.id === viagemId ? atualizada : v),
            atribuicoes: disponivel ? [...state.atribuicoes, { id: gerarId(), viagem_id: viagemId,
              empresa_id: empresa.id, status: 'oferecida', motivo: 'reserva_direta', created_at: agoraIso() }] : state.atribuicoes })
          return atualizada
        }
        const ofertasDaViagem = state.atribuicoes.filter((a) => a.viagem_id === viagemId)
        if (ofertasDaViagem.length > 0) {
          avisarClientePagamentoConfirmado(set, get, viagem)
          if (
            viagem.status === 'paid' ||
            viagem.status === 'pending_payment' ||
            viagem.status === 'oferta_enviada'
          ) {
            const agora = agoraIso()
            const atualizada: Viagem = {
              ...viagem,
              status: 'aguardando_empresa',
              payment_status: 'paid',
              version: viagem.version + 1,
              updated_at: agora,
            }
            set({
              viagens: state.viagens.map((v) => (v.id === viagemId ? atualizada : v)),
              atribuicoes: deduplicarAtribuicoes(state.atribuicoes),
            })
            void gravarViagemNuvem(atualizada).catch(() => undefined)
            void gravarOfertasNuvem(ofertasDaViagem)
            // Ofertas locais (IDs demo) podem não existir na nuvem — completa com parceiras reais.
            void get().completarOfertasComNuvem(viagemId)
            return atualizada
          }
          void get().completarOfertasComNuvem(viagemId)
          return viagem
        }

        if (
          ![
            'paid',
            'pending_payment',
            'aguardando_empresa',
            'oferta_enviada',
          ].includes(viagem.status)
        ) {
          return viagem
        }

        const { ordenadas, historico } = ordenarEmpresasPorProximidade(
          state.empresas,
          viagem.origem_lat,
          viagem.origem_lng,
          viagem.categoria_id,
          state.veiculos,
          {
            viagem,
            viagens: state.viagens,
            agendamentos: state.agendamentosVeiculo,
          },
        )
        const hist = anexarViagemAoHistorico(historico, viagemId)
        const agora = agoraIso()
        const fila = usarNuvemComoFonte()
          ? []
          : (() => {
              const empresaId = registrarQuedaLocal({
                viagemId,
                elegiveis: ordenadas.map((item) => item.empresa.id),
              })
              return empresaId
                ? ordenadas.filter((item) => item.empresa.id === empresaId)
                : []
            })()

        if (ordenadas.length === 0 || (fila.length === 0 && !usarNuvemComoFonte())) {
          const atualizada: Viagem = {
            ...viagem,
            status: 'aguardando_empresa',
            version: viagem.version + 1,
            updated_at: agora,
          }
          set({
            viagens: state.viagens.map((v) => (v.id === viagemId ? atualizada : v)),
            distribuicoes: [...hist, ...state.distribuicoes],
          })
          registrarHistorico(set, get, viagemId, viagem.status, 'aguardando_empresa')
          void gravarViagemNuvem(atualizada)
          void get().completarOfertasComNuvem(viagemId)
          avisarClientePagamentoConfirmado(set, get, viagem)
          notificar(
            set,
            get,
            viagem.cliente_id,
            'Buscando empresas parceiras',
            `Pagamento ok. Estamos enviando ${viagem.codigo} às empresas elegíveis.`,
            'distribuicao',
            viagemId,
          )
          return atualizada
        }

        const atribuicoes: AtribuicaoViagem[] = fila.map((o, idx) => ({
          id: gerarId(),
          viagem_id: viagemId,
          empresa_id: o.empresa.id,
          status: 'oferecida',
          distancia_km: o.distancia_km,
          created_at: agora,
          motivo: idx === 0 ? 'primeira_por_proximidade' : `ordem_${idx + 1}`,
        }))

        const oferecidas: HistoricoDistribuicao[] = fila.map((o) => ({
          id: gerarId(),
          viagem_id: viagemId,
          empresa_id: o.empresa.id,
          distancia_km: o.distancia_km,
          resultado: 'oferecida',
          motivo: 'ordenada_por_proximidade',
          created_at: agora,
        }))

        const atualizada: Viagem = {
          ...viagem,
          status: 'aguardando_empresa',
          version: viagem.version + 1,
          updated_at: agora,
        }

        set({
          viagens: state.viagens.map((v) => (v.id === viagemId ? atualizada : v)),
          atribuicoes: deduplicarAtribuicoes([...atribuicoes, ...state.atribuicoes]),
          distribuicoes: [...oferecidas, ...hist, ...state.distribuicoes],
        })

        registrarHistorico(set, get, viagemId, 'paid', 'aguardando_empresa')
        void gravarViagemNuvem(atualizada).catch(() => undefined)
        void gravarOfertasNuvem(atribuicoes)

        for (const o of fila) {
          notificar(
            set,
            get,
            o.empresa.usuario_id,
            'Nova solicitação recebida',
            `Corrida ${viagem.codigo} (${o.distancia_km} km do embarque): ${viagem.origem} → ${viagem.destino}`,
            'nova_solicitacao',
            viagemId,
          )
        }

        avisarClientePagamentoConfirmado(set, get, viagem)

        void get().completarOfertasComNuvem(viagemId)
        return atualizada
      },

      completarOfertasComNuvem: async (viagemId) => {
        const viagem = get().viagens.find((v) => v.id === viagemId)
        if (!viagem || viagem.canal_reserva === 'direta' || viagem.payment_status !== 'paid' || viagem.empresa_id) return
        if (!['paid', 'aguardando_empresa', 'oferta_enviada'].includes(viagem.status)) return
        if (typeof viagem.origem_lat !== 'number' || typeof viagem.origem_lng !== 'number') return

        const daNuvem = await listarEmpresasParaDistribuicaoNuvem(viagem.categoria_id)
        const candidatos =
          daNuvem.length > 0
            ? daNuvem
            : get().empresas.filter(
                (empresa) =>
                  empresa.status === 'ativa' &&
                  empresa.habilitada_receber &&
                  (empresa.categorias_ids.length === 0 ||
                    empresa.categorias_ids.includes(viagem.categoria_id)),
              )
        if (candidatos.length === 0) {
          console.warn('Nenhuma empresa elegível para distribuir a corrida', viagemId)
          return
        }

        const empresasMescladas = (() => {
          const mapa = new Map(get().empresas.map((e) => [e.id, e]))
          for (const empresa of candidatos) mapa.set(empresa.id, empresa)
          return [...mapa.values()]
        })()
        set({ empresas: empresasMescladas })

        const jaOferecidas = new Set(
          get()
            .atribuicoes.filter((a) => a.viagem_id === viagemId && a.status === 'oferecida')
            .map((a) => a.empresa_id),
        )
        const { ordenadas } = ordenarEmpresasPorProximidade(
          candidatos,
          viagem.origem_lat,
          viagem.origem_lng,
          viagem.categoria_id,
          get().veiculos,
          {
            viagem,
            viagens: get().viagens,
            agendamentos: get().agendamentosVeiculo,
          },
        )
        let fila = ordenadas
        if (usarNuvemComoFonte()) {
          try {
            const empresaDaVez = await escolherEmpresaQuedaNuvem(viagemId)
            if (!empresaDaVez) {
              fila = []
            } else {
              const achada = ordenadas.filter((item) => item.empresa.id === empresaDaVez)
              if (achada.length) {
                fila = achada
              } else {
                const empresa = candidatos.find((item) => item.id === empresaDaVez)
                fila = empresa ? [{ empresa, distancia_km: 0 }] : []
              }
            }
          } catch (falha) {
            if (!quedaNuvemAusente(falha)) throw falha
          }
        }
        const novas = fila
          .filter((o) => !jaOferecidas.has(o.empresa.id))
          .map((o, idx) => ({
            id: gerarId(),
            viagem_id: viagemId,
            empresa_id: o.empresa.id,
            status: 'oferecida' as const,
            distancia_km: o.distancia_km,
            created_at: agoraIso(),
            motivo: idx === 0 ? 'nuvem_primeira_por_proximidade' : `nuvem_ordem_${idx + 1}`,
          }))

        const atual = get().viagens.find((v) => v.id === viagemId) ?? viagem
        const precisaStatus = ['paid', 'pending_payment'].includes(atual.status)
        const atualizada: Viagem = precisaStatus
          ? {
              ...atual,
              status: 'aguardando_empresa',
              payment_status: 'paid',
              version: atual.version + 1,
              updated_at: agoraIso(),
            }
          : atual

        if (novas.length > 0 || precisaStatus) {
          set({
            viagens: get().viagens.map((v) => (v.id === viagemId ? atualizada : v)),
            atribuicoes:
              novas.length > 0
                ? deduplicarAtribuicoes([...novas, ...get().atribuicoes])
                : get().atribuicoes,
          })
        }

        const ofertas = get().atribuicoes.filter(
          (a) => a.viagem_id === viagemId && a.status === 'oferecida',
        )
        if (ofertas.length === 0) return

        // payment_status só muda via Edge (service role). Aqui só sobe ofertas;
        // status aguardando_empresa pode falhar se a nuvem ainda estiver pending.
        if (atualizada.payment_status === 'paid' && atualizada.status !== 'paid') {
          await gravarViagemNuvem(atualizada).catch(() => undefined)
        }
        await gravarOfertasNuvem(ofertas)

        for (const o of fila.filter((item) => !jaOferecidas.has(item.empresa.id))) {
          notificar(
            set,
            get,
            o.empresa.usuario_id,
            'Nova solicitação recebida',
            `Corrida ${viagem.codigo} (${o.distancia_km} km do embarque): ${viagem.origem} → ${viagem.destino}`,
            'nova_solicitacao',
            viagemId,
            true,
          )
        }
      },

      retomarCorridasPagas: () => {
        const state = get()
        const idsPagos = new Set(
          state.historicos
            .filter((item) => item.status_novo === 'paid' || item.status_novo === 'aguardando_empresa')
            .map((item) => item.viagem_id),
        )
        const presas = state.viagens.filter(
          (viagem) => viagem.canal_reserva !== 'direta' && viagem.status === 'pending_payment' && idsPagos.has(viagem.id),
        )
        if (presas.length === 0) return

        const agora = agoraIso()
        set({
          viagens: state.viagens.map((viagem) =>
            presas.some((presa) => presa.id === viagem.id)
              ? {
                  ...viagem,
                  status: 'paid',
                  payment_status: 'paid',
                  version: viagem.version + 1,
                  updated_at: agora,
                }
              : viagem,
          ),
          pagamentos: state.pagamentos.map((pagamento) =>
            presas.some((presa) => presa.id === pagamento.booking_id) && pagamento.status !== 'pago'
              ? {
                  ...pagamento,
                  status: 'pago',
                  provider: 'stripe',
                  payment_method: 'stripe_checkout',
                  updated_at: agora,
                }
              : pagamento,
          ),
        })

        for (const presa of presas) {
          const temOferta = get().atribuicoes.some((oferta) => oferta.viagem_id === presa.id)
          if (!temOferta) {
            try {
              get().iniciarDistribuicaoAposPagamento(presa.id)
            } catch (err) {
              console.warn(
                'Falha ao retomar a corrida paga',
                err instanceof Error ? err.message : err,
              )
            }
            continue
          }
          const atual = get().viagens.find((viagem) => viagem.id === presa.id)
          if (!atual) continue
          const atualizada: Viagem = {
            ...atual,
            status: 'aguardando_empresa',
            payment_status: 'paid',
            version: atual.version + 1,
            updated_at: agoraIso(),
          }
          set({
            viagens: get().viagens.map((viagem) => (viagem.id === atualizada.id ? atualizada : viagem)),
          })
          void gravarViagemNuvem(atualizada).then((gravou) => {
            if (gravou) {
              void gravarOfertasNuvem(get().atribuicoes.filter((oferta) => oferta.viagem_id === presa.id))
            }
          })
        }
      },

      garantirOfertasAbertas: () => {
        const state = get()
        const clienteId = state.sessaoId
        if (!clienteId) return
        const agora = agoraIso()
        const novasAtribuicoes: AtribuicaoViagem[] = []
        const atualizadas: Viagem[] = []

        for (const viagem of state.viagens) {
          if (viagem.canal_reserva === 'direta' || viagem.cliente_id !== clienteId) continue
          if (viagem.payment_status !== 'paid' || viagem.empresa_id) continue
          if (!['aguardando_empresa', 'oferta_enviada', 'paid'].includes(viagem.status)) continue
          if (
            state.atribuicoes.some(
              (oferta) => oferta.viagem_id === viagem.id && oferta.status === 'oferecida',
            )
          ) {
            continue
          }
          if (typeof viagem.origem_lat !== 'number' || typeof viagem.origem_lng !== 'number') continue

          const { ordenadas } = ordenarEmpresasPorProximidade(
            state.empresas,
            viagem.origem_lat,
            viagem.origem_lng,
            viagem.categoria_id,
            state.veiculos,
            {
              viagem,
              viagens: state.viagens,
              agendamentos: state.agendamentosVeiculo,
            },
          )
          if (ordenadas.length === 0 || usarNuvemComoFonte()) continue
          const empresaDaVez = registrarQuedaLocal({
            viagemId: viagem.id,
            elegiveis: ordenadas.map((item) => item.empresa.id),
          })
          const fila = empresaDaVez
            ? ordenadas.filter((item) => item.empresa.id === empresaDaVez)
            : []
          if (fila.length === 0) continue

          novasAtribuicoes.push(
            ...fila.map((o, idx) => ({
              id: gerarId(),
              viagem_id: viagem.id,
              empresa_id: o.empresa.id,
              status: 'oferecida' as const,
              distancia_km: o.distancia_km,
              created_at: agora,
              motivo: idx === 0 ? 'queda_da_fila' : `ordem_${idx + 1}`,
            })),
          )
          atualizadas.push({
            ...viagem,
            status: 'aguardando_empresa',
            version: viagem.version + 1,
            updated_at: agora,
          })
          for (const o of fila) {
            notificar(
              set,
              get,
              o.empresa.usuario_id,
              'Nova solicitação recebida',
              `Corrida ${viagem.codigo} (${o.distancia_km} km do embarque): ${viagem.origem} → ${viagem.destino}`,
              'nova_solicitacao',
              viagem.id,
            )
          }
        }

        if (atualizadas.length === 0) return
        const porId = new Map(atualizadas.map((viagem) => [viagem.id, viagem]))
        set({
          viagens: get().viagens.map((viagem) => porId.get(viagem.id) ?? viagem),
          atribuicoes: deduplicarAtribuicoes([...novasAtribuicoes, ...get().atribuicoes]),
        })
        void gravarViagensNuvem(atualizadas).then((gravou) => {
          if (gravou) void gravarOfertasNuvem(novasAtribuicoes)
        })
        for (const viagem of state.viagens) {
          if (viagem.canal_reserva === 'direta' || viagem.cliente_id !== clienteId) continue
          if (viagem.payment_status !== 'paid' || viagem.empresa_id) continue
          if (!['aguardando_empresa', 'oferta_enviada', 'paid'].includes(viagem.status)) continue
          void get().completarOfertasComNuvem(viagem.id)
        }
      },

      enviarOfertaEmailEmpresa: async (viagemId, empresaId, adminId) => {
        const state = get()
        const viagem = state.viagens.find((v) => v.id === viagemId)
        const empresa = state.empresas.find((e) => e.id === empresaId)
        if (!viagem) throw new Error('Viagem não encontrada')
        if (viagem.canal_reserva === 'direta') throw new Error('Reserva direta sem convite externo')
        if (!empresa) throw new Error('Empresa não encontrada')
        if (viagem.payment_status !== 'paid') {
          throw new Error('Só é possível ofertar corridas com pagamento aprovado')
        }
        if (!['aguardando_empresa', 'oferta_enviada', 'paid'].includes(viagem.status)) {
          throw new Error('Status da corrida não permite envio de oferta')
        }
        if (empresa.status !== 'ativa' || !empresa.habilitada_receber) {
          throw new Error('Empresa precisa estar ativa e habilitada a receber')
        }
        if (!nuvemAtiva() || !supabase) {
          throw new Error('Envio de e-mail exige a nuvem Supabase ativa.')
        }
        const { data: contato, error: erroContato } = await supabase.from('companies')
          .select('email').eq('id', empresaId).maybeSingle()
        if (erroContato || !contato?.email?.trim()) {
          throw new Error('Não foi possível obter o e-mail atual da empresa.')
        }
        const destinatario = contato.email.trim().toLowerCase()

        let atribuicao = state.atribuicoes.find(
          (a) => a.viagem_id === viagemId && a.empresa_id === empresaId,
        )
        let distancia =
          atribuicao?.distancia_km ??
          (typeof viagem.origem_lat === 'number' &&
          typeof viagem.origem_lng === 'number' &&
          typeof empresa.latitude === 'number' &&
          typeof empresa.longitude === 'number'
            ? calcularDistanciaKm(
                viagem.origem_lat,
                viagem.origem_lng,
                empresa.latitude,
                empresa.longitude,
              )
            : undefined)

        const agora = agoraIso()
        let atribuicoes = state.atribuicoes

        if (!atribuicao) {
          atribuicao = {
            id: gerarId(),
            viagem_id: viagemId,
            empresa_id: empresaId,
            status: 'oferecida',
            distancia_km: distancia,
            created_at: agora,
            motivo: 'oferta_manual_admin',
          }
          atribuicoes = [atribuicao, ...atribuicoes]
        }

        const token = gerarTokenConvite()
        const tokenHash = await hashearTokenConvite(token)
        const expiresAt = calcularExpiracaoConvite(viagem)
        const urlConvite = montarUrlConvite(token)
        const convite: ConviteOferta = {
          id: gerarId(),
          viagem_id: viagemId,
          empresa_id: empresaId,
          token_hash: tokenHash,
          expires_at: expiresAt,
          created_at: agora,
        }
        const validoAte = new Date(expiresAt).toLocaleString('pt-BR', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })

        const dadosOferta = {
          empresaNome: empresa.nome_comercial,
          codigo: viagem.codigo,
          origem: viagem.origem,
          destino: viagem.destino,
          data: viagem.data_viagem,
          horario: viagem.horario,
          distanciaKm: distancia,
          passageiros: viagem.passageiros,
          valorEmpresa: viagem.valor_empresa,
          urlRevisao: urlConvite,
          validoAte,
        }
        await revogarConvitesAbertosNuvem(viagemId, empresaId)
        const gravouConvite = await gravarConviteNuvem(convite)
        if (!gravouConvite) {
          throw new Error(
            'Não foi possível gravar o link exclusivo na nuvem. Verifique se a migration de convites está aplicada.',
          )
        }

        let messageId: string
        try {
          const recibo = await enviarOfertaEmailAutomatico({
            para: destinatario,
            assunto: `Jemani — Proposta de corrida ${viagem.codigo}`,
            html: corpoOfertaCorridaHtml(dadosOferta),
            texto: corpoOfertaCorrida(dadosOferta),
            viagemId,
            empresaId,
          })
          messageId = recibo.id
        } catch (erroEnvio) {
          if (!(erroEnvio instanceof ErroEnvioOfertaEmail) || ![502, 503].includes(erroEnvio.status)) throw erroEnvio
          await abrirGmailCompose({
            para: destinatario,
            assunto: `Jemani — Proposta de corrida ${viagem.codigo}`,
            corpo: [
              corpoOfertaCorrida(dadosOferta),
              '',
              'Revisar corrida:',
              urlConvite,
            ].join('\n'),
          })
          return { viagem, urlConvite, enviado: false, modo: 'gmail' }
        }

        const enviadoEm = agoraIso()
        const statusAnterior = viagem.status
        const atualizada: Viagem = {
          ...viagem,
          status: 'oferta_enviada',
          version: viagem.version + 1,
          updated_at: agora,
        }

        set({
          viagens: state.viagens.map((v) => (v.id === viagemId ? atualizada : v)),
          atribuicoes: atribuicoes.map((a) =>
            a.viagem_id === viagemId && a.empresa_id === empresaId
              ? {
                  ...a,
                  status: 'oferecida',
                  distancia_km: distancia,
                  email_enviado_em: enviadoEm,
                  motivo: 'email_oferta_automatico',
                }
              : a,
          ),
          convitesOferta: [
            convite,
            ...state.convitesOferta.map((item) =>
              item.viagem_id === viagemId &&
              item.empresa_id === empresaId &&
              !item.accepted_at &&
              !item.revoked_at
                ? { ...item, revoked_at: agora }
                : item,
            ),
          ],
          distribuicoes: [
            {
              id: gerarId(),
              viagem_id: viagemId,
              empresa_id: empresaId,
              distancia_km: distancia ?? -1,
              resultado: 'oferecida',
              motivo: 'email_oferta_automatico',
              created_at: agora,
            },
            ...state.distribuicoes,
          ],
          auditLogs: [
            {
              id: gerarId(),
              acao: 'email_oferta_enviado',
              usuario_id: adminId,
              entidade_tipo: 'viagem',
              entidade_id: viagemId,
              metadados: {
                empresa_id: empresaId,
                email: destinatario,
                distancia_km: distancia,
                status_novo: 'oferta_enviada',
                convite_id: convite.id,
                url_convite: urlConvite,
                message_id: messageId,
              },
              created_at: agora,
            },
            ...state.auditLogs,
          ],
        })

        if (statusAnterior !== 'oferta_enviada') {
          registrarHistorico(
            set,
            get,
            viagemId,
            statusAnterior,
            'oferta_enviada',
            adminId,
            `Oferta enviada por e-mail a ${empresa.nome_comercial}`,
          )
        }

        notificar(
          set,
          get,
          empresa.usuario_id,
          'Nova oferta por e-mail',
          `Corrida ${viagem.codigo} (${distancia ?? '?'} km do embarque). Use o botão do e-mail para revisar.`,
          'nova_solicitacao',
          viagemId,
        )

        const ofertaFinal = get().atribuicoes.find(
          (a) => a.viagem_id === viagemId && a.empresa_id === empresaId,
        )
        void gravarViagemNuvem(atualizada).then((gravou) => {
          if (gravou && ofertaFinal) void gravarOfertasNuvem([ofertaFinal])
        })

        return { viagem: atualizada, urlConvite, enviado: true, modo: 'automatico' }
      },

      consultarConvitePublico: async (token) => {
        const remoto = await consultarConviteNuvem(token)
        if (remoto?.ok) return visaoDeRespostaNuvem(remoto)
        if (remoto && !remoto.ok) {
          throw new Error(remoto.erro ?? 'nao_encontrado')
        }

        const hash = await hashearTokenConvite(token)
        const state = get()
        const convite = state.convitesOferta.find((item) => item.token_hash === hash)
        if (!convite) throw new Error('nao_encontrado')
        const viagem = state.viagens.find((item) => item.id === convite.viagem_id)
        const empresa = state.empresas.find((item) => item.id === convite.empresa_id)
        const situacao = situacaoConvite(convite, viagem)
        return {
          situacao,
          codigo: viagem?.codigo ?? '—',
          origem: viagem?.origem ?? '—',
          destino: viagem?.destino ?? '—',
          data_viagem: viagem?.data_viagem ?? '',
          horario: viagem?.horario ?? '',
          valor_empresa: viagem?.valor_empresa,
          passageiros: viagem?.passageiros,
          empresa_nome: empresa?.nome_comercial,
          expires_at: convite.expires_at,
          accepted_at: convite.accepted_at,
        }
      },

      aceitarConvitePublico: async (token) => {
        const remoto = await aceitarConviteNuvem(token)
        if (remoto?.ok) {
          const hash = await hashearTokenConvite(token)
          const agora = remoto.accepted_at ?? agoraIso()
          const viagemId =
            remoto.viagem_id ??
            get().convitesOferta.find((item) => item.token_hash === hash)?.viagem_id
          const empresaId = get().convitesOferta.find((item) => item.token_hash === hash)
            ?.empresa_id
          const empresaNome = remoto.empresa_nome ?? ''

          set((atual) => {
            const convite = atual.convitesOferta.find((item) => item.token_hash === hash)
            const idViagem = viagemId ?? convite?.viagem_id
            const idEmpresa = empresaId ?? convite?.empresa_id
            if (!idViagem) return atual
            const viagemAtual = atual.viagens.find((item) => item.id === idViagem)
            const empresaParceira = idEmpresa
              ? atual.empresas.find((item) => item.id === idEmpresa)
              : undefined
            const percentualParceiro = obterComissaoDaEmpresa(
              empresaParceira,
              lerComissaoPadrao(atual.configuracoes),
            )
            const repasseParceiro = viagemAtual
              ? calcularRepasseComissao(viagemAtual.preco_total, percentualParceiro)
              : null
            return {
              convitesOferta: atual.convitesOferta.map((item) => {
                if (convite && item.id === convite.id) return { ...item, accepted_at: agora }
                if (item.viagem_id === idViagem && !item.accepted_at && !item.revoked_at) {
                  return { ...item, revoked_at: agora }
                }
                return item
              }),
              viagens: atual.viagens.map((viagem) =>
                viagem.id === idViagem
                  ? {
                      ...viagem,
                      empresa_id: idEmpresa ?? viagem.empresa_id,
                      status: 'parceiro_externo' as StatusViagem,
                      ...(repasseParceiro
                        ? {
                            comissao_percentual: repasseParceiro.comissao_percentual,
                            valor_plataforma: repasseParceiro.valor_plataforma,
                            valor_empresa: repasseParceiro.valor_empresa,
                          }
                        : {}),
                      version: viagem.version + 1,
                      updated_at: agora,
                    }
                  : viagem,
              ),
              pagamentos: repasseParceiro
                ? atual.pagamentos.map((p) =>
                    p.booking_id === idViagem
                      ? {
                          ...p,
                          platform_fee: repasseParceiro.valor_plataforma,
                          company_amount: repasseParceiro.valor_empresa,
                          updated_at: agora,
                        }
                      : p,
                  )
                : atual.pagamentos,
              atribuicoes: atual.atribuicoes.map((a) => {
                if (a.viagem_id !== idViagem) return a
                if (idEmpresa && a.empresa_id === idEmpresa) {
                  return { ...a, status: 'aceita' as const, respondido_em: agora }
                }
                if (a.status === 'oferecida') {
                  return { ...a, status: 'expirada' as const, respondido_em: agora }
                }
                return a
              }),
            }
          })

          const viagemLocal = viagemId
            ? get().viagens.find((item) => item.id === viagemId)
            : undefined
          for (const admin of get().perfis.filter((p) => p.tipo === 'admin' && p.ativo)) {
            notificar(
              set,
              get,
              admin.id,
              'Parceiro externo aceitou',
              `${empresaNome || 'Empresa'} reservou a corrida ${remoto.codigo ?? viagemLocal?.codigo ?? ''}.`,
              'nova_solicitacao',
              viagemId,
            )
          }
          if (viagemLocal?.cliente_id) {
            notificar(
              set,
              get,
              viagemLocal.cliente_id,
              'Parceiro confirmado',
              `A empresa ${empresaNome || ''} reservou sua corrida ${viagemLocal.codigo}.`,
              'status',
              viagemId,
            )
          }

          return visaoDeRespostaNuvem(remoto)
        }
        if (remoto && !remoto.ok) {
          throw new Error(remoto.erro ?? 'indisponivel')
        }

        const hash = await hashearTokenConvite(token)
        const state = get()
        const convite = state.convitesOferta.find((item) => item.token_hash === hash)
        if (!convite) throw new Error('nao_encontrado')
        const viagem = state.viagens.find((item) => item.id === convite.viagem_id)
        const empresa = state.empresas.find((item) => item.id === convite.empresa_id)
        const situacao = situacaoConvite(convite, viagem)
        if (situacao === 'aceita') {
          return {
            situacao: 'aceita',
            codigo: viagem?.codigo ?? '—',
            origem: viagem?.origem ?? '—',
            destino: viagem?.destino ?? '—',
            data_viagem: viagem?.data_viagem ?? '',
            horario: viagem?.horario ?? '',
            valor_empresa: viagem?.valor_empresa,
            passageiros: viagem?.passageiros,
            empresa_nome: empresa?.nome_comercial,
            expires_at: convite.expires_at,
            accepted_at: convite.accepted_at,
          }
        }
        if (situacao !== 'aberta' || !viagem) {
          throw new Error(situacao === 'expirada' ? 'expirada' : 'indisponivel')
        }

        const agora = agoraIso()
        const percentual = obterComissaoDaEmpresa(
          empresa,
          lerComissaoPadrao(state.configuracoes),
        )
        const repasse = calcularRepasseComissao(viagem.preco_total, percentual)
        const atualizada: Viagem = {
          ...viagem,
          empresa_id: convite.empresa_id,
          comissao_percentual: repasse.comissao_percentual,
          valor_plataforma: repasse.valor_plataforma,
          valor_empresa: repasse.valor_empresa,
          status: 'parceiro_externo',
          version: viagem.version + 1,
          updated_at: agora,
        }
        set({
          viagens: state.viagens.map((item) => (item.id === viagem.id ? atualizada : item)),
          pagamentos: state.pagamentos.map((p) =>
            p.booking_id === viagem.id
              ? {
                  ...p,
                  platform_fee: repasse.valor_plataforma,
                  company_amount: repasse.valor_empresa,
                  updated_at: agora,
                }
              : p,
          ),
          convitesOferta: state.convitesOferta.map((item) => {
            if (item.id === convite.id) return { ...item, accepted_at: agora }
            if (item.viagem_id === viagem.id && !item.accepted_at && !item.revoked_at) {
              return { ...item, revoked_at: agora }
            }
            return item
          }),
          atribuicoes: state.atribuicoes.map((a) => {
            if (a.viagem_id !== viagem.id) return a
            if (a.empresa_id === convite.empresa_id) {
              return { ...a, status: 'aceita', respondido_em: agora }
            }
            if (a.status === 'oferecida') {
              return { ...a, status: 'expirada', respondido_em: agora }
            }
            return a
          }),
          historicos: [
            {
              id: gerarId(),
              viagem_id: viagem.id,
              status_anterior: viagem.status,
              status_novo: 'parceiro_externo',
              observacao: 'aceite_convite_email',
              created_at: agora,
            },
            ...state.historicos,
          ],
          distribuicoes: [
            {
              id: gerarId(),
              viagem_id: viagem.id,
              empresa_id: convite.empresa_id,
              distancia_km:
                state.atribuicoes.find(
                  (a) => a.viagem_id === viagem.id && a.empresa_id === convite.empresa_id,
                )?.distancia_km ?? -1,
              resultado: 'aceita',
              motivo: 'aceite_convite_email',
              created_at: agora,
            },
            ...state.distribuicoes,
          ],
        })
        void gravarViagemNuvem(atualizada)

        for (const admin of get().perfis.filter((p) => p.tipo === 'admin' && p.ativo)) {
          notificar(
            set,
            get,
            admin.id,
            'Parceiro externo aceitou',
            `${empresa?.nome_comercial ?? 'Empresa'} reservou a corrida ${atualizada.codigo}.`,
            'nova_solicitacao',
            atualizada.id,
          )
        }
        notificar(
          set,
          get,
          atualizada.cliente_id,
          'Parceiro confirmado',
          `A empresa ${empresa?.nome_comercial ?? ''} reservou sua corrida ${atualizada.codigo}.`,
          'status',
          atualizada.id,
        )

        void gravarViagemNuvem(atualizada)
        return {
          situacao: 'aceita',
          codigo: atualizada.codigo,
          origem: atualizada.origem,
          destino: atualizada.destino,
          data_viagem: atualizada.data_viagem,
          horario: atualizada.horario,
          valor_empresa: atualizada.valor_empresa,
          passageiros: atualizada.passageiros,
          empresa_nome: empresa?.nome_comercial,
          expires_at: convite.expires_at,
          accepted_at: agora,
        }
      },

      aceitarViagem: async (viagemId, empresaId) => {
        const state = get()
        const direta = state.viagens.find((v) => v.id === viagemId && v.canal_reserva === 'direta')
        if (direta) {
          const oferta = state.atribuicoes.find((a) => a.viagem_id === viagemId && a.empresa_id === empresaId && a.status === 'oferecida')
          if (!oferta || direta.empresa_destino_id !== empresaId) throw new Error('Oferta indisponível')
          if (usarNuvemComoFonte()) {
            const { responderReservaDireta } = await import('@/services/nuvemCorrida')
            const remota = await responderReservaDireta('aceitar', viagemId, empresaId)
            if (get().sessaoId !== state.sessaoId) throw new Error('Sessão alterada')
            get().aplicarViagemNuvem(remota, true)
            set((s) => ({ atribuicoes: s.atribuicoes.map((a) => a.id === oferta.id ? { ...a, status: remota.status === 'expired' ? 'expirada' : 'aceita' } : a) }))
            if (remota.status === 'expired') throw new Error('A empresa ficou indisponível')
            if (state.empresas.find((e) => e.id === empresaId)?.stripe_account_id && import.meta.env.VITE_STRIPE_ENABLED === 'true') {
              void transferirParaEmpresa({ viagem_id: viagemId }).catch(() => undefined)
            }
            return remota
          }
        }
        const viagem = state.viagens.find((v) => v.id === viagemId)
        if (!viagem) throw new Error('Viagem não encontrada')
        if (viagem.payment_status !== 'paid') {
          throw new Error('Corrida sem pagamento aprovado')
        }
        if (!['aguardando_empresa', 'oferta_enviada', 'paid'].includes(viagem.status)) {
          throw new Error('Esta solicitação não está mais disponível')
        }
        if (viagem.empresa_id && viagem.empresa_id !== empresaId) {
          throw new Error('Outra empresa já aceitou esta corrida')
        }

        const empresa = state.empresas.find((e) => e.id === empresaId)
        const percentual = obterComissaoDaEmpresa(
          empresa,
          lerComissaoPadrao(state.configuracoes),
        )
        const repasse = calcularRepasseComissao(viagem.preco_total, percentual)

        const categoriaViagem = state.categorias.find((c) => c.id === viagem.categoria_id)
        const reserva = escolherVeiculoDaCorrida({
          empresaId,
          viagem,
          veiculos: state.veiculos,
          viagens: state.viagens,
          agendamentos: state.agendamentosVeiculo,
          motoristas: state.motoristas,
          exigeShield: categoriaViagem?.slug === SLUG_SHIELD,
        })
        if (!reserva) {
          throw new Error('Nenhum veículo dessa categoria está livre nesse dia e horário.')
        }

        const agora = agoraIso()
        const comMotorista = Boolean(reserva.motorista)
        const atualizada: Viagem = {
          ...viagem,
          empresa_id: empresaId,
          veiculo_id: reserva.veiculo.id,
          motorista_id: reserva.motorista?.id,
          comissao_percentual: repasse.comissao_percentual,
          valor_plataforma: repasse.valor_plataforma,
          valor_empresa: repasse.valor_empresa,
          status: comMotorista ? 'motorista_atribuido' : 'empresa_confirmada',
          version: viagem.version + 1,
          updated_at: agora,
        }
        const gravacaoAceite: Viagem = comMotorista
          ? { ...atualizada, motorista_id: viagem.motorista_id, status: 'empresa_confirmada' }
          : atualizada

        const dist =
          state.atribuicoes.find((a) => a.viagem_id === viagemId && a.empresa_id === empresaId)
            ?.distancia_km ?? 0

        set({
          viagens: state.viagens.map((v) => (v.id === viagemId ? atualizada : v)),
          pagamentos: state.pagamentos.map((p) =>
            p.booking_id === viagemId
              ? {
                  ...p,
                  platform_fee: repasse.valor_plataforma,
                  company_amount: repasse.valor_empresa,
                  updated_at: agora,
                }
              : p,
          ),
          atribuicoes: state.atribuicoes.map((a) => {
            if (a.viagem_id !== viagemId) return a
            if (a.empresa_id === empresaId) {
              return { ...a, status: 'aceita', respondido_em: agora }
            }
            if (a.status === 'oferecida') {
              return { ...a, status: 'expirada', respondido_em: agora }
            }
            return a
          }),
          distribuicoes: [
            {
              id: gerarId(),
              viagem_id: viagemId,
              empresa_id: empresaId,
              distancia_km: dist,
              resultado: 'aceita',
              created_at: agora,
            },
            ...state.distribuicoes,
          ],
        })

        const historicoAceite = registrarHistorico(
          set,
          get,
          viagemId,
          viagem.status,
          'empresa_confirmada',
          empresa?.usuario_id,
          undefined,
          false,
        )
        const historicoMotorista = comMotorista
          ? registrarHistorico(
              set,
              get,
              viagemId,
              'empresa_confirmada',
              'motorista_atribuido',
              empresa?.usuario_id,
              undefined,
              false,
            )
          : null

        notificar(
          set,
          get,
          viagem.cliente_id,
          'Empresa confirmada',
          comMotorista
            ? `${reserva.motorista?.nome} · ${reserva.veiculo.marca} ${reserva.veiculo.modelo} na viagem ${viagem.codigo}.`
            : `A empresa aceitou sua viagem ${viagem.codigo} com ${reserva.veiculo.marca} ${reserva.veiculo.modelo}.`,
          'status',
          viagemId,
        )
        if (reserva.motorista?.usuario_id) {
          notificar(
            set,
            get,
            reserva.motorista.usuario_id,
            'Nova viagem atribuída',
            `${viagem.codigo}: ${viagem.origem} → ${viagem.destino}`,
            'atribuicao',
            viagemId,
          )
        }
        const ofertaAceita = get().atribuicoes.filter(
          (a) => a.viagem_id === viagemId && a.empresa_id === empresaId,
        )
        void gravarViagemNuvem(gravacaoAceite).then(async (gravou) => {
          if (gravou && comMotorista) await gravarViagemNuvem(atualizada)
          void gravarOfertasNuvem(ofertaAceita)
          if (gravou) void gravarHistoricoNuvem(historicoAceite)
          if (gravou && historicoMotorista) void gravarHistoricoNuvem(historicoMotorista)
        })

        if (empresa?.stripe_account_id && import.meta.env.VITE_STRIPE_ENABLED === 'true') {
          void transferirParaEmpresa({
            stripe_account_id: empresa.stripe_account_id,
            amount: repasse.valor_empresa,
            viagem_id: viagemId,
            codigo: viagem.codigo,
          })
            .then((resultado) => {
              set((s) => ({
                pagamentos: s.pagamentos.map((p) =>
                  p.booking_id === viagemId
                    ? { ...p, stripe_transfer_id: resultado.transfer_id, updated_at: agoraIso() }
                    : p,
                ),
              }))
            })
            .catch(() => {
              /* repasse pode ser refeito depois; aceite da corrida não depende disso */
            })
        }

        return atualizada
      },

      recusarViagem: async (viagemId, empresaId) => {
        const state = get()
        const direta = state.viagens.find((v) => v.id === viagemId && v.canal_reserva === 'direta')
        if (direta) {
          const oferta = state.atribuicoes.find((a) => a.viagem_id === viagemId && a.empresa_id === empresaId && a.status === 'oferecida')
          if (!oferta || direta.empresa_destino_id !== empresaId) throw new Error('Oferta indisponível')
          if (usarNuvemComoFonte()) {
            const { responderReservaDireta } = await import('@/services/nuvemCorrida')
            const remota = await responderReservaDireta('recusar', viagemId, empresaId)
            if (get().sessaoId !== state.sessaoId) throw new Error('Sessão alterada')
            get().aplicarViagemNuvem(remota, true)
            set((s) => ({ atribuicoes: s.atribuicoes.map((a) => a.id === oferta.id ? { ...a, status: 'recusada' } : a) }))
            return
          }
        }
        const agora = agoraIso()
        const dist =
          state.atribuicoes.find((a) => a.viagem_id === viagemId && a.empresa_id === empresaId)
            ?.distancia_km ?? 0
        const atualizadas = state.atribuicoes.map((a) =>
          a.viagem_id === viagemId && a.empresa_id === empresaId
            ? { ...a, status: 'recusada' as const, respondido_em: agora, motivo: 'recusada_pela_empresa' }
            : a,
        )
        set({
          atribuicoes: atualizadas,
          distribuicoes: [
            {
              id: gerarId(),
              viagem_id: viagemId,
              empresa_id: empresaId,
              distancia_km: dist,
              resultado: 'recusada',
              motivo: 'recusada_pela_empresa',
              created_at: agora,
            },
            ...state.distribuicoes,
          ],
        })
        const oferta = atualizadas.filter(
          (a) => a.viagem_id === viagemId && a.empresa_id === empresaId,
        )
        void gravarOfertasNuvem(oferta)
        const viagemRecusada = state.viagens.find((item) => item.id === viagemId)
        if (!viagemRecusada || viagemRecusada.empresa_id) return
        if (viagemRecusada.canal_reserva === 'direta') {
          set({ viagens: state.viagens.map((v) => v.id === viagemId ? { ...v, status: 'expired' } : v) })
          return
        }
        const origemOk =
          typeof viagemRecusada.origem_lat === 'number' &&
          typeof viagemRecusada.origem_lng === 'number'
        const elegiveis = origemOk
          ? ordenarEmpresasPorProximidade(
              state.empresas,
              viagemRecusada.origem_lat!,
              viagemRecusada.origem_lng!,
              viagemRecusada.categoria_id,
              state.veiculos,
              {
                viagem: viagemRecusada,
                viagens: state.viagens,
                agendamentos: state.agendamentosVeiculo,
              },
            ).ordenadas.map((item) => item.empresa.id)
          : []
        void (async () => {
          let proxima: string | null = null
          if (usarNuvemComoFonte()) {
            try {
              proxima = await avancarQuedaNuvem(viagemId, empresaId)
            } catch (falha) {
              if (!quedaNuvemAusente(falha)) return
            }
          } else {
            proxima = avancarQuedaLocal({
              viagemId,
              empresaId,
              elegiveis,
            })
          }
          if (!proxima) return
          const empresa = get().empresas.find((item) => item.id === proxima)
          if (!empresa) return
          const ofertaNova: AtribuicaoViagem = {
            id: gerarId(),
            viagem_id: viagemId,
            empresa_id: proxima,
            status: 'oferecida',
            created_at: agoraIso(),
            motivo: 'proxima_da_fila',
          }
          set({
            atribuicoes: deduplicarAtribuicoes([ofertaNova, ...get().atribuicoes]),
          })
          void gravarOfertasNuvem([ofertaNova])
          notificar(
            set,
            get,
            empresa.usuario_id,
            'Nova solicitação recebida',
            `Corrida ${viagemRecusada.codigo}: ${viagemRecusada.origem} → ${viagemRecusada.destino}`,
            'nova_solicitacao',
            viagemId,
            true,
          )
        })()
      },

      atribuirEquipe: (viagemId, motoristaId, veiculoId) => {
        const state = get()
        const viagem = state.viagens.find((v) => v.id === viagemId)
        if (!viagem) throw new Error('Viagem não encontrada')
        if (!viagem.empresa_id) throw new Error('Viagem sem empresa')
        if (!['empresa_confirmada', 'motorista_atribuido'].includes(viagem.status)) {
          throw new Error('Status inválido para atribuição')
        }

        const motorista = state.motoristas.find((m) => m.id === motoristaId)
        const veiculo = state.veiculos.find((v) => v.id === veiculoId)
        if (!motorista || !veiculo) throw new Error('Motorista ou veículo inválido')
        if (motorista.empresa_id !== viagem.empresa_id || veiculo.empresa_id !== viagem.empresa_id) {
          throw new Error('Motorista/veículo de outra empresa')
        }
        const categoriaViagem = state.categorias.find((c) => c.id === viagem.categoria_id)
        if (categoriaViagem?.slug === SLUG_SHIELD && !motorista.eh_categoria_shield) {
          throw new Error('Corrida Shield exige motorista da categoria Shield.')
        }
        if (veiculo.categoria_id !== viagem.categoria_id) {
          throw new Error('O veículo precisa ser o da categoria solicitada.')
        }
        if (veiculo.capacidade < viagem.passageiros) {
          throw new Error('O veículo não comporta os passageiros desta corrida.')
        }
        if (
          !veiculoLivreNoHorario({
            veiculoId,
            viagem,
            viagens: state.viagens,
            agendamentos: state.agendamentosVeiculo,
          })
        ) {
          throw new Error('Este veículo já está reservado nesse dia e horário.')
        }
        if (
          !motoristaLivreNoHorario({
            motoristaId,
            viagem,
            viagens: state.viagens,
          })
        ) {
          throw new Error('Este motorista já tem corrida nesse horário.')
        }

        const agora = agoraIso()
        const atualizada: Viagem = {
          ...viagem,
          motorista_id: motoristaId,
          veiculo_id: veiculoId,
          status: 'motorista_atribuido',
          version: viagem.version + 1,
          updated_at: agora,
        }

        set({
          viagens: state.viagens.map((v) => (v.id === viagemId ? atualizada : v)),
        })

        registrarHistorico(
          set,
          get,
          viagemId,
          viagem.status,
          'motorista_atribuido',
          state.empresas.find((e) => e.id === viagem.empresa_id)?.usuario_id,
        )

        notificar(
          set,
          get,
          viagem.cliente_id,
          'Motorista e veículo atribuídos',
          `${motorista.nome} · ${veiculo.marca} ${veiculo.modelo} na viagem ${viagem.codigo}.`,
          'status',
          viagemId,
        )

        if (motorista.usuario_id) {
          notificar(
            set,
            get,
            motorista.usuario_id,
            'Nova viagem atribuída',
            `${viagem.codigo}: ${viagem.origem} → ${viagem.destino}`,
            'atribuicao',
            viagemId,
          )
        }

        void gravarViagemNuvem(atualizada)
        return atualizada
      },

      atualizarStatus: (viagemId, status, usuarioId) => {
        if (status === 'viagem_finalizada') {
          throw new Error('Use a finalização com checagem dupla')
        }
        const state = get()
        const viagem = state.viagens.find((v) => v.id === viagemId)
        if (!viagem) throw new Error('Viagem não encontrada')

        const agora = agoraIso()
        const atualizada: Viagem = {
          ...viagem,
          status,
          version: viagem.version + 1,
          updated_at: agora,
        }

        set({
          viagens: state.viagens.map((v) => (v.id === viagemId ? atualizada : v)),
        })

        registrarHistorico(set, get, viagemId, viagem.status, status, usuarioId)

        const mensagens: Partial<Record<StatusViagem, string>> = {
          motorista_a_caminho: 'Motorista está a caminho',
          motorista_chegou: 'Motorista chegou',
          passageiro_embarcou: 'Passageiro embarcou',
          viagem_em_andamento: 'Viagem iniciada',
        }

        if (mensagens[status]) {
          notificar(
            set,
            get,
            viagem.cliente_id,
            mensagens[status]!,
            `Atualização da viagem ${viagem.codigo}.`,
            'status',
            viagemId,
          )
        }

        void gravarViagemNuvem(atualizada)
        return atualizada
      },

      atualizarPosicaoMotorista: (viagemId, latitude, longitude) => {
        const viagem = get().viagens.find((v) => v.id === viagemId)
        if (!viagem) return
        const mudouLocal =
          typeof viagem.motorista_lat !== 'number' ||
          typeof viagem.motorista_lng !== 'number' ||
          posicaoMudouBastante(
            viagem.motorista_lat,
            viagem.motorista_lng,
            latitude,
            longitude,
            LIMIAR_LOCAL_GRAUS,
          )
        if (mudouLocal) {
          set({
            viagens: get().viagens.map((v) =>
              v.id === viagemId
                ? { ...v, motorista_lat: latitude, motorista_lng: longitude, updated_at: agoraIso() }
                : v,
            ),
          })
        }
        if (deveGravarPosicaoViagemNuvem(viagemId, latitude, longitude)) {
          void gravarPosicaoNuvem(viagemId, latitude, longitude)
          registrarEnvioPosicaoViagem(viagemId, latitude, longitude)
        }
        let atual = get().viagens.find((v) => v.id === viagemId)
        if (!atual) return
        let proximo = statusPeloGps(atual, latitude, longitude)
        if (!proximo || proximo === atual.status) return
        get().atualizarStatus(viagemId, proximo)
        atual = get().viagens.find((v) => v.id === viagemId)
        if (!atual) return
        proximo = statusPeloGps(atual, latitude, longitude)
        if (proximo && proximo !== atual.status) get().atualizarStatus(viagemId, proximo)
      },

      solicitarFinalizacao: (viagemId) => {
        const viagem = get().viagens.find((v) => v.id === viagemId)
        if (!viagem) return { ok: false, mensagem: 'Viagem não encontrada' }
        if (viagem.status === 'cancelada') return { ok: false, mensagem: 'Corrida cancelada' }
        if (viagem.status === 'viagem_finalizada') {
          return { ok: false, mensagem: 'Corrida já concluída' }
        }
        if (viagem.status !== 'viagem_em_andamento') {
          return { ok: false, mensagem: 'Só é possível finalizar corrida em andamento' }
        }
        return { ok: true, mensagem: 'Confirme novamente os dados para finalizar' }
      },

      confirmarFinalizacao: (viagemId, usuarioId, confirmado) => {
        if (!confirmado) {
          throw new Error('É necessária a segunda confirmação para finalizar')
        }
        const state = get()
        const viagem = state.viagens.find((v) => v.id === viagemId)
        if (!viagem) throw new Error('Viagem não encontrada')
        if (viagem.status === 'cancelada') throw new Error('Corrida cancelada')
        if (viagem.status === 'viagem_finalizada') throw new Error('Corrida já concluída')
        if (viagem.status !== 'viagem_em_andamento') {
          throw new Error('Só é possível finalizar corrida em andamento')
        }

        const agora = agoraIso()
        const atualizada: Viagem = {
          ...viagem,
          status: 'viagem_finalizada',
          finalizado_por: usuarioId,
          finalizado_em: agora,
          version: viagem.version + 1,
          updated_at: agora,
        }

        let comissoes = state.comissoes
        let motoristas = state.motoristas
        let veiculos = state.veiculos

        if (viagem.empresa_id) {
          comissoes = [
            {
              id: gerarId(),
              viagem_id: viagem.id,
              empresa_id: viagem.empresa_id,
              valor_viagem: viagem.preco_total,
              percentual: viagem.comissao_percentual,
              valor_plataforma: viagem.valor_plataforma,
              valor_empresa: viagem.valor_empresa,
              created_at: agora,
            },
            ...comissoes,
          ]
        }
        if (viagem.motorista_id) {
          motoristas = motoristas.map((m) =>
            m.id === viagem.motorista_id ? { ...m, status: 'disponivel', disponivel: true } : m,
          )
        }
        if (viagem.veiculo_id) {
          veiculos = veiculos.map((v) =>
            v.id === viagem.veiculo_id ? { ...v, status: 'disponivel' } : v,
          )
        }

        set({
          viagens: state.viagens.map((v) => (v.id === viagemId ? atualizada : v)),
          comissoes,
          motoristas,
          veiculos,
          auditLogs: [
            {
              id: gerarId(),
              acao: 'viagem_finalizada',
              usuario_id: usuarioId,
              entidade_tipo: 'viagem',
              entidade_id: viagemId,
              metadados: {
                empresa_id: viagem.empresa_id,
                motorista_id: viagem.motorista_id,
                confirmacao_dupla: true,
              },
              created_at: agora,
            },
            ...state.auditLogs,
          ],
        })

        registrarHistorico(
          set,
          get,
          viagemId,
          'viagem_em_andamento',
          'viagem_finalizada',
          usuarioId,
          'checagem_dupla',
        )

        notificar(
          set,
          get,
          viagem.cliente_id,
          'Viagem finalizada',
          `Atualização da viagem ${viagem.codigo}.`,
          'status',
          viagemId,
        )

        void gravarViagemNuvem(atualizada)
        const novaComissao = comissoes.find((c) => c.viagem_id === viagem.id && c.created_at === agora)
        if (novaComissao) void gravarComissaoNuvem(novaComissao)
        return atualizada
      },

      cancelarViagem: (viagemId, usuarioId, motivo) => {
        const state = get()
        const viagem = state.viagens.find((v) => v.id === viagemId)
        if (!viagem) throw new Error('Viagem não encontrada')
        if (viagem.status === 'viagem_finalizada' || viagem.status === 'cancelada') {
          throw new Error('Viagem não pode ser cancelada')
        }
        if (
          ['passageiro_embarcou', 'viagem_em_andamento'].includes(viagem.status)
        ) {
          throw new Error(
            'Não é possível cancelar depois do embarque. Fale com a empresa/suporte.',
          )
        }

        const agora = agoraIso()
        const pago = viagem.payment_status === 'paid'
        const atualizada: Viagem = {
          ...viagem,
          status: 'cancelada',
          cancelado_por: usuarioId,
          motivo_cancelamento: motivo,
          cancelado_em: agora,
          payment_status: pago ? 'refunded' : viagem.payment_status,
          version: viagem.version + 1,
          updated_at: agora,
        }

        set({
          viagens: state.viagens.map((v) => (v.id === viagemId ? atualizada : v)),
          pagamentos: state.pagamentos.map((p) =>
            p.booking_id === viagemId && pago
              ? { ...p, status: 'reembolsado', updated_at: agora }
              : p,
          ),
          motoristas: state.motoristas.map((m) =>
            m.id === viagem.motorista_id ? { ...m, status: 'disponivel', disponivel: true } : m,
          ),
          veiculos: state.veiculos.map((v) =>
            v.id === viagem.veiculo_id ? { ...v, status: 'disponivel' } : v,
          ),
        })

        registrarHistorico(set, get, viagemId, viagem.status, 'cancelada', usuarioId, motivo)
        void gravarViagemNuvem(atualizada)

        const texto = `Corrida ${viagem.codigo} cancelada: ${motivo}`
        if (viagem.motorista_id) {
          const m = get().motoristas.find((x) => x.id === viagem.motorista_id)
          if (m?.usuario_id) {
            notificar(set, get, m.usuario_id, 'Corrida cancelada', texto, 'status', viagemId)
          }
        }
        if (viagem.empresa_id) {
          const emp = get().empresas.find((e) => e.id === viagem.empresa_id)
          if (emp?.usuario_id) {
            notificar(set, get, emp.usuario_id, 'Corrida cancelada', texto, 'status', viagemId)
          }
        }
        return atualizada
      },

      criarAvaliacao: async (dados) => {
        const avaliacao: Avaliacao = {
          ...dados,
          id: gerarId(),
          created_at: agoraIso(),
        }
        set((s) => ({ avaliacoes: [avaliacao, ...s.avaliacoes] }))
        if (usarNuvemComoFonte()) {
          try {
            const remota = await gravarAvaliacaoNuvem(avaliacao)
            set((s) => ({
              avaliacoes: s.avaliacoes.map((a) => (a.id === avaliacao.id ? remota : a)),
            }))
            return remota
          } catch (err) {
            set((s) => ({
              avaliacoes: s.avaliacoes.filter((a) => a.id !== avaliacao.id),
            }))
            throw err instanceof Error
              ? err
              : new Error('Não foi possível salvar a avaliação no Supabase.')
          }
        }
        void gravarAvaliacaoNuvem(avaliacao).catch(() => undefined)
        return avaliacao
      },

      marcarNotificacaoLida: (id) => {
        set((s) => ({
          notificacoes: s.notificacoes.map((n) => (n.id === id ? { ...n, lida: true } : n)),
        }))
        void marcarNotificacaoLidaNuvem(id)
      },

      limparNotificacoesExpiradas: (usuarioId) => {
        if (!usuarioId) return
        // Com corrida ativa, espera terminar para não apagar o histórico da viagem.
        if (usuarioTemCorridaAtiva(get, usuarioId)) return
        const expiradas = get().notificacoes.filter(
          (n) => n.usuario_id === usuarioId && notificacaoExpirada(n.created_at),
        )
        if (expiradas.length === 0) return
        const ids = new Set(expiradas.map((n) => n.id))
        set({
          notificacoes: get().notificacoes.filter((n) => !ids.has(n.id)),
        })
        void apagarNotificacoesNuvem([...ids])
      },

      aplicarNotificacaoNuvem: (item) => {
        if (
          notificacaoExpirada(item.created_at) &&
          !usuarioTemCorridaAtiva(get, item.usuario_id)
        ) {
          void apagarNotificacoesNuvem([item.id])
          return
        }
        const lista = get().notificacoes
        const chave = chaveNotificacao(item)
        const indice = lista.findIndex(
          (n) => n.id === item.id || chaveNotificacao(n) === chave,
        )
        if (indice >= 0) {
          const atual = lista[indice]
          const mesclada: Notificacao = {
            ...atual,
            ...item,
            lida: atual.lida || item.lida,
          }
          set({
            notificacoes: lista.map((n, i) => (i === indice ? mesclada : n)),
          })
          return
        }
        set({ notificacoes: deduplicarNotificacoes([item, ...lista]) })
      },

      registrarAudit: (acao, usuarioId, entidadeTipo, entidadeId, metadados) => {
        set((s) => ({
          auditLogs: [
            {
              id: gerarId(),
              acao,
              usuario_id: usuarioId,
              entidade_tipo: entidadeTipo,
              entidade_id: entidadeId,
              metadados,
              created_at: agoraIso(),
            },
            ...s.auditLogs,
          ],
        }))
      },

      atualizarConfiguracao: (chave, valor) => {
        const agora = agoraIso()
        set((s) => {
          const existe = s.configuracoes.some((c) => c.chave === chave)
          if (existe) {
            return {
              configuracoes: s.configuracoes.map((c) =>
                c.chave === chave ? { ...c, valor, updated_at: agora } : c,
              ),
            }
          }
          return {
            configuracoes: [
              ...s.configuracoes,
              {
                id: gerarId(),
                chave,
                valor,
                descricao: chave,
                updated_at: agora,
              },
            ],
          }
        })
        if (CHAVES_CONFIG_NUVEM.has(chave)) {
          const atual = get().configuracoes.find((c) => c.chave === chave)
          void gravarConfiguracaoNuvem({
            id: atual?.id,
            chave,
            valor,
            descricao: atual?.descricao ?? chave,
            updated_at: agora,
          }).catch(() => undefined)
        }
      },

      atualizarRegraPreco: (id, patch) => {
        const agora = agoraIso()
        set((s) => ({
          regrasPreco: s.regrasPreco.map((r) =>
            r.id === id ? { ...r, ...patch, updated_at: agora } : r,
          ),
        }))
        const atualizada = get().regrasPreco.find((r) => r.id === id)
        if (atualizada) void gravarRegraPrecoNuvem(atualizada).catch(() => undefined)
      },

      salvarCategoria: (cat) => {
        const agora = agoraIso()
        if (cat.id) {
          const atualizada = {
            ...(get().categorias.find((c) => c.id === cat.id) as CategoriaVeiculo),
            ...cat,
            updated_at: agora,
          }
          set((s) => ({
            categorias: s.categorias.map((c) => (c.id === cat.id ? atualizada : c)),
          }))
          void gravarCategoriaNuvem(atualizada).catch(() => undefined)
          return atualizada
        }
        const nova: CategoriaVeiculo = {
          id: gerarId(),
          nome: cat.nome,
          slug: cat.nome.toLowerCase().replace(/\s+/g, '-'),
          descricao: cat.descricao,
          capacidade_min: cat.capacidade_min ?? 1,
          capacidade_max: cat.capacidade_max ?? 4,
          adicional_preco: cat.adicional_preco ?? 0,
          ativo: cat.ativo ?? true,
          ordem: cat.ordem ?? get().categorias.length + 1,
          created_at: agora,
          updated_at: agora,
        }
        set((s) => ({ categorias: [...s.categorias, nova] }))
        void gravarCategoriaNuvem(nova).catch(() => undefined)
        return nova
      },

      salvarEmpresa: (patch) => {
        const atual = get().empresas.find((e) => e.id === patch.id)
        if (!atual) throw new Error('Empresa não encontrada')
        const gravarRaio = patch.raio_atendimento_km !== undefined
        if (gravarRaio) {
          const usuario = get().obterUsuario()
          if (usuario?.tipo !== 'admin' || !usuario.ativo) {
            throw new Error('Apenas administradores podem alterar o raio de atendimento.')
          }
        }
        const atualizada = { ...atual, ...patch, updated_at: agoraIso() }
        set((s) => ({
          empresas: s.empresas.map((e) => (e.id === patch.id ? atualizada : e)),
        }))
        void gravarEmpresaNuvem(atualizada, gravarRaio).catch(() => undefined)
        return atualizada
      },

      definirPlanoEmpresa: (empresaId, plano, valorMensalidade) => {
        const atual = get().empresas.find((e) => e.id === empresaId)
        if (!atual) throw new Error('Empresa não encontrada')
        const agora = agoraIso()
        const valor =
          valorMensalidade != null && Number.isFinite(valorMensalidade)
            ? Number(valorMensalidade)
            : atual.valor_mensalidade
        const atualizada: Empresa = {
          ...atual,
          plano_acesso: plano,
          valor_mensalidade: valor,
          updated_at: agora,
        }
        set((s) => ({
          empresas: s.empresas.map((e) => (e.id === empresaId ? atualizada : e)),
          planosAcessoEmpresas: {
            ...s.planosAcessoEmpresas,
            [empresaId]: {
              plano_acesso: plano,
              valor_mensalidade: valor,
              updated_at: agora,
            },
          },
        }))
        void gravarEmpresaNuvem(atualizada).catch(() => undefined)
        return atualizada
      },

      marcarMensalidade: (empresaId, competencia, status, valor) => {
        const agora = agoraIso()
        const existente = get().mensalidades.find(
          (item) => item.empresa_id === empresaId && item.competencia === competencia,
        )
        const empresa = get().empresas.find((item) => item.id === empresaId)
        const valorFinal =
          valor != null && Number.isFinite(valor)
            ? Number(valor)
            : existente?.valor ??
              (empresa?.valor_mensalidade != null
                ? Number(empresa.valor_mensalidade)
                : Number(
                    get().configuracoes.find((c) => c.chave === 'mensalidade_padrao')?.valor ??
                      1500,
                  ))
        const registro: MensalidadeEmpresa = {
          id: existente?.id ?? gerarId(),
          empresa_id: empresaId,
          competencia,
          valor: valorFinal,
          status,
          pago_em: status === 'pago' ? agora : undefined,
          observacao: existente?.observacao,
          created_at: existente?.created_at ?? agora,
          updated_at: agora,
        }
        set((s) => ({
          mensalidades: existente
            ? s.mensalidades.map((item) => (item.id === existente.id ? registro : item))
            : [registro, ...s.mensalidades],
        }))
        return registro
      },

      aplicarComissaoTodasEmpresas: (percentual) => {
        const pct = Math.min(100, Math.max(0, Number(percentual) || 0))
        const agora = agoraIso()
        set((s) => ({
          empresas: s.empresas.map((e) => ({
            ...e,
            comissao_percentual: pct,
            updated_at: agora,
          })),
        }))
        void gravarEmpresasNuvem(get().empresas).catch(() => undefined)
      },

      criarEmpresa: (empresa, senhaAcesso) => {
        const state = get()
        if (state.empresas.some((e) => e.id === empresa.id || e.cnpj === empresa.cnpj)) {
          return empresa
        }
        const agora = agoraIso()
        const perfil: Perfil = {
          id: empresa.usuario_id,
          email: empresa.email,
          nome: `Gestor ${empresa.nome_comercial}`,
          telefone: empresa.telefone,
          tipo: 'empresa',
          ativo: true,
          created_at: agora,
          updated_at: agora,
        }
        const jaTemPerfil = state.perfis.some((p) => p.id === perfil.id || p.email === perfil.email)
        const comissaoPadrao =
          empresa.comissao_percentual ?? lerComissaoPadrao(state.configuracoes)
        const empresaNova = { ...empresa, comissao_percentual: comissaoPadrao }
        set({
          empresas: [empresaNova, ...state.empresas],
          perfis: jaTemPerfil ? state.perfis : [...state.perfis, perfil],
          senhas: senhaAcesso
            ? { ...state.senhas, [empresa.email]: senhaAcesso }
            : state.senhas,
        })
        return empresaNova
      },

      salvarMotorista: async (dados) => {
        const agora = agoraIso()
        if (dados.id) {
          const atual = get().motoristas.find((m) => m.id === dados.id)!
          const patch = { ...dados }
          delete patch.email
          delete patch.senha
          const atualizada = { ...atual, ...patch, updated_at: agora }
          set((s) => ({
            motoristas: s.motoristas.map((m) => (m.id === dados.id ? atualizada : m)),
          }))
          if (usarNuvemComoFonte()) {
            try {
              const remota = await atualizarMotoristaNuvem(atualizada)
              set((s) => ({
                motoristas: s.motoristas.map((m) => (m.id === remota.id ? remota : m)),
              }))
              return remota
            } catch (err) {
              set((s) => ({
                motoristas: s.motoristas.map((m) => (m.id === dados.id ? atual : m)),
              }))
              throw err instanceof Error
                ? err
                : new Error('Não foi possível atualizar o motorista no Supabase.')
            }
          }
          void atualizarMotoristaNuvem(atualizada).catch(() => undefined)
          return atualizada
        }

        const email = dados.email?.trim().toLowerCase()
        const senha = dados.senha?.trim()
        if (!email) throw new Error('Informe o e-mail de acesso do motorista')
        if (!senha || senha.length < 6) {
          throw new Error('A senha precisa ter pelo menos 6 caracteres')
        }

        const state = get()
        if (state.perfis.some((p) => p.email.toLowerCase() === email)) {
          throw new Error('E-mail já cadastrado')
        }

        if (usarNuvemComoFonte()) {
          const remoto = await criarMotoristaNoSupabase({
            empresa_id: dados.empresa_id,
            nome: dados.nome,
            email,
            senha,
            telefone: dados.telefone,
            cnh: dados.cnh,
            categoria_cnh: dados.categoria_cnh ?? 'B',
            experiencia_anos: dados.experiencia_anos ?? 0,
            eh_categoria_shield: Boolean(dados.eh_categoria_shield),
            foto_url: dados.foto_url,
          })
          const perfil: Perfil = {
            id: remoto.usuario_id ?? gerarId(),
            email,
            nome: dados.nome,
            telefone: dados.telefone,
            tipo: 'motorista',
            ativo: true,
            created_at: remoto.created_at ?? agora,
            updated_at: remoto.updated_at ?? agora,
          }
          set((s) => ({
            motoristas: [...s.motoristas.filter((m) => m.id !== remoto.id), remoto],
            perfis: s.perfis.some((p) => p.id === perfil.id || p.email === email)
              ? s.perfis
              : [...s.perfis, perfil],
            senhas: { ...s.senhas, [email]: senha },
          }))
          return remoto
        }

        const usuarioId = dados.usuario_id ?? gerarId()
        const perfil: Perfil = {
          id: usuarioId,
          email,
          nome: dados.nome,
          telefone: dados.telefone,
          tipo: 'motorista',
          ativo: true,
          created_at: agora,
          updated_at: agora,
        }
        const novo: Motorista = {
          id: gerarId(),
          empresa_id: dados.empresa_id,
          usuario_id: usuarioId,
          nome: dados.nome,
          telefone: dados.telefone,
          cnh: dados.cnh,
          categoria_cnh: dados.categoria_cnh ?? 'B',
          experiencia_anos: dados.experiencia_anos ?? 0,
          eh_categoria_shield: Boolean(dados.eh_categoria_shield),
          status: 'disponivel',
          disponivel: true,
          avaliacao_media: 5,
          foto_url: dados.foto_url,
          created_at: agora,
          updated_at: agora,
        }
        set((s) => ({
          motoristas: [...s.motoristas, novo],
          perfis: [...s.perfis, perfil],
          senhas: { ...s.senhas, [email]: senha },
        }))
        return novo
      },

      salvarVeiculo: async (dados) => {
        const agora = agoraIso()
        if (dados.id) {
          const atual = get().veiculos.find((v) => v.id === dados.id)!
          const atualizada = { ...atual, ...dados, updated_at: agora }
          set((s) => ({
            veiculos: s.veiculos.map((v) => (v.id === dados.id ? atualizada : v)),
          }))
          if (usarNuvemComoFonte()) {
            try {
              await gravarVeiculoNuvem(atualizada)
            } catch (err) {
              set((s) => ({
                veiculos: s.veiculos.map((v) => (v.id === dados.id ? atual : v)),
              }))
              throw err instanceof Error
                ? err
                : new Error('Não foi possível salvar o veículo no Supabase.')
            }
          } else {
            void gravarVeiculoNuvem(atualizada).catch(() => undefined)
          }
          return atualizada
        }
        const novo: Veiculo = {
          id: gerarId(),
          empresa_id: dados.empresa_id,
          marca: dados.marca,
          modelo: dados.modelo,
          ano: dados.ano ?? new Date().getFullYear(),
          categoria_id: dados.categoria_id,
          capacidade: dados.capacidade ?? 4,
          ar_condicionado: dados.ar_condicionado ?? true,
          bagageiro: dados.bagageiro ?? true,
          fotos: dados.fotos ?? [],
          placa: dados.placa,
          motorista_fixo_id: dados.motorista_fixo_id,
          status: dados.status ?? 'disponivel',
          created_at: agora,
          updated_at: agora,
        }
        set((s) => ({ veiculos: [...s.veiculos, novo] }))
        if (usarNuvemComoFonte()) {
          try {
            await gravarVeiculoNuvem(novo)
          } catch (err) {
            set((s) => ({
              veiculos: s.veiculos.filter((v) => v.id !== novo.id),
            }))
            throw err instanceof Error
              ? err
              : new Error('Não foi possível salvar o veículo no Supabase.')
          }
        } else {
          void gravarVeiculoNuvem(novo).catch(() => undefined)
        }
        return novo
      },

      excluirVeiculo: (id) => {
        const state = get()
        const emViagem = state.viagens.some(
          (viagem) =>
            viagem.veiculo_id === id &&
            viagem.status !== 'viagem_finalizada' &&
            viagem.status !== 'cancelada' &&
            viagem.status !== 'expired',
        )
        if (emViagem) {
          throw new Error('Este veículo está em uma viagem. Encerre a corrida antes de excluir.')
        }
        set({
          veiculos: state.veiculos.filter((veiculo) => veiculo.id !== id),
          agendamentosVeiculo: (state.agendamentosVeiculo ?? []).filter((item) => item.veiculo_id !== id),
          veiculosExcluidos: state.veiculosExcluidos.includes(id)
            ? state.veiculosExcluidos
            : [...state.veiculosExcluidos, id],
        })
        void apagarVeiculoNuvem(id).catch(() => undefined)
      },

      atualizarAvatarCliente: (usuarioId, avatarUrl) => {
        const agora = agoraIso()
        set((state) => ({
          perfis: state.perfis.map((perfil) =>
            perfil.id === usuarioId
              ? {
                  ...perfil,
                  avatar_url: avatarUrl?.trim() ? avatarUrl : undefined,
                  updated_at: agora,
                }
              : perfil,
          ),
        }))
      },

      substituirViagensNuvem: (viagens) => {
        set({ viagens: viagens.map(normalizarViagem) })
      },

      substituirOfertasNuvem: (ofertas) => {
        set({ atribuicoes: deduplicarAtribuicoes(ofertas) })
      },

      aplicarViagemNuvem: (viagem, silencioso = false) => {
        const atual = get().viagens.find((v) => v.id === viagem.id)
        const fundida = viagem.canal_reserva === 'direta' ? (atual && atual.version > viagem.version ? atual : viagem) : fundirViagemNuvem(atual, viagem)
        const statusMudou = !atual || atual.status !== fundida.status
        const pagouAgora =
          fundida.payment_status === 'paid' && atual?.payment_status !== 'paid'
        if (viagem.canal_reserva !== 'direta' && atual && nuvemEstaAtrasada(atual, viagem)) {
          void gravarViagemNuvem(fundida)
        }

        set({
          viagens: atual
            ? get().viagens.map((v) => (v.id === viagem.id ? fundida : v))
            : [fundida, ...get().viagens],
        })

        if (pagouAgora) {
          avisarClientePagamentoConfirmado(set, get, fundida)
        }

        if (!statusMudou || !atual) return
        const sessao = get().sessaoId
        if (!sessao) return

        const avisos: Partial<Record<StatusViagem, string>> = {
          empresa_confirmada: 'Empresa confirmada',
          motorista_atribuido: 'Motorista atribuído',
          motorista_a_caminho: 'Motorista está a caminho',
          motorista_chegou: 'Motorista chegou',
          passageiro_embarcou: 'Passageiro embarcou',
          viagem_em_andamento: 'Viagem iniciada',
          viagem_finalizada: 'Viagem finalizada',
          cancelada: 'Viagem cancelada',
        }
        const titulo = avisos[fundida.status]
        if (titulo && sessao === fundida.cliente_id) {
          notificar(
            set,
            get,
            sessao,
            titulo,
            `Atualização da viagem ${fundida.codigo}.`,
            'status',
            fundida.id,
            silencioso,
          )
        }

        const motorista = get().motoristas.find((m) => m.id === fundida.motorista_id)
        if (fundida.status === 'motorista_atribuido' && motorista?.usuario_id === sessao) {
          notificar(
            set,
            get,
            sessao,
            'Nova viagem atribuída',
            `${viagem.codigo}: ${viagem.origem} → ${viagem.destino}`,
            'atribuicao',
            viagem.id,
            silencioso,
          )
        }
      },

      aplicarOfertaNuvem: (oferta, silencioso = false) => {
        const lista = get().atribuicoes
        const indice = lista.findIndex(
          (a) =>
            a.id === oferta.id ||
            (a.viagem_id === oferta.viagem_id && a.empresa_id === oferta.empresa_id),
        )
        const jaExistia = indice >= 0
        const mesclada = jaExistia ? { ...lista[indice], ...oferta } : oferta
        const semDuplicata = lista.filter(
          (a, i) =>
            i !== indice &&
            a.id !== oferta.id &&
            !(a.viagem_id === oferta.viagem_id && a.empresa_id === oferta.empresa_id),
        )
        set({
          atribuicoes: deduplicarAtribuicoes([mesclada, ...semDuplicata]),
        })
        if (jaExistia || oferta.motivo === 'reserva_direta') return
        const empresa = get().empresas.find((e) => e.id === oferta.empresa_id)
        const sessao = get().sessaoId
        if (!empresa || empresa.usuario_id !== sessao || oferta.status !== 'oferecida') return
        const viagem = get().viagens.find((v) => v.id === oferta.viagem_id)
        notificar(
          set,
          get,
          sessao,
          'Nova solicitação recebida',
          viagem
            ? `Corrida ${viagem.codigo}: ${viagem.origem} → ${viagem.destino}`
            : 'Uma nova corrida foi oferecida à sua empresa.',
          'nova_solicitacao',
          oferta.viagem_id,
          silencioso,
        )
      },

      obterEmpresaDoUsuario: (usuarioId) =>
        get().empresas.find((e) => e.usuario_id === usuarioId || (usuarioId === get().sessaoId && e.id === get().empresaDaSessaoId)),

      obterMotoristaDoUsuario: (usuarioId) =>
        get().motoristas.find((m) => m.usuario_id === usuarioId),

      iniciarTurno: (motoristaId) => {
        const motorista = get().motoristas.find((m) => m.id === motoristaId)
        if (!motorista) return
        const aberto = get().turnos.find((t) => t.motorista_id === motoristaId && t.online)
        if (aberto) return
        const emServico = get().viagens.find(
          (v) =>
            v.motorista_id === motoristaId &&
            [
              'motorista_atribuido',
              'motorista_a_caminho',
              'motorista_chegou',
              'passageiro_embarcou',
              'viagem_em_andamento',
            ].includes(v.status),
        )
        const emUso = new Set(
          get()
            .turnos.filter((turno) => turno.online && turno.veiculo_id)
            .map((turno) => turno.veiculo_id),
        )
        const veiculo =
          (emServico?.veiculo_id &&
            get().veiculos.find((v) => v.id === emServico.veiculo_id)) ||
          get().veiculos.find((v) => v.empresa_id === motorista.empresa_id && !emUso.has(v.id)) ||
          get().veiculos.find((v) => v.empresa_id === motorista.empresa_id)
        const latitude =
          typeof emServico?.motorista_lat === 'number' ? emServico.motorista_lat : undefined
        const longitude =
          typeof emServico?.motorista_lng === 'number' ? emServico.motorista_lng : undefined
        set({
          turnos: [
            ...get().turnos,
            {
              id: gerarId(),
              motorista_id: motoristaId,
              empresa_id: motorista.empresa_id,
              veiculo_id: veiculo?.id,
              inicio: agoraIso(),
              online: true,
              latitude,
              longitude,
            },
          ],
        })
        const iniciado = get().turnos.find((t) => t.motorista_id === motoristaId && t.online)
        if (iniciado) void gravarTurnoNuvem(iniciado)
      },

      encerrarTurno: (motoristaId) => {
        const fim = agoraIso()
        const turnos = get().turnos.map((t) =>
          t.motorista_id === motoristaId && t.online
            ? { ...t, id: t.id || gerarId(), online: false, fim }
            : t,
        )
        set({ turnos })
        for (const turno of turnos) {
          if (turno.motorista_id === motoristaId && turno.fim === fim) void gravarTurnoNuvem(turno)
        }
      },

      atualizarPosicaoTurno: (motoristaId, latitude, longitude) => {
        const turno = get().turnos.find((t) => t.motorista_id === motoristaId && t.online)
        if (!turno) return
        const mudouLocal =
          typeof turno.latitude !== 'number' ||
          typeof turno.longitude !== 'number' ||
          posicaoMudouBastante(
            turno.latitude,
            turno.longitude,
            latitude,
            longitude,
            LIMIAR_LOCAL_GRAUS,
          )
        const emCorrida = get().viagens.some(
          (v) => v.motorista_id === motoristaId && statusExigeGpsCorrida(v.status),
        )
        const enviarNuvem = deveGravarPosicaoTurnoNuvem(
          motoristaId,
          latitude,
          longitude,
          emCorrida,
        )
        if (!mudouLocal && !enviarNuvem) return
        const atualizado = { ...turno, id: turno.id || gerarId(), latitude, longitude }
        if (mudouLocal || enviarNuvem) {
          set({
            turnos: get().turnos.map((t) =>
              t.motorista_id === motoristaId && t.online ? atualizado : t,
            ),
          })
        }
        if (enviarNuvem) {
          void gravarTurnoNuvem(atualizado)
          registrarEnvioPosicaoTurno(motoristaId, latitude, longitude)
        }
      },

      enviarMensagemEmpresa: ({ empresaId, motoristaId, autor, texto }) => {
        const limpo = texto.trim()
        if (!limpo) return
        const mensagem: MensagemEmpresa = {
          id: gerarId(),
          empresa_id: empresaId,
          motorista_id: motoristaId,
          autor,
          texto: limpo,
          created_at: agoraIso(),
        }
        set({ mensagensEmpresa: [...get().mensagensEmpresa, mensagem] })
        void gravarMensagemNuvem(mensagem)
        // Destinatário recebe alerta no aparelho dele via realtime (aplicarMensagemNuvem).
      },

      agendarServicoVeiculo: ({ veiculoId, empresaId, tipo, data, horario, observacao, motoristaId }) => {
        const dia = data.trim()
        const hora = horario.trim()
        if (!dia || !hora) return
        const nota = observacao?.trim()
        const agendamento: AgendamentoVeiculo = {
          id: gerarId(),
          veiculo_id: veiculoId,
          empresa_id: empresaId,
          motorista_id: motoristaId,
          tipo,
          data: dia,
          horario: hora,
          observacao: nota || undefined,
          created_at: agoraIso(),
        }
        set({ agendamentosVeiculo: [...(get().agendamentosVeiculo ?? []), agendamento] })
        void gravarAgendamentoNuvem(agendamento)
        if (motoristaId) {
          const motorista = get().motoristas.find((m) => m.id === motoristaId)
          const empresa = get().empresas.find((e) => e.id === empresaId)
          const veiculo = get().veiculos.find((v) => v.id === veiculoId)
          if (empresa?.usuario_id) {
            const servico = tipo === 'mecanica' ? 'mecânica' : 'lava-jato'
            const carro = veiculo ? `${veiculo.marca} ${veiculo.modelo}` : 'veículo'
            notificar(
              set,
              get,
              empresa.usuario_id,
              'Serviço agendado',
              `${motorista?.nome ?? 'Motorista'} agendou ${servico} · ${carro} · ${dia} ${hora.slice(0, 5)}`,
              'sistema',
              agendamento.id,
            )
          }
        }
      },

      removerAgendamentoVeiculo: (id) => {
        set({
          agendamentosVeiculo: (get().agendamentosVeiculo ?? []).filter((item) => item.id !== id),
        })
        void apagarAgendamentoNuvem(id)
      },

      aplicarMensagemNuvem: (mensagem, silencioso = false) => {
        if (get().mensagensEmpresa.some((item) => item.id === mensagem.id)) return
        set({ mensagensEmpresa: [...get().mensagensEmpresa, mensagem] })
        if (silencioso) return
        const sessao = get().sessaoId
        if (!sessao) return
        const motorista = get().motoristas.find((m) => m.id === mensagem.motorista_id)
        const empresa = get().empresas.find((e) => e.id === mensagem.empresa_id)
        const souMotoristaDestino =
          mensagem.autor === 'empresa' &&
          get().obterMotoristaDoUsuario(sessao)?.id === mensagem.motorista_id
        const souEmpresaDestino =
          mensagem.autor === 'motorista' &&
          get().obterEmpresaDoUsuario(sessao)?.id === mensagem.empresa_id
        // Só alerta quem recebeu (empresa → motorista ou o contrário).
        if (!souMotoristaDestino && !souEmpresaDestino) return
        const remetente =
          mensagem.autor === 'motorista'
            ? motorista?.nome ?? 'Motorista'
            : empresa?.nome_comercial ?? 'Empresa'
        notificar(
          set,
          get,
          sessao,
          'Nova mensagem no chat',
          `${remetente}: ${mensagem.texto}`,
          'mensagem',
          mensagem.id,
        )
      },

      aplicarTurnoNuvem: (turno) => {
        const lista = get().turnos
        const indice = lista.findIndex(
          (item) => item.id === turno.id || (item.motorista_id === turno.motorista_id && item.inicio === turno.inicio),
        )
        if (indice < 0) {
          set({ turnos: [...lista, turno] })
          return
        }
        const copia = [...lista]
        copia[indice] = { ...copia[indice], ...turno }
        set({ turnos: copia })
      },

      aplicarAgendamentoNuvem: (item, silencioso = false) => {
        const lista = get().agendamentosVeiculo ?? []
        const existe = lista.some((atual) => atual.id === item.id)
        set({
          agendamentosVeiculo: existe
            ? lista.map((atual) => (atual.id === item.id ? item : atual))
            : [...lista, item],
        })
        if (silencioso || existe || !item.motorista_id) return
        const empresa = get().empresas.find((e) => e.id === item.empresa_id)
        const sessao = get().sessaoId
        if (!empresa?.usuario_id || empresa.usuario_id !== sessao) return
        const motorista = get().motoristas.find((m) => m.id === item.motorista_id)
        const veiculo = get().veiculos.find((v) => v.id === item.veiculo_id)
        const servico = item.tipo === 'mecanica' ? 'mecânica' : 'lava-jato'
        const carro = veiculo ? `${veiculo.marca} ${veiculo.modelo}` : 'veículo'
        notificar(
          set,
          get,
          empresa.usuario_id,
          'Serviço agendado',
          `${motorista?.nome ?? 'Motorista'} agendou ${servico} · ${carro} · ${item.data} ${item.horario.slice(0, 5)}`,
          'sistema',
          item.id,
        )
      },

      removerAgendamentoNuvem: (id) => {
        set({
          agendamentosVeiculo: (get().agendamentosVeiculo ?? []).filter((item) => item.id !== id),
        })
      },

      aplicarHistoricoNuvem: (item) => {
        const lista = get().historicos
        if (lista.some((atual) => atual.id === item.id || chaveHistorico(atual) === chaveHistorico(item))) {
          return
        }
        set({ historicos: deduplicarHistoricos([item, ...lista]) })
      },

      limparDuplicatasNuvem: () => {
        const state = get()
        set({
          atribuicoes: deduplicarAtribuicoes(state.atribuicoes),
          historicos: deduplicarHistoricos(state.historicos),
          notificacoes: deduplicarNotificacoes(state.notificacoes),
        })
      },

      aplicarPerfisNuvem: (perfis) => {
        if (!perfis.length) return
        set((state) => {
          const mapa = new Map(state.perfis.map((p) => [p.id, p]))
          for (const remoto of perfis) {
            const local = mapa.get(remoto.id)
            mapa.set(remoto.id, local ? { ...local, ...remoto } : remoto)
          }
          return { perfis: [...mapa.values()] }
        })
      },

      substituirClientesNuvem: (clientes) => {
        set((state) => {
          const outros = state.perfis.filter((p) => p.tipo !== 'cliente')
          const mapa = new Map<string, Perfil>()
          for (const remoto of clientes) {
            if (remoto.tipo !== 'cliente') continue
            mapa.set(remoto.id, remoto)
          }
          return { perfis: [...outros, ...mapa.values()] }
        })
      },

      removerUsuarioLocal: (usuarioId) => {
        if (!usuarioId) return
        set((state) => {
          const idsViagem = new Set(
            state.viagens.filter((v) => v.cliente_id === usuarioId).map((v) => v.id),
          )
          const empresasDoUsuario = new Set(
            state.empresas.filter((e) => e.usuario_id === usuarioId).map((e) => e.id),
          )
          return {
            perfis: state.perfis.filter((p) => p.id !== usuarioId),
            viagens: state.viagens.filter((v) => v.cliente_id !== usuarioId),
            historicos: state.historicos.filter((h) => !idsViagem.has(h.viagem_id)),
            atribuicoes: state.atribuicoes.filter((a) => !idsViagem.has(a.viagem_id)),
            pagamentos: state.pagamentos.filter((p) => !idsViagem.has(p.booking_id)),
            comissoes: state.comissoes.filter((c) => !idsViagem.has(c.viagem_id)),
            avaliacoes: state.avaliacoes.filter(
              (a) => a.cliente_id !== usuarioId && !idsViagem.has(a.viagem_id),
            ),
            notificacoes: state.notificacoes.filter((n) => n.usuario_id !== usuarioId),
            empresas: state.empresas.filter((e) => e.usuario_id !== usuarioId),
            motoristas: state.motoristas.map((m) =>
              m.usuario_id === usuarioId ? { ...m, usuario_id: undefined } : m,
            ).filter((m) => !empresasDoUsuario.has(m.empresa_id)),
            veiculos: state.veiculos.filter((v) => !empresasDoUsuario.has(v.empresa_id)),
          }
        })
      },

      removerEmpresaLocal: (empresaId) => {
        if (!empresaId) return
        set((state) => {
          const empresa = state.empresas.find((e) => e.id === empresaId)
          const usuarioId = empresa?.usuario_id
          const idsMotorista = new Set(
            state.motoristas.filter((m) => m.empresa_id === empresaId).map((m) => m.id),
          )
          return {
            empresas: state.empresas.filter((e) => e.id !== empresaId),
            motoristas: state.motoristas.filter((m) => m.empresa_id !== empresaId),
            veiculos: state.veiculos.filter((v) => v.empresa_id !== empresaId),
            atribuicoes: state.atribuicoes.filter((a) => a.empresa_id !== empresaId),
            comissoes: state.comissoes.filter((c) => c.empresa_id !== empresaId),
            mensalidades: state.mensalidades.filter((m) => m.empresa_id !== empresaId),
            planosAcessoEmpresas: Object.fromEntries(
              Object.entries(state.planosAcessoEmpresas).filter(([id]) => id !== empresaId),
            ),
            turnos: state.turnos.filter((t) => t.empresa_id !== empresaId),
            mensagensEmpresa: state.mensagensEmpresa.filter((m) => m.empresa_id !== empresaId),
            agendamentosVeiculo: state.agendamentosVeiculo.filter((a) => a.empresa_id !== empresaId),
            viagens: state.viagens.map((v) =>
              v.empresa_id === empresaId
                ? {
                    ...v,
                    empresa_id: undefined,
                    motorista_id: undefined,
                    veiculo_id: undefined,
                  }
                : v,
            ),
            avaliacoes: state.avaliacoes.filter(
              (a) =>
                a.empresa_id !== empresaId &&
                !(a.motorista_id && idsMotorista.has(a.motorista_id)),
            ),
            perfis: usuarioId
              ? state.perfis.filter((p) => p.id !== usuarioId)
              : state.perfis,
            notificacoes: usuarioId
              ? state.notificacoes.filter((n) => n.usuario_id !== usuarioId)
              : state.notificacoes,
          }
        })
      },

      aplicarMotoristasNuvem: (motoristas, opcoes) => {
        if (!motoristas.length && !opcoes?.substituirTodos && !opcoes?.substituirEmpresaId) {
          return
        }
        set((state) => {
          if (usarNuvemComoFonte() && opcoes?.substituirTodos) {
            return { motoristas }
          }
          if (usarNuvemComoFonte() && opcoes?.substituirEmpresaId) {
            const empresaId = opcoes.substituirEmpresaId
            return {
              motoristas: [
                ...state.motoristas.filter((m) => m.empresa_id !== empresaId),
                ...motoristas,
              ],
            }
          }
          const mapa = new Map(state.motoristas.map((m) => [m.id, m]))
          for (const remoto of motoristas) {
            const local = mapa.get(remoto.id)
            mapa.set(remoto.id, local ? { ...local, ...remoto } : remoto)
          }
          return { motoristas: [...mapa.values()] }
        })
      },

      substituirCatalogoFotosVeiculo: (fotos) => {
        set({ fotosCatalogoVeiculo: fundirCatalogoComFrota(fotos) })
      },

      adicionarFotoCatalogoVeiculo: (foto) => {
        set((state) => ({
          fotosCatalogoVeiculo: fundirCatalogoComFrota([
            foto,
            ...state.fotosCatalogoVeiculo.filter((item) => item.id !== foto.id),
          ]),
        }))
      },

      removerFotoCatalogoVeiculoLocal: (id) => {
        set((state) => ({
          fotosCatalogoVeiculo: state.fotosCatalogoVeiculo.filter((item) => item.id !== id),
        }))
      },

      aplicarVeiculosNuvem: (remotos) => {
        if (!remotos.length) return
        set((state) => {
          const excluidos = new Set(state.veiculosExcluidos)
          if (usarNuvemComoFonte()) {
            return {
              veiculos: remotos
                .filter((item) => !excluidos.has(item.id))
                .map((veiculo) => ({
                  ...veiculo,
                  categoria_id: alinharCategoriaIdVeiculo(veiculo.categoria_id, state.categorias),
                })),
            }
          }
          const mapa = new Map(
            state.veiculos.filter((item) => !excluidos.has(item.id)).map((item) => [item.id, item]),
          )
          for (const remoto of remotos) {
            if (excluidos.has(remoto.id)) continue
            const alinhado = {
              ...remoto,
              categoria_id: alinharCategoriaIdVeiculo(remoto.categoria_id, state.categorias),
            }
            const local = mapa.get(remoto.id)
            mapa.set(remoto.id, local ? { ...local, ...alinhado } : alinhado)
          }
          return {
            veiculos: [...mapa.values()].map((veiculo) => ({
              ...veiculo,
              categoria_id: alinharCategoriaIdVeiculo(veiculo.categoria_id, state.categorias),
            })),
          }
        })
      },

      aplicarCategoriasNuvem: (remotos) => {
        if (!remotos.length) return
        set((state) => {
          const porSlugRemoto = new Map(remotos.map((item) => [item.slug, item]))
          const mapaIds = new Map<string, string>()
          for (const local of state.categorias) {
            const remoto = porSlugRemoto.get(local.slug)
            if (remoto && remoto.id !== local.id) mapaIds.set(local.id, remoto.id)
          }

          const porSlugLocal = new Map(state.categorias.map((item) => [item.slug, item]))
          const mescladas = [
            ...remotos.map((remoto) => {
              const local = porSlugLocal.get(remoto.slug)
              return local ? { ...local, ...remoto } : remoto
            }),
            ...state.categorias.filter((local) => !porSlugRemoto.has(local.slug)),
          ]

          const trocar = (id: string | undefined) =>
            id && mapaIds.has(id) ? (mapaIds.get(id) as string) : id

          return {
            categorias: mescladas,
            veiculos: state.veiculos.map((veiculo) => ({
              ...veiculo,
              categoria_id: trocar(veiculo.categoria_id) ?? veiculo.categoria_id,
            })),
            empresas: state.empresas.map((empresa) => ({
              ...empresa,
              categorias_ids: empresa.categorias_ids.map((id) => trocar(id) ?? id),
            })),
            viagens: state.viagens.map((viagem) => ({
              ...viagem,
              categoria_id: trocar(viagem.categoria_id) ?? viagem.categoria_id,
            })),
          }
        })
      },

      aplicarRegrasPrecoNuvem: (remotos) => {
        if (!remotos.length) return
        set((state) => {
          const porId = new Map(state.regrasPreco.map((item) => [item.id, item]))
          const porNome = new Map(state.regrasPreco.map((item) => [item.nome, item]))
          const mescladas = remotos.map((remoto) => {
            const local = porId.get(remoto.id) ?? porNome.get(remoto.nome)
            if (!local) return remoto
            return {
              ...local,
              ...remoto,
              // Números/flags da nuvem mandam; textos só caem no local se a nuvem vier vazia.
              regra_extensao: remoto.regra_extensao ?? local.regra_extensao,
              regra_cancelamento: remoto.regra_cancelamento ?? local.regra_cancelamento,
              cobrancas_adicionais: remoto.cobrancas_adicionais ?? local.cobrancas_adicionais,
              pacotes_minutos:
                remoto.pacotes_minutos?.length > 0 ? remoto.pacotes_minutos : local.pacotes_minutos,
            }
          })
          const idsRemotos = new Set(remotos.map((item) => item.id))
          const nomesRemotos = new Set(remotos.map((item) => item.nome))
          const nuvemTemAtiva = remotos.some((item) => item.ativo)
          // Evita seed/local antigo competir com a regra ativa da nuvem (PC vs celular).
          const soLocais = state.regrasPreco
            .filter((item) => !idsRemotos.has(item.id) && !nomesRemotos.has(item.nome))
            .map((item) => (nuvemTemAtiva ? { ...item, ativo: false } : item))
          return { regrasPreco: [...mescladas, ...soLocais] }
        })
      },

      aplicarConfiguracoesNuvem: (remotos) => {
        if (!remotos.length) return
        set((state) => {
          const porChave = new Map(state.configuracoes.map((item) => [item.chave, item]))
          for (const remoto of remotos) {
            if (!CHAVES_CONFIG_NUVEM.has(remoto.chave)) continue
            // Valor da nuvem é a fonte única entre aparelhos.
            porChave.set(remoto.chave, {
              ...(porChave.get(remoto.chave) ?? remoto),
              ...remoto,
              valor: remoto.valor,
              updated_at: remoto.updated_at,
            })
          }
          return { configuracoes: [...porChave.values()] }
        })
      },

      aplicarEmpresasNuvem: (remotos) => {
        if (!remotos.length) return
        set((state) => {
          const mesclar = (remoto: Empresa, baseLocal?: Empresa): Empresa => {
            const comRemoto: Empresa = {
              ...(baseLocal ?? {}),
              ...remoto,
              // Plano da nuvem só vale se veio preenchido; senão mantém o local.
              plano_acesso: remoto.plano_acesso ?? baseLocal?.plano_acesso,
              valor_mensalidade: remoto.valor_mensalidade ?? baseLocal?.valor_mensalidade,
            }
            return aplicarPlanoLocal(comRemoto, state.planosAcessoEmpresas)
          }
          if (usarNuvemComoFonte()) {
            const locais = new Map(state.empresas.map((item) => [item.id, item]))
            return {
              empresas: remotos.map((remoto) => mesclar(remoto, locais.get(remoto.id))),
            }
          }
          const mapa = new Map(state.empresas.map((item) => [item.id, item]))
          for (const remoto of remotos) {
            const local = mapa.get(remoto.id)
            mapa.set(remoto.id, mesclar(remoto, local))
          }
          return { empresas: [...mapa.values()] }
        })
      },

      aplicarComissoesNuvem: (remotos) => {
        if (!remotos.length) return
        set((state) => {
          const mapa = new Map(state.comissoes.map((item) => [item.id, item]))
          for (const remoto of remotos) {
            mapa.set(remoto.id, remoto)
          }
          return { comissoes: [...mapa.values()] }
        })
      },

      aplicarVinculosMotoristaNuvem: (remotos) => {
        set((state) => {
          const mapa = new Map(state.vinculosMotoristaVeiculo.map((item) => [item.id, item]))
          for (const remoto of remotos) mapa.set(remoto.id, remoto)
          return { vinculosMotoristaVeiculo: [...mapa.values()] }
        })
      },

      aplicarDespesasEmpresaNuvem: (remotos) => {
        set((state) => {
          const mapa = new Map(state.despesasEmpresa.map((item) => [item.id, item]))
          for (const remoto of remotos) mapa.set(remoto.id, remoto)
          return { despesasEmpresa: [...mapa.values()] }
        })
      },

      alternarVinculoMotoristaVeiculo: async ({ empresaId, motoristaId, veiculoId }) => {
        const atual = get().vinculosMotoristaVeiculo.find(
          (v) => v.motorista_id === motoristaId && v.veiculo_id === veiculoId,
        )
        if (atual) {
          set((s) => ({
            vinculosMotoristaVeiculo: s.vinculosMotoristaVeiculo.filter((v) => v.id !== atual.id),
          }))
          try {
            await apagarVinculoMotoristaNuvem(atual.id)
          } catch (err) {
            set((s) => ({
              vinculosMotoristaVeiculo: [...s.vinculosMotoristaVeiculo, atual],
            }))
            throw err instanceof Error ? err : new Error('Não foi possível remover o vínculo.')
          }
          return null
        }
        const novo: VinculoMotoristaVeiculo = {
          id: gerarId(),
          empresa_id: empresaId,
          motorista_id: motoristaId,
          veiculo_id: veiculoId,
          created_at: agoraIso(),
        }
        set((s) => ({
          vinculosMotoristaVeiculo: [...s.vinculosMotoristaVeiculo, novo],
        }))
        try {
          await gravarVinculoMotoristaNuvem(novo)
        } catch (err) {
          set((s) => ({
            vinculosMotoristaVeiculo: s.vinculosMotoristaVeiculo.filter((v) => v.id !== novo.id),
          }))
          throw err instanceof Error ? err : new Error('Não foi possível vincular o veículo.')
        }
        return novo
      },

      salvarDespesaEmpresa: async (dados) => {
        const agora = agoraIso()
        if (dados.id) {
          const atual = get().despesasEmpresa.find((d) => d.id === dados.id)
          if (!atual) throw new Error('Despesa não encontrada.')
          const atualizada: DespesaEmpresa = {
            ...atual,
            ...dados,
            id: atual.id,
            updated_at: agora,
          }
          set((s) => ({
            despesasEmpresa: s.despesasEmpresa.map((d) => (d.id === atual.id ? atualizada : d)),
          }))
          const remoto = await gravarDespesaEmpresaNuvem(atualizada)
          if (!remoto.ok && !remoto.tabelaAusente) {
            set((s) => ({
              despesasEmpresa: s.despesasEmpresa.map((d) => (d.id === atual.id ? atual : d)),
            }))
            throw new Error(remoto.mensagem || 'Não foi possível salvar a despesa.')
          }
          return {
            despesa: atualizada,
            avisoNuvem: !remoto.ok && remoto.tabelaAusente ? remoto.mensagem : undefined,
          }
        }
        const nova: DespesaEmpresa = {
          id: gerarId(),
          empresa_id: dados.empresa_id,
          categoria: dados.categoria,
          descricao: dados.descricao,
          valor: Number(dados.valor) || 0,
          data: dados.data.slice(0, 10),
          veiculo_id: dados.veiculo_id,
          motorista_id: dados.motorista_id,
          created_at: agora,
          updated_at: agora,
        }
        set((s) => ({ despesasEmpresa: [nova, ...s.despesasEmpresa] }))
        const remoto = await gravarDespesaEmpresaNuvem(nova)
        if (!remoto.ok && !remoto.tabelaAusente) {
          set((s) => ({
            despesasEmpresa: s.despesasEmpresa.filter((d) => d.id !== nova.id),
          }))
          throw new Error(remoto.mensagem || 'Não foi possível salvar a despesa.')
        }
        return {
          despesa: nova,
          avisoNuvem: !remoto.ok && remoto.tabelaAusente ? remoto.mensagem : undefined,
        }
      },

      excluirDespesaEmpresa: async (id) => {
        const atual = get().despesasEmpresa.find((d) => d.id === id)
        if (!atual) return {}
        set((s) => ({
          despesasEmpresa: s.despesasEmpresa.filter((d) => d.id !== id),
        }))
        const remoto = await apagarDespesaEmpresaNuvem(id)
        if (!remoto.ok && !remoto.tabelaAusente) {
          set((s) => ({
            despesasEmpresa: [atual, ...s.despesasEmpresa],
          }))
          throw new Error(remoto.mensagem || 'Não foi possível excluir a despesa.')
        }
        return {
          avisoNuvem: !remoto.ok && remoto.tabelaAusente ? remoto.mensagem : undefined,
        }
      },

      salvarDespesaPlataforma: (dados) => {
        const agora = agoraIso()
        if (dados.id) {
          const atual = get().despesasPlataforma.find((d) => d.id === dados.id)
          if (!atual) throw new Error('Despesa não encontrada.')
          const atualizada: DespesaPlataforma = {
            ...atual,
            ...dados,
            id: atual.id,
            updated_at: agora,
          }
          set((s) => ({
            despesasPlataforma: s.despesasPlataforma.map((d) =>
              d.id === atual.id ? atualizada : d,
            ),
          }))
          return atualizada
        }
        const nova: DespesaPlataforma = {
          id: gerarId(),
          categoria: dados.categoria,
          descricao: dados.descricao,
          valor: Number(dados.valor) || 0,
          data: dados.data.slice(0, 10),
          created_at: agora,
          updated_at: agora,
        }
        set((s) => ({ despesasPlataforma: [nova, ...s.despesasPlataforma] }))
        return nova
      },

      excluirDespesaPlataforma: (id) => {
        set((s) => ({
          despesasPlataforma: s.despesasPlataforma.filter((d) => d.id !== id),
        }))
      },
    }),
    {
      name: 'jemani-demo-v5',
      version: 21,
      storage: createJSONStorage(() => storageZustandPorAba()),
      partialize: (estado): ReturnType<typeof estadoInicial> => {
        if (usarNuvemComoFonte()) {
          const base = estadoInicial()
          // Mantém perfil (e vínculo empresa/motorista) da sessão para reabrir o app já logado.
          const perfilSessao = estado.sessaoId
            ? estado.perfis.filter((p) => p.id === estado.sessaoId)
            : []
          const empresaSessao = estado.sessaoId
            ? estado.empresas.filter((e) => e.usuario_id === estado.sessaoId)
            : []
          const motoristaSessao = estado.sessaoId
            ? estado.motoristas.filter((m) => m.usuario_id === estado.sessaoId)
            : []
          return {
            ...base,
            sessaoId: estado.sessaoId,
            senhas: {},
            perfis: perfilSessao,
            empresas: empresaSessao,
            motoristas: motoristaSessao,
            // Transacional/catalogo: só memória + Supabase (não grava no aparelho).
            viagens: [],
            pagamentos: [],
            atribuicoes: [],
            veiculos: [],
            historicos: [],
            notificacoes: [],
            mensagensEmpresa: [],
            turnos: [],
            agendamentosVeiculo: [],
            // Financeiro da empresa: cache local mesmo com nuvem (migration pode faltar).
            comissoes: estado.comissoes ?? [],
            vinculosMotoristaVeiculo: estado.vinculosMotoristaVeiculo ?? [],
            despesasEmpresa: estado.despesasEmpresa ?? [],
            despesasPlataforma: estado.despesasPlataforma ?? [],
            mensalidades: estado.mensalidades ?? [],
            planosAcessoEmpresas: estado.planosAcessoEmpresas ?? {},
            extensoesViagem: [],
            avisosHourly: [],
            convitesOferta: [],
            avaliacoes: [],
            auditLogs: [],
            distribuicoes: [],
            veiculosExcluidos: [],
          }
        }
        const { senhas: _senhas, ...resto } = estado
        return { ...(resto as unknown as ReturnType<typeof estadoInicial>), senhas: {} }
      },
      migrate: (persistido) => {
        const base = completarCatalogo(persistido as ReturnType<typeof estadoInicial>)
        const fantasmas = new Set([
          '22222222-2222-2222-2222-222222222202',
          '22222222-2222-2222-2222-222222222203',
          'joao.silva@email.com',
          'maria.santos@email.com',
        ])
        const fotosSalvas = Array.isArray(
          (persistido as { fotosCatalogoVeiculo?: FotoCatalogoVeiculo[] }).fotosCatalogoVeiculo,
        )
          ? (persistido as { fotosCatalogoVeiculo: FotoCatalogoVeiculo[] }).fotosCatalogoVeiculo
          : []
        const mensalidadesSalvas = Array.isArray(
          (persistido as { mensalidades?: MensalidadeEmpresa[] }).mensalidades,
        )
          ? (persistido as { mensalidades: MensalidadeEmpresa[] }).mensalidades
          : []
        const planosSalvos =
          (persistido as { planosAcessoEmpresas?: EstadoDemo['planosAcessoEmpresas'] })
            .planosAcessoEmpresas &&
          typeof (persistido as { planosAcessoEmpresas?: unknown }).planosAcessoEmpresas ===
            'object'
            ? ((persistido as { planosAcessoEmpresas: EstadoDemo['planosAcessoEmpresas'] })
                .planosAcessoEmpresas ?? {})
            : {}
        return {
          ...base,
          fotosCatalogoVeiculo: fundirCatalogoComFrota(fotosSalvas),
          mensalidades: mensalidadesSalvas,
          planosAcessoEmpresas: planosSalvos,
          empresas: (base.empresas ?? []).map((empresa) =>
            aplicarPlanoLocal(
              { ...empresa, plano_acesso: empresa.plano_acesso ?? 'assinatura' },
              planosSalvos,
            ),
          ),
          perfis: (base.perfis ?? []).filter(
            (p) => !fantasmas.has(p.id) && !fantasmas.has(p.email.toLowerCase()),
          ),
          atribuicoes: deduplicarAtribuicoes(base.atribuicoes ?? []),
          convitesOferta: Array.isArray(
            (persistido as { convitesOferta?: ConviteOferta[] }).convitesOferta,
          )
            ? (persistido as { convitesOferta: ConviteOferta[] }).convitesOferta
            : [],
          historicos: deduplicarHistoricos(base.historicos ?? []),
          notificacoes: deduplicarNotificacoes(base.notificacoes ?? []),
          viagens: (base.viagens ?? []).map(normalizarViagem),
          extensoesViagem: Array.isArray(
            (persistido as { extensoesViagem?: ExtensaoViagem[] }).extensoesViagem,
          )
            ? (persistido as { extensoesViagem: ExtensaoViagem[] }).extensoesViagem
            : [],
          avisosHourly: Array.isArray((persistido as { avisosHourly?: AvisoHourly[] }).avisosHourly)
            ? (persistido as { avisosHourly: AvisoHourly[] }).avisosHourly
            : [],
          vinculosMotoristaVeiculo: Array.isArray(
            (persistido as { vinculosMotoristaVeiculo?: VinculoMotoristaVeiculo[] })
              .vinculosMotoristaVeiculo,
          )
            ? (persistido as { vinculosMotoristaVeiculo: VinculoMotoristaVeiculo[] })
                .vinculosMotoristaVeiculo
            : ((base as { vinculosMotoristaVeiculo?: VinculoMotoristaVeiculo[] })
                .vinculosMotoristaVeiculo ?? []),
          despesasEmpresa: Array.isArray(
            (persistido as { despesasEmpresa?: DespesaEmpresa[] }).despesasEmpresa,
          )
            ? (persistido as { despesasEmpresa: DespesaEmpresa[] }).despesasEmpresa
            : ((base as { despesasEmpresa?: DespesaEmpresa[] }).despesasEmpresa ?? []),
          despesasPlataforma: Array.isArray(
            (persistido as { despesasPlataforma?: DespesaPlataforma[] }).despesasPlataforma,
          )
            ? (persistido as { despesasPlataforma: DespesaPlataforma[] }).despesasPlataforma
            : ((base as { despesasPlataforma?: DespesaPlataforma[] }).despesasPlataforma ?? []),
          regrasPreco: (base.regrasPreco ?? []).map((r) => ({
            ...r,
            preco_por_hora: Number(r.preco_por_hora ?? 0),
            franquia_milhas_por_hora: Number(r.franquia_milhas_por_hora ?? 0),
            preco_por_milha_excedente: Number(r.preco_por_milha_excedente ?? 0),
            duracao_minima_minutos: Number(r.duracao_minima_minutos ?? 120),
            duracao_maxima_minutos: Number(r.duracao_maxima_minutos ?? 720),
            pacotes_minutos: Array.isArray(r.pacotes_minutos)
              ? r.pacotes_minutos
              : [120, 180, 240, 300, 360, 480],
          })),
        }
      },
      merge: (persistido, atual) => {
        const bruto = persistido as {
          senhas?: Record<string, string>
          sessaoId?: string | null
          perfis?: Perfil[]
          empresas?: Empresa[]
          motoristas?: Motorista[]
          turnos?: TurnoMotorista[]
          mensagensEmpresa?: MensagemEmpresa[]
          agendamentosVeiculo?: AgendamentoVeiculo[]
          veiculosExcluidos?: string[]
          fotosCatalogoVeiculo?: FotoCatalogoVeiculo[]
          atribuicoes?: AtribuicaoViagem[]
          historicos?: HistoricoStatus[]
          notificacoes?: Notificacao[]
          extensoesViagem?: ExtensaoViagem[]
          avisosHourly?: AvisoHourly[]
          viagens?: Viagem[]
          regrasPreco?: RegraPreco[]
          mensalidades?: MensalidadeEmpresa[]
          planosAcessoEmpresas?: EstadoDemo['planosAcessoEmpresas']
        }
        const { senhas: _senhas, ...semSenha } = bruto ?? {}

        // Modo nuvem: não reidrata seed do estadoInicial (empresas “fantasma” no admin).
        if (usarNuvemComoFonte()) {
          const perfilSessao = Array.isArray(bruto?.perfis) ? bruto.perfis : []
          const empresaSessao = Array.isArray(bruto?.empresas) ? bruto.empresas : []
          const motoristaSessao = Array.isArray(bruto?.motoristas) ? bruto.motoristas : []
          const planos =
            bruto?.planosAcessoEmpresas && typeof bruto.planosAcessoEmpresas === 'object'
              ? bruto.planosAcessoEmpresas
              : {}
          const cache = bruto as {
            comissoes?: Comissao[]
            vinculosMotoristaVeiculo?: VinculoMotoristaVeiculo[]
            despesasEmpresa?: DespesaEmpresa[]
            despesasPlataforma?: DespesaPlataforma[]
          }
          return {
            ...atual,
            sessaoId: bruto?.sessaoId ?? null,
            senhas: {},
            perfis: perfilSessao,
            empresas: empresaSessao.map((empresa) => aplicarPlanoLocal(empresa, planos)),
            motoristas: motoristaSessao,
            mensalidades: Array.isArray(bruto?.mensalidades) ? bruto.mensalidades : [],
            planosAcessoEmpresas: planos,
            viagens: [],
            pagamentos: [],
            atribuicoes: [],
            veiculos: [],
            historicos: [],
            notificacoes: [],
            mensagensEmpresa: [],
            turnos: [],
            agendamentosVeiculo: [],
            comissoes: Array.isArray(cache.comissoes) ? cache.comissoes : [],
            vinculosMotoristaVeiculo: Array.isArray(cache.vinculosMotoristaVeiculo)
              ? cache.vinculosMotoristaVeiculo
              : [],
            despesasEmpresa: Array.isArray(cache.despesasEmpresa) ? cache.despesasEmpresa : [],
            despesasPlataforma: Array.isArray(cache.despesasPlataforma)
              ? cache.despesasPlataforma
              : [],
            extensoesViagem: [],
            avisosHourly: [],
            convitesOferta: [],
            avaliacoes: [],
            auditLogs: [],
            distribuicoes: [],
            veiculosExcluidos: [],
            fotosCatalogoVeiculo: fundirCatalogoComFrota(
              Array.isArray(bruto?.fotosCatalogoVeiculo) ? bruto.fotosCatalogoVeiculo : [],
            ),
          }
        }

        const base = completarCatalogo({
          ...atual,
          ...semSenha,
          veiculosExcluidos: Array.isArray(bruto?.veiculosExcluidos) ? bruto.veiculosExcluidos : [],
        })
        return {
          ...base,
          senhas: atual.senhas,
          turnos: Array.isArray(bruto?.turnos) ? bruto.turnos : [],
          mensagensEmpresa: Array.isArray(bruto?.mensagensEmpresa) ? bruto.mensagensEmpresa : [],
          agendamentosVeiculo: Array.isArray(bruto?.agendamentosVeiculo) ? bruto.agendamentosVeiculo : [],
          extensoesViagem: Array.isArray(bruto?.extensoesViagem) ? bruto.extensoesViagem : [],
          avisosHourly: Array.isArray(bruto?.avisosHourly) ? bruto.avisosHourly : [],
          fotosCatalogoVeiculo: fundirCatalogoComFrota(
            Array.isArray(bruto?.fotosCatalogoVeiculo)
              ? bruto.fotosCatalogoVeiculo
              : (atual.fotosCatalogoVeiculo ?? []),
          ),
          atribuicoes: deduplicarAtribuicoes(base.atribuicoes ?? []),
          historicos: deduplicarHistoricos(base.historicos ?? []),
          notificacoes: deduplicarNotificacoes(base.notificacoes ?? []),
          viagens: (base.viagens ?? []).map(normalizarViagem),
          regrasPreco: (base.regrasPreco ?? []).map((r) => ({
            ...r,
            preco_por_hora: Number(r.preco_por_hora ?? 0),
            franquia_milhas_por_hora: Number(r.franquia_milhas_por_hora ?? 0),
            preco_por_milha_excedente: Number(r.preco_por_milha_excedente ?? 0),
            duracao_minima_minutos: Number(r.duracao_minima_minutos ?? 120),
            duracao_maxima_minutos: Number(r.duracao_maxima_minutos ?? 720),
            pacotes_minutos: Array.isArray(r.pacotes_minutos)
              ? r.pacotes_minutos
              : [120, 180, 240, 300, 360, 480],
          })),
        }
      },
    },
  ),
)
