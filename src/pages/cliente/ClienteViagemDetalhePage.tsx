import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { AvaliacaoEstrelas } from '@/components/AvaliacaoEstrelas'
import { BadgeStatus } from '@/components/BadgeStatus'
import { DialogoConfirmacao } from '@/components/DialogoConfirmacao'
import { ParadasHourlyCliente } from '@/components/cliente/ParadasHourlyCliente'
import { FotoPerfilCliente } from '@/components/FotoPerfilCliente'
import { HourlyResumo } from '@/components/HourlyResumo'
import { MapaCorrida } from '@/components/MapaCorrida'
import { PainelVoo } from '@/components/motorista/PainelVoo'
import { ehHourly } from '@/services/hourlyChauffeur'
import { useAuth } from '@/contexts/AuthContext'
import { usarIdioma } from '@/i18n/usarIdioma'
import { stripeCheckoutDisponivel } from '@/lib/stripeApi'
import { criarIntencaoPagamento } from '@/services/pagamentoService'
import { useDemoStore } from '@/store/demoStore'
import { rotuloRotaCliente } from '@/utils/contatoViagem'
import { formatarData, formatarMoeda } from '@/utils/format'
import './ClienteViagemDetalhePage.css'

export function ClienteViagemDetalhePage() {
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const { usuario, carregando } = useAuth()
  const { t, locale } = usarIdioma()
  const viagem = useDemoStore((s) => s.viagens.find((v) => v.id === id))
  const blocoPagamentoRef = useRef<HTMLDivElement>(null)
  const empresas = useDemoStore((s) => s.empresas)
  const motoristas = useDemoStore((s) => s.motoristas)
  const veiculos = useDemoStore((s) => s.veiculos)
  const categorias = useDemoStore((s) => s.categorias)
  const todosHistoricos = useDemoStore((s) => s.historicos)
  const historicos = useMemo(() => {
    const mapa = new Map<string, (typeof todosHistoricos)[number]>()
    for (const h of todosHistoricos) {
      if (h.viagem_id !== id) continue
      const chave = `${h.status_anterior ?? ''}|${h.status_novo}`
      const atual = mapa.get(chave)
      if (!atual || h.created_at < atual.created_at) mapa.set(chave, h)
    }
    return [...mapa.values()].sort((a, b) => b.created_at.localeCompare(a.created_at))
  }, [todosHistoricos, id])
  const avaliacoes = useDemoStore((s) => s.avaliacoes)
  const cancelarViagem = useDemoStore((s) => s.cancelarViagem)
  const criarAvaliacao = useDemoStore((s) => s.criarAvaliacao)
  const confirmarPagamentoStripe = useDemoStore((s) => s.confirmarPagamentoStripe)
  const simularPagamentoEDistribuir = useDemoStore((s) => s.simularPagamentoEDistribuir)
  const confirmarExtensaoHourlyPaga = useDemoStore((s) => s.confirmarExtensaoHourlyPaga)
  const confirmandoRef = useRef(false)
  const stripeTimerRef = useRef(0)
  const stripeConsultaEmCursoRef = useRef(false)

  const [motivo, setMotivo] = useState('')
  const [confirmandoCancelamento, setConfirmandoCancelamento] = useState(false)
  const [notaEmpresa, setNotaEmpresa] = useState(5)
  const [notaMotorista, setNotaMotorista] = useState(5)
  const [notaServico, setNotaServico] = useState(5)
  const [comentario, setComentario] = useState('')
  const [msg, setMsg] = useState('')
  const [pagando, setPagando] = useState(false)
  const blocoAvaliacaoRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    return () => {
      if (stripeTimerRef.current) window.clearInterval(stripeTimerRef.current)
      stripeTimerRef.current = 0
      stripeConsultaEmCursoRef.current = false
    }
  }, [])

  const avaliacaoFeita = useMemo(
    () => (id ? avaliacoes.find((a) => a.viagem_id === id) : undefined),
    [avaliacoes, id],
  )
  const precisaAvaliar = Boolean(
    viagem &&
      viagem.cliente_id === usuario?.id &&
      viagem.status === 'viagem_finalizada' &&
      !avaliacaoFeita &&
      viagem.empresa_id,
  )

  useEffect(() => {
    const status = params.get('pagamento')
    const sessionId = params.get('session_id')
    if (!status) return

    if (status === 'cancelado') {
      setMsg('Pagamento cancelado. Você pode tentar de novo quando quiser.')
      setParams({}, { replace: true })
      return
    }

    if (status === 'ok' && sessionId && usuario && id && !confirmandoRef.current) {
      confirmandoRef.current = true
      setPagando(true)
      const extensaoId = sessionStorage.getItem(`jemani-extensao-${id}`)
      const tarefa = extensaoId
        ? confirmarExtensaoHourlyPaga(extensaoId, usuario.id, {
            provider: 'stripe',
            sessionId,
          }).then(() => {
            sessionStorage.removeItem(`jemani-extensao-${id}`)
            setMsg('Extensão paga via Stripe. Tempo e endereços liberados.')
          })
        : confirmarPagamentoStripe(id, usuario.id, sessionId).then(() =>
            setMsg('Pagamento confirmado via Stripe. Consulte o status da viagem.'),
          )
      void tarefa
        .catch((err) => setMsg(err instanceof Error ? err.message : 'Erro ao confirmar Stripe'))
        .finally(() => {
          setPagando(false)
          setParams({}, { replace: true })
        })
    }
  }, [params, setParams, usuario, id, confirmarPagamentoStripe, confirmarExtensaoHourlyPaga])

  useEffect(() => {
    if (!precisaAvaliar) return
    const timer = window.setTimeout(() => {
      blocoAvaliacaoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 180)
    return () => window.clearTimeout(timer)
  }, [precisaAvaliar, id])

  const aguardandoPagamento = Boolean(
    viagem &&
      viagem.payment_status !== 'paid' &&
      (viagem.status === 'pending_payment' || viagem.payment_status === 'pending_payment'),
  )

  useEffect(() => {
    if (!aguardandoPagamento) return
    const timer = window.setTimeout(() => {
      blocoPagamentoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 200)
    return () => window.clearTimeout(timer)
  }, [aguardandoPagamento, id])

  if (carregando && !usuario) {
    return <div className="cartao">Carregando conta…</div>
  }

  if (!viagem) {
    return (
      <div className="cartao">
        Viagem não encontrada. <Link to="/app/viagens">Voltar ao agendamento</Link>
      </div>
    )
  }

  if (usuario && viagem.cliente_id !== usuario.id) {
    return (
      <div className="cartao">
        Viagem não encontrada. <Link to="/app/viagens">Voltar ao agendamento</Link>
      </div>
    )
  }

  const empresa = empresas.find((e) => e.id === viagem.empresa_id)
  const motorista = motoristas.find((m) => m.id === viagem.motorista_id)
  const veiculo = veiculos.find((v) => v.id === viagem.veiculo_id)
  const categoria = categorias.find((c) => c.id === viagem.categoria_id)
  const jaAvaliou = Boolean(avaliacaoFeita)
  const stripeOk = stripeCheckoutDisponivel()

  async function pagarComStripe() {
    if (!usuario) return
    const noComputador =
      window.location.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)
    const noAppNativo = Capacitor.isNativePlatform()
    const janelaStripe =
      noComputador || noAppNativo ? null : window.open('about:blank', '_blank')
    setPagando(true)
    setMsg('')
    try {
      const intencao = await criarIntencaoPagamento({
        bookingId: viagem!.id,
        codigo: viagem!.codigo,
        amount: viagem!.preco_total,
        platformFee: viagem!.valor_plataforma,
        companyAmount: viagem!.valor_empresa,
        emailCliente: usuario.email,
      })
      if (!intencao.checkoutUrl || !intencao.sessionId) {
        throw new Error(
          'Checkout Stripe indisponível. Configure VITE_STRIPE_ENABLED=true e as Edge Functions.',
        )
      }
      if (noComputador) {
        window.location.assign(intencao.checkoutUrl)
        return
      }
      if (noAppNativo) {
        await Browser.open({ url: intencao.checkoutUrl })
      } else if (janelaStripe) {
        janelaStripe.location.href = intencao.checkoutUrl
      } else {
        window.location.assign(intencao.checkoutUrl)
        return
      }
      setMsg('Stripe aberto. Quando terminar o pagamento, volte para esta tela.')
      const viagemId = viagem!.id
      const usuarioId = usuario.id
      const sessao = intencao.sessionId
      if (stripeTimerRef.current) window.clearInterval(stripeTimerRef.current)
      let tentativas = 0
      // 5s × 36 ≈ 3 min — confirma sem rajada; pausa com aba oculta.
      stripeTimerRef.current = window.setInterval(() => {
        if (document.visibilityState !== 'visible') return
        if (stripeConsultaEmCursoRef.current) return
        tentativas += 1
        if (tentativas > 36) {
          window.clearInterval(stripeTimerRef.current)
          stripeTimerRef.current = 0
          setPagando(false)
          setMsg('O Stripe ainda não confirmou. Se o pagamento passou, abra a viagem de novo.')
          return
        }
        stripeConsultaEmCursoRef.current = true
        void confirmarPagamentoStripe(viagemId, usuarioId, sessao)
          .then(() => {
            window.clearInterval(stripeTimerRef.current)
            stripeTimerRef.current = 0
            setMsg('Pagamento confirmado via Stripe. Consulte o status da viagem.')
            setPagando(false)
            if (noAppNativo) void Browser.close().catch(() => undefined)
          })
          .catch(() => {
            /* a sessão ainda não foi paga */
          })
          .finally(() => {
            stripeConsultaEmCursoRef.current = false
          })
      }, 5000)
    } catch (err) {
      janelaStripe?.close()
      setMsg(err instanceof Error ? err.message : 'Erro ao iniciar Stripe')
      setPagando(false)
    }
  }

  function pedirConfirmacaoCancelamento(e: FormEvent) {
    e.preventDefault()
    if (!usuario) return
    setConfirmandoCancelamento(true)
  }

  function confirmarCancelamento() {
    if (!usuario || !viagem) return
    try {
      cancelarViagem(viagem.id, usuario.id, motivo || 'Cancelado pelo cliente')
      setConfirmandoCancelamento(false)
      setMsg('Viagem cancelada')
    } catch (err) {
      setConfirmandoCancelamento(false)
      setMsg(err instanceof Error ? err.message : 'Erro')
    }
  }

  function handleAvaliar(e: FormEvent) {
    e.preventDefault()
    if (!usuario || !viagem?.empresa_id) return
    void criarAvaliacao({
      viagem_id: viagem.id,
      cliente_id: usuario.id,
      empresa_id: viagem.empresa_id,
      motorista_id: viagem.motorista_id,
      nota_empresa: notaEmpresa,
      nota_motorista: notaMotorista,
      nota_servico: notaServico,
      comentario: comentario || undefined,
    })
      .then(() => setMsg('Avaliação registrada. Obrigado!'))
      .catch((err) => {
        setMsg(err instanceof Error ? err.message : 'Não foi possível salvar a avaliação.')
      })
  }

  return (
    <div className="animar-entrada space-y-4">
      <Link to="/app/viagens" className="text-sm text-[var(--color-gold-deep)]">
        ← {t('cliente.viagens.voltar')}
      </Link>

      <div className="cartao viagem-detalhe">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="viagem-detalhe-olho">{t('cliente.viagens.resumoViagem')}</p>
            {viagem.canal_reserva === 'direta' && <p>{t('direta.rotulo')} · {viagem.empresa_destino_nome}</p>}
                <h1 className="fonte-display text-3xl">{viagem.codigo}</h1>
            <p className="mt-1 text-[var(--color-slate)]">{rotuloRotaCliente(viagem)}</p>
          </div>
          <BadgeStatus status={viagem.status} />
        </div>

        {aguardandoPagamento && (
          <div
            ref={blocoPagamentoRef}
            className="mt-4 rounded-xl border border-[var(--color-gold)] bg-[rgba(184,149,108,0.12)] p-4"
          >
            <p className="font-medium">Aguardando pagamento</p>
            {viagem.desconto_valor != null && (
              <dl className="mt-3 space-y-1 text-sm">
                <div className="flex justify-between gap-2">
                  <dt>{t('cupom.subtotal')}</dt>
                  <dd>{formatarMoeda(viagem.preco_total + viagem.desconto_valor, locale)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>{t('cupom.desconto')} ({viagem.desconto_percentual}%)</dt>
                  <dd>−{formatarMoeda(viagem.desconto_valor, locale)}</dd>
                </div>
                <div className="flex justify-between gap-2 font-semibold">
                  <dt>{t('cupom.total')}</dt>
                  <dd>{formatarMoeda(viagem.preco_total, locale)}</dd>
                </div>
              </dl>
            )}
            <p className="mt-1 text-sm text-[var(--color-slate)]">
              Modo teste: toque em Simular pagamento para confirmar a reserva (sem
              checkout).
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <button
                type="button"
                className="btn-ouro w-full sm:w-auto"
                disabled={pagando || !usuario}
                onClick={() => {
                  if (!usuario) return
                  setPagando(true)
                  setMsg('')
                  void simularPagamentoEDistribuir(viagem.id, usuario.id)
                    .then(() =>
                      setMsg('Pagamento confirmado. Consulte o status da viagem.'),
                    )
                    .catch((err) =>
                      setMsg(err instanceof Error ? err.message : 'Erro ao simular pagamento'),
                    )
                    .finally(() => setPagando(false))
                }}
              >
                {pagando ? 'Processando...' : 'Simular pagamento'}
              </button>
              {stripeOk && (
                <button
                  type="button"
                  className="btn-secundario w-full sm:w-auto"
                  disabled={pagando}
                  onClick={() => void pagarComStripe()}
                >
                  {pagando ? 'Abrindo Stripe...' : 'Pagar com Stripe (teste)'}
                </button>
              )}
            </div>
            {msg && (
              <p
                className="mt-2 text-sm"
                style={{
                  color: msg.toLowerCase().includes('confirmado') || msg.toLowerCase().includes('liberada')
                    ? '#6bc4a6'
                    : '#d98b8b',
                }}
              >
                {msg}
              </p>
            )}
            <p className="mt-2 text-xs text-[var(--color-slate)]">
              Em teste, use <strong>Simular pagamento</strong> — confirma a reserva sem cartão.
            </p>
          </div>
        )}

        {viagem.numero_voo && (
          <div className="mt-4">
            <PainelVoo viagem={viagem} />
          </div>
        )}

        {['empresa_confirmada', 'motorista_atribuido', 'motorista_a_caminho', 'motorista_chegou', 'passageiro_embarcou', 'viagem_em_andamento'].includes(viagem.status) && (
          <div className="mt-4">
            <MapaCorrida
              origemLat={viagem.origem_lat}
              origemLng={viagem.origem_lng}
              destinoLat={viagem.destino_lat}
              destinoLng={viagem.destino_lng}
              motoristaLat={viagem.motorista_lat}
              motoristaLng={viagem.motorista_lng}
              legenda={
                viagem.motorista_lat
                  ? 'Motorista no mapa, a caminho do embarque.'
                  : 'Rota da corrida. A posição do motorista aparece quando ele sai.'
              }
            />
          </div>
        )}

        {ehHourly(viagem) && (
          <div className="mt-4 space-y-4">
            <HourlyResumo viagem={viagem} papel="cliente" />
            <ParadasHourlyCliente viagem={viagem} />
          </div>
        )}

        <section className="viagem-detalhe-secao">
          <h2 className="viagem-detalhe-secao-titulo">{t('cliente.viagens.quando')}</h2>
          <p className="fonte-display viagem-detalhe-quando">
            {formatarData(viagem.data_viagem, locale)} · {viagem.horario}
          </p>
        </section>

        <section className="viagem-detalhe-secao">
          <h2 className="viagem-detalhe-secao-titulo">{t('cliente.viagens.rota')}</h2>
          <div className="viagem-detalhe-trajeto">
            <div className="viagem-detalhe-ponto">
              <span className="viagem-detalhe-marca" aria-hidden />
              <div>
                <p className="viagem-detalhe-rotulo">{t('cliente.viagens.embarque')}</p>
                <p className="viagem-detalhe-endereco">{viagem.origem}</p>
              </div>
            </div>
            <div className="viagem-detalhe-ponto">
              <span className="viagem-detalhe-marca viagem-detalhe-marca--fim" aria-hidden />
              <div>
                <p className="viagem-detalhe-rotulo">{t('cliente.viagens.destino')}</p>
                <p className="viagem-detalhe-endereco">{viagem.destino}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="viagem-detalhe-secao">
          <h2 className="viagem-detalhe-secao-titulo">{t('cliente.viagens.servico')}</h2>
          <div className="viagem-detalhe-grade">
            <Info label="Categoria" valor={categoria?.nome ?? '—'} />
            <Info label={t('cliente.viagens.passageiros')} valor={String(viagem.passageiros)} />
            <Info label={t('cliente.viagens.preco')} valor={formatarMoeda(viagem.preco_total, locale)} />
            <Info label="Passageiro" valor={viagem.nome_passageiro ?? usuario?.nome ?? '—'} />
            {viagem.malas != null && <Info label="Malas" valor={String(viagem.malas)} />}
            {viagem.numero_voo && <Info label="Voo" valor={viagem.numero_voo} />}
            {viagem.observacoes && (
              <div className="viagem-detalhe-largo">
                <Info label="Observações" valor={viagem.observacoes} />
              </div>
            )}
          </div>
        </section>

        <section className="viagem-detalhe-secao">
          <h2 className="viagem-detalhe-secao-titulo">{t('cliente.viagens.equipe')}</h2>
          <div className="viagem-detalhe-grade">
            <Info label="Empresa" valor={empresa?.nome_comercial ?? 'Aguardando'} />
            <div>
              <p className="text-xs uppercase tracking-wide text-[var(--color-slate)]">Motorista</p>
              {motorista ? (
                <div className="mt-1 flex items-center gap-3">
                  <FotoPerfilCliente
                    url={motorista.foto_url}
                    nome={motorista.nome}
                    tamanho="corrida"
                  />
                  <p className="font-medium">{motorista.nome}</p>
                </div>
              ) : (
                <p className="mt-1 font-medium">—</p>
              )}
            </div>
            <Info
              label="Veículo"
              valor={
                veiculo
                  ? `${veiculo.marca} ${veiculo.modelo}${veiculo.placa ? ` · ${veiculo.placa}` : ''}`
                  : '—'
              }
            />
          </div>
          {!empresa && !motorista && (
            <p className="viagem-detalhe-nota">{t('cliente.viagens.aguardandoEquipe')}</p>
          )}
        </section>
      </div>

      {precisaAvaliar && (
        <form
          ref={blocoAvaliacaoRef}
          className="cartao space-y-3 viagem-avaliacao"
          onSubmit={handleAvaliar}
        >
          <div>
            <h2 className="fonte-display text-2xl viagem-avaliacao-titulo">Avaliação</h2>
            <p className="viagem-avaliacao-sub">
              Sua viagem terminou. Toque nas estrelas (1 a 5) para avaliar empresa, motorista e
              serviço.
            </p>
          </div>
          <AvaliacaoEstrelas rotulo="Empresa" valor={notaEmpresa} aoMudar={setNotaEmpresa} />
          <AvaliacaoEstrelas
            rotulo="Motorista"
            valor={notaMotorista}
            aoMudar={setNotaMotorista}
          />
          <AvaliacaoEstrelas rotulo="Serviço" valor={notaServico} aoMudar={setNotaServico} />
          <textarea
            className="campo"
            placeholder="Comentário (opcional)"
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
            rows={3}
          />
          <button type="submit" className="btn-primario">
            Enviar avaliação
          </button>
        </form>
      )}

      {viagem.status === 'viagem_finalizada' && jaAvaliou && avaliacaoFeita && (
        <div className="cartao viagem-avaliacao">
          <h2 className="fonte-display text-2xl viagem-avaliacao-titulo">Avaliação</h2>
          <div className="viagem-avaliacao-feita mt-3">
            <strong>Obrigado! Você já avaliou esta viagem.</strong>
            <span>
              Empresa {avaliacaoFeita.nota_empresa} · Motorista {avaliacaoFeita.nota_motorista} ·
              Serviço {avaliacaoFeita.nota_servico}
            </span>
          </div>
          <AvaliacaoEstrelas
            rotulo="Empresa"
            valor={avaliacaoFeita.nota_empresa}
            aoMudar={() => undefined}
            desabilitado
          />
          <AvaliacaoEstrelas
            rotulo="Motorista"
            valor={avaliacaoFeita.nota_motorista}
            aoMudar={() => undefined}
            desabilitado
          />
          <AvaliacaoEstrelas
            rotulo="Serviço"
            valor={avaliacaoFeita.nota_servico}
            aoMudar={() => undefined}
            desabilitado
          />
        </div>
      )}

      <div className="cartao">
        <h2 className="fonte-display text-2xl">Histórico</h2>
        <ul className="mt-3 space-y-2">
          {historicos.length === 0 && (
            <li className="text-sm text-[var(--color-slate)]">Sem eventos ainda.</li>
          )}
          {historicos.map((h) => (
            <li key={h.id} className="text-sm text-[var(--color-slate)]">
              <BadgeStatus status={h.status_novo} />{' '}
              <span className="ml-2">{new Date(h.created_at).toLocaleString('pt-BR')}</span>
            </li>
          ))}
        </ul>
      </div>

      {!['viagem_finalizada', 'cancelada', 'expired', 'passageiro_embarcou', 'viagem_em_andamento'].includes(
        viagem.status,
      ) && (
        <form className="cartao space-y-3" onSubmit={pedirConfirmacaoCancelamento}>
          <h2 className="fonte-display text-2xl">{t('cliente.viagens.cancelarSecao')}</h2>
          <input
            className="campo"
            placeholder={t('cliente.viagens.cancelarMotivo')}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
          />
          <button type="submit" className="btn-perigo">
            {t('cliente.viagens.cancelarBotao')}
          </button>
        </form>
      )}

      {msg && <p className="text-sm text-[var(--color-success)]">{msg}</p>}

      {confirmandoCancelamento && (
        <DialogoConfirmacao
          titulo={t('cliente.viagens.cancelarTitulo')}
          mensagem={t('cliente.viagens.cancelarTexto', { codigo: viagem.codigo })}
          rotuloConfirmar={t('cliente.viagens.cancelarConfirmar')}
          rotuloCancelar={t('comum.voltar')}
          perigo
          aoConfirmar={confirmarCancelamento}
          aoCancelar={() => setConfirmandoCancelamento(false)}
        />
      )}
    </div>
  )
}

function Info({ label, valor }: { label: string; valor: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-[var(--color-slate)]">{label}</p>
      <p className="mt-1 font-medium">{valor}</p>
    </div>
  )
}
