export type TipoUsuario = 'cliente' | 'empresa' | 'motorista' | 'admin'

/** Status operacional da viagem (fluxo completo Jemani) */
export type StatusViagem =
  | 'pending_payment'
  | 'paid'
  | 'aguardando_empresa'
  | 'oferta_enviada'
  | 'empresa_confirmada'
  | 'parceiro_externo'
  | 'motorista_atribuido'
  | 'motorista_a_caminho'
  | 'motorista_chegou'
  | 'passageiro_embarcou'
  | 'viagem_em_andamento'
  | 'viagem_finalizada'
  | 'cancelada'
  | 'expired'
  /** legados mantidos para compatibilidade de seed antigo */
  | 'solicitada'

export type StatusPagamentoReserva =
  | 'pending_payment'
  | 'paid'
  | 'failed'
  | 'refunded'
  | 'expired'

export type StatusEmpresa = 'pendente' | 'aprovada' | 'ativa' | 'inativa' | 'bloqueada'
export type StatusPagamento = 'pendente' | 'pago' | 'falhou' | 'reembolsado' | 'teste' | 'pending_payment'
export type StatusEntidade = 'disponivel' | 'ocupado' | 'inativo'
/** Assinatura = painel com login (paga mensalidade). Repasse e-mail = só recebe ofertas por e-mail. */
export type PlanoAcessoEmpresa = 'assinatura' | 'repasse_email'
export type StatusMensalidade = 'pendente' | 'pago' | 'atrasado' | 'isento'

export interface EnderecoLocal {
  formatted: string
  latitude: number
  longitude: number
  place_id?: string
  source: 'google_places' | 'mapbox' | 'dev_fallback'
  /** Nome da rua / logradouro */
  rua?: string
  /** Número do imóvel (ex.: 842) */
  numero?: string
  /** Apto, suite, portaria... */
  complemento?: string
  cidade?: string
  estado?: string
  cep?: string
  /** true quando o número foi confirmado no geocode daquela rua */
  numero_confirmado?: boolean
  /** Aeroporto (qualquer país), quando o ponto é um terminal / meio-fio */
  codigo_aeroporto?: string
  /** Terminal escolhido (ex.: t4, tbit, ta) */
  terminal_id?: string
  /** Embarque fica nas saídas; desembarque fica nas chegadas */
  nivel_aeroporto?: 'embarque' | 'desembarque'
}

export interface Perfil {
  id: string
  email: string
  nome: string
  telefone?: string
  tipo: TipoUsuario
  avatar_url?: string
  ativo: boolean
  created_at: string
  updated_at: string
}

export interface Empresa {
  slug_reservas?: string
  id: string
  usuario_id: string
  nome_comercial: string
  razao_social: string
  cnpj: string
  telefone: string
  email: string
  cidade: string
  endereco_base?: string
  latitude?: number
  longitude?: number
  regioes_atendidas: string[]
  categorias_ids: string[]
  status: StatusEmpresa
  habilitada_receber: boolean
  avaliacao_media: number
  /** Comissão da plataforma (%) para corridas desta empresa */
  comissao_percentual?: number
  /** Conta Stripe Connect (acct_...) para receber repasses */
  stripe_account_id?: string
  /** Quem paga mensalidade pelo painel vs quem só recebe e-mail de ofertas. */
  plano_acesso?: PlanoAcessoEmpresa
  /** Valor mensal em USD; se vazio, usa a config mensalidade_padrao. */
  valor_mensalidade?: number
  /** Distância máxima do embarque até a base, em km. */
  raio_atendimento_km?: number
  created_at: string
  updated_at: string
}

/** Cobrança mensal das empresas com plano assinatura. */
export interface MensalidadeEmpresa {
  id: string
  empresa_id: string
  /** YYYY-MM */
  competencia: string
  valor: number
  status: StatusMensalidade
  pago_em?: string
  observacao?: string
  created_at: string
  updated_at: string
}

export interface CategoriaVeiculo {
  id: string
  nome: string
  slug: string
  descricao?: string
  capacidade_min: number
  capacidade_max: number
  adicional_preco: number
  ativo: boolean
  ordem: number
  created_at: string
  updated_at: string
}

export interface Veiculo {
  id: string
  empresa_id: string
  marca: string
  modelo: string
  ano: number
  categoria_id: string
  capacidade: number
  ar_condicionado: boolean
  bagageiro: boolean
  fotos: string[]
  placa?: string
  /** Quando preenchido, a corrida deste veículo já sai com este motorista. */
  motorista_fixo_id?: string
  status: StatusEntidade
  created_at: string
  updated_at: string
}

/** Foto do catálogo global — admin sobe; empresa escolhe ao cadastrar veículo. */
export interface FotoCatalogoVeiculo {
  id: string
  marca: string
  modelo: string
  ano: number
  nome: string
  url: string
  created_at: string
  updated_at: string
}

export type TipoServicoVeiculo = 'mecanica' | 'lava_jato'

export interface AgendamentoVeiculo {
  id: string
  veiculo_id: string
  empresa_id: string
  motorista_id?: string
  tipo: TipoServicoVeiculo
  data: string
  horario: string
  observacao?: string
  created_at: string
}

export interface Motorista {
  id: string
  empresa_id: string
  usuario_id?: string
  nome: string
  foto_url?: string
  telefone: string
  cnh: string
  categoria_cnh: string
  experiencia_anos: number
  eh_categoria_shield?: boolean
  status: StatusEntidade
  disponivel: boolean
  avaliacao_media: number
  created_at: string
  updated_at: string
}

/** Veículos que o motorista está autorizado a operar na frota da empresa. */
export interface VinculoMotoristaVeiculo {
  id: string
  empresa_id: string
  motorista_id: string
  veiculo_id: string
  created_at: string
}

export type CategoriaDespesaEmpresa =
  | 'combustivel'
  | 'manutencao'
  | 'lavagem'
  | 'seguro'
  | 'pedagio'
  | 'outros'

export interface DespesaEmpresa {
  id: string
  empresa_id: string
  categoria: CategoriaDespesaEmpresa
  descricao: string
  valor: number
  data: string
  veiculo_id?: string
  motorista_id?: string
  created_at: string
  updated_at: string
}

/** Custos operacionais da plataforma (visão admin). */
export type CategoriaDespesaPlataforma =
  | 'marketing'
  | 'infraestrutura'
  | 'software'
  | 'suporte'
  | 'juridico'
  | 'outros'

export interface DespesaPlataforma {
  id: string
  categoria: CategoriaDespesaPlataforma
  descricao: string
  valor: number
  data: string
  created_at: string
  updated_at: string
}

export interface TurnoMotorista {
  id: string
  motorista_id: string
  empresa_id: string
  veiculo_id?: string
  inicio: string
  fim?: string
  online: boolean
  latitude?: number
  longitude?: number
}

export interface MensagemEmpresa {
  id: string
  empresa_id: string
  motorista_id: string
  autor: 'empresa' | 'motorista'
  texto: string
  created_at: string
}

export interface ConfiguracaoPlataforma {
  id: string
  chave: string
  valor: string
  descricao?: string
  updated_at: string
}

export type ModalidadeViagem = 'one_way' | 'hourly'

export interface RegraPreco {
  id: string
  nome: string
  preco_base: number
  preco_por_km: number
  preco_minimo: number
  adicional_horario_noturno: number
  horario_noturno_inicio: string
  horario_noturno_fim: string
  distancia_padrao_km: number
  /** USD/hora — 0 = Hourly Chauffeur desabilitado */
  preco_por_hora: number
  franquia_milhas_por_hora: number
  preco_por_milha_excedente: number
  duracao_minima_minutos: number
  duracao_maxima_minutos: number
  pacotes_minutos: number[]
  regra_extensao?: string
  regra_cancelamento?: string
  cobrancas_adicionais?: string
  ativo: boolean
  created_at: string
  updated_at: string
}

export interface ExtensaoViagem {
  id: string
  viagem_id: string
  minutos: number
  preco_adicional: number
  valor_plataforma: number
  valor_empresa: number
  payment_id?: string
  status: 'pendente' | 'pago' | 'falhou' | 'cancelado' | 'expirado'
  idempotency_key: string
  fim_anterior?: string
  fim_novo?: string
  solicitado_por?: string
  motivo_recusa?: string
  created_at: string
  confirmed_at?: string
}

export interface AvisoHourly {
  id: string
  viagem_id: string
  minutos_restantes: 20 | 15 | 10 | 5
  fim_agendado_ref: string
  created_at: string
}

/** Parada sob demanda no Hourly Chauffeur (cliente envia; motorista segue a lista). */
export interface ParadaHourly {
  id: string
  ordem: number
  endereco: string
  latitude: number
  longitude: number
  place_id?: string
  status: 'pendente' | 'chegou'
  chegou_em?: string
  created_at: string
}

export interface Viagem {
  desconto_percentual?: number
  desconto_valor?: number
  canal_reserva?: 'direta' | 'marketplace'
  empresa_destino_id?: string
  empresa_destino_nome?: string
  id: string
  codigo: string
  cliente_id: string
  empresa_id?: string
  motorista_id?: string
  veiculo_id?: string
  categoria_id: string
  /** one_way = transfer; hourly = chauffeur por período */
  modalidade: ModalidadeViagem
  origem: string
  destino: string
  origem_endereco?: EnderecoLocal
  destino_endereco?: EnderecoLocal
  origem_lat?: number
  origem_lng?: number
  destino_lat?: number
  destino_lng?: number
  motorista_lat?: number
  motorista_lng?: number
  origem_place_id?: string
  destino_place_id?: string
  data_viagem: string
  horario: string
  duracao_contratada_minutos?: number
  inicio_agendado?: string
  fim_agendado?: string
  franquia_milhas?: number
  milhas_percorridas?: number
  horario_vencido_em?: string
  conclusao_efetiva_em?: string
  /** Quantos endereços extras o cliente pode cadastrar neste bloco hourly */
  paradas_liberadas?: number
  paradas?: ParadaHourly[]
  passageiros: number
  malas?: number
  numero_voo?: string
  nome_passageiro?: string
  observacoes?: string
  distancia_km?: number
  preco_base: number
  taxas: number
  preco_total: number
  comissao_percentual: number
  valor_plataforma: number
  valor_empresa: number
  status: StatusViagem
  payment_status: StatusPagamentoReserva
  cancelado_por?: string
  motivo_cancelamento?: string
  cancelado_em?: string
  finalizado_por?: string
  finalizado_em?: string
  version: number
  created_at: string
  updated_at: string
}

export interface HistoricoStatus {
  id: string
  viagem_id: string
  status_anterior?: StatusViagem
  status_novo: StatusViagem
  usuario_id?: string
  observacao?: string
  created_at: string
}

export interface AtribuicaoViagem {
  id: string
  viagem_id: string
  empresa_id: string
  status: 'oferecida' | 'aceita' | 'recusada' | 'expirada'
  distancia_km?: number
  respondido_em?: string
  email_enviado_em?: string
  motivo?: string
  created_at: string
}

/** Convite de oferta por e-mail (só hash do token no store). */
export interface ConviteOferta {
  id: string
  viagem_id: string
  empresa_id: string
  token_hash: string
  expires_at: string
  accepted_at?: string
  revoked_at?: string
  created_at: string
}

export interface HistoricoDistribuicao {
  id: string
  viagem_id: string
  empresa_id: string
  distancia_km: number
  resultado: 'oferecida' | 'aceita' | 'recusada' | 'indisponivel' | 'pulada' | 'selecionada'
  motivo?: string
  created_at: string
}

export interface AuditLog {
  id: string
  acao: string
  usuario_id?: string
  entidade_tipo?: string
  entidade_id?: string
  metadados?: Record<string, unknown>
  created_at: string
}

export interface Pagamento {
  id: string
  booking_id: string
  payment_id?: string
  stripe_checkout_session_id?: string
  stripe_transfer_id?: string
  amount: number
  platform_fee: number
  company_amount: number
  status: StatusPagamento
  payment_method: string
  provider: 'stripe' | 'asaas' | 'teste' | 'dev_simulado'
  created_at: string
  updated_at: string
}

export interface Comissao {
  id: string
  viagem_id: string
  empresa_id: string
  valor_viagem: number
  percentual: number
  valor_plataforma: number
  valor_empresa: number
  created_at: string
}

export interface Notificacao {
  id: string
  usuario_id: string
  titulo: string
  mensagem: string
  tipo: string
  lida: boolean
  referencia_id?: string
  created_at: string
}

export interface Avaliacao {
  id: string
  viagem_id: string
  cliente_id: string
  empresa_id: string
  motorista_id?: string
  nota_empresa: number
  nota_motorista: number
  nota_servico: number
  comentario?: string
  created_at: string
}

export interface CalculoPreco {
  preco_base: number
  adicional_categoria: number
  adicional_horario: number
  preco_distancia: number
  taxas: number
  subtotal: number
  comissao_percentual: number
  valor_plataforma: number
  valor_empresa: number
  total: number
  distancia_km: number
}

export const ROTULOS_STATUS: Record<StatusViagem, string> = {
  pending_payment: 'Aguardando pagamento',
  paid: 'Pago',
  solicitada: 'Solicitada',
  aguardando_empresa: 'Aguardando empresa',
  oferta_enviada: 'Oferta enviada por e-mail',
  empresa_confirmada: 'Empresa confirmada',
  parceiro_externo: 'Parceiro externo',
  motorista_atribuido: 'Motorista atribuído',
  motorista_a_caminho: 'Motorista a caminho',
  motorista_chegou: 'Motorista chegou',
  passageiro_embarcou: 'Passageiro embarcou',
  viagem_em_andamento: 'Viagem em andamento',
  viagem_finalizada: 'Viagem finalizada',
  cancelada: 'Cancelada',
  expired: 'Expirada',
}

export const TRANSICOES_STATUS: Partial<Record<StatusViagem, StatusViagem[]>> = {
  pending_payment: ['paid', 'cancelada', 'expired'],
  paid: ['aguardando_empresa', 'cancelada'],
  solicitada: ['aguardando_empresa', 'cancelada'],
  aguardando_empresa: ['oferta_enviada', 'empresa_confirmada', 'parceiro_externo', 'cancelada'],
  oferta_enviada: ['empresa_confirmada', 'parceiro_externo', 'cancelada'],
  empresa_confirmada: ['motorista_atribuido', 'cancelada'],
  parceiro_externo: ['cancelada'],
  motorista_atribuido: ['motorista_a_caminho', 'cancelada'],
  motorista_a_caminho: ['motorista_chegou', 'cancelada'],
  motorista_chegou: ['passageiro_embarcou', 'cancelada'],
  passageiro_embarcou: ['viagem_em_andamento', 'cancelada'],
  viagem_em_andamento: ['viagem_finalizada', 'cancelada'],
}

/** Status em que a empresa já pode ver a corrida */
export const STATUS_VISIVEIS_EMPRESA: StatusViagem[] = [
  'aguardando_empresa',
  'oferta_enviada',
  'empresa_confirmada',
  'motorista_atribuido',
  'motorista_a_caminho',
  'motorista_chegou',
  'passageiro_embarcou',
  'viagem_em_andamento',
  'viagem_finalizada',
]
