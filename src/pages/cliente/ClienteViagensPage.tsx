import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarPlus, ChevronRight, Users } from 'lucide-react'
import { BadgeStatus } from '@/components/BadgeStatus'
import { useAuth } from '@/contexts/AuthContext'
import type { ChaveTraducao } from '@/i18n/mensagens'
import { usarIdioma } from '@/i18n/usarIdioma'
import { separarAgendamentos, viagemEmAndamento } from '@/services/agendamentoCliente'
import { useDemoStore } from '@/store/demoStore'
import type { Viagem } from '@/types'
import { formatarData, formatarMoeda } from '@/utils/format'
import { CartaoReservaCliente } from './CartaoReservaCliente'
import './ClienteViagensPage.css'

const POR_PAGINA = 10

const GRUPOS_HISTORICO: { chave: ChaveTraducao; filtro: (v: Viagem) => boolean }[] = [
  {
    chave: 'cliente.viagens.grupoConcluidas',
    filtro: (v) => v.status === 'viagem_finalizada',
  },
  {
    chave: 'cliente.viagens.grupoCanceladas',
    filtro: (v) => v.status === 'cancelada' || v.status === 'expired',
  },
]

export function ClienteViagensPage() {
  const { usuario } = useAuth()
  const { t, locale } = usarIdioma()
  const todasViagens = useDemoStore((s) => s.viagens)
  const avaliacoes = useDemoStore((s) => s.avaliacoes)
  const empresas = useDemoStore((s) => s.empresas)
  const motoristas = useDemoStore((s) => s.motoristas)
  const categorias = useDemoStore((s) => s.categorias)
  const [visiveis, setVisiveis] = useState<Record<string, number>>({})
  const [abertos, setAbertos] = useState<Record<string, boolean>>({})

  const viagens = useMemo(
    () => todasViagens.filter((v) => v.cliente_id === usuario?.id),
    [todasViagens, usuario?.id],
  )
  const { proxima, outras, historico } = useMemo(() => separarAgendamentos(viagens), [viagens])
  const idsAvaliados = useMemo(
    () => new Set(avaliacoes.map((a) => a.viagem_id)),
    [avaliacoes],
  )

  const mapaCategorias = useMemo(() => new Map(categorias.map((c) => [c.id, c.nome])), [categorias])
  const mapaEmpresas = useMemo(
    () => new Map(empresas.map((e) => [e.id, e.nome_comercial])),
    [empresas],
  )
  const mapaMotoristas = useMemo(() => new Map(motoristas.map((m) => [m.id, m.nome])), [motoristas])

  const emAndamento = proxima ? viagemEmAndamento(proxima) : false
  const totalPainel = outras.length + historico.length

  function limiteGrupo(chave: string) {
    return visiveis[chave] ?? POR_PAGINA
  }

  function verMais(chave: string) {
    setVisiveis((atual) => ({
      ...atual,
      [chave]: (atual[chave] ?? POR_PAGINA) + POR_PAGINA,
    }))
  }

  function grupoAberto(chave: string) {
    return abertos[chave] ?? true
  }

  function alternarGrupo(chave: string) {
    setAbertos((atual) => ({
      ...atual,
      [chave]: !(atual[chave] ?? true),
    }))
  }

  return (
    <div className="cliente-agenda animar-entrada">
      <div className="cliente-agenda-topo">
        <div>
          <p className="cliente-agenda-olho">{t('cliente.viagens.olho')}</p>
          <h1 className="fonte-display cliente-agenda-titulo">{t('cliente.viagens.titulo')}</h1>
          <p className="cliente-agenda-sub">{t('cliente.viagens.sub')}</p>
        </div>
        <Link to="/app/reservar" className="cliente-viagens-nova">
          <CalendarPlus size={16} />
          {t('cliente.viagens.nova')}
        </Link>
      </div>

      {proxima ? (
        <ProximoAgendamento
          viagem={proxima}
          emAndamento={emAndamento}
          categoria={mapaCategorias.get(proxima.categoria_id)}
          empresa={proxima.empresa_id ? mapaEmpresas.get(proxima.empresa_id) : undefined}
          motorista={proxima.motorista_id ? mapaMotoristas.get(proxima.motorista_id) : undefined}
          locale={locale}
        />
      ) : (
        <section className="cliente-agenda-vazio">
          <p className="cliente-agenda-vazio-titulo">{t('cliente.viagens.vazio')}</p>
          <p className="cliente-agenda-vazio-texto">{t('cliente.viagens.vazioTexto')}</p>
          <Link to="/app/reservar" className="cliente-viagens-nova">
            {t('cliente.viagens.vazioAcao')}
          </Link>
        </section>
      )}

      <details className="cliente-agenda-outras">
        <summary>
          <span>{t('cliente.viagens.historico')}</span>
          <span className="cliente-agenda-outras-qtd">{totalPainel}</span>
        </summary>
        <p className="cliente-agenda-nota">{t('cliente.viagens.historicoTexto')}</p>

        {totalPainel === 0 ? (
          <p className="cliente-viagens-vazio">{t('cliente.viagens.historicoVazio')}</p>
        ) : (
          <div className="cliente-agenda-historico-corpo">
            {outras.length > 0 && (
              <section className="cliente-historico-secao">
                <button
                  type="button"
                  className="cliente-historico-topo"
                  onClick={() => alternarGrupo('ativas')}
                  aria-expanded={grupoAberto('ativas')}
                >
                  <h2 className="cliente-viagens-grupo-titulo">
                    {t('cliente.viagens.outras')} ({outras.length})
                  </h2>
                  <em>{grupoAberto('ativas') ? 'Minimizar' : 'Abrir'}</em>
                </button>
                {grupoAberto('ativas') && (
                  <div className="cliente-viagens-lista">
                    {outras.map((viagem) => (
                      <CartaoReservaCliente
                        key={viagem.id}
                        viagem={viagem}
                        categoria={mapaCategorias.get(viagem.categoria_id)}
                        empresa={
                          viagem.empresa_id ? mapaEmpresas.get(viagem.empresa_id) : undefined
                        }
                        motorista={
                          viagem.motorista_id
                            ? mapaMotoristas.get(viagem.motorista_id)
                            : undefined
                        }
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {historico.length > 0 && (
              <div className="cliente-agenda-historico-passadas">
                <p className="cliente-viagens-grupo-titulo">
                  {t('cliente.viagens.historicoPassadas')}
                </p>
                {GRUPOS_HISTORICO.map((grupo) => {
                  const lista = historico.filter(grupo.filtro)
                  if (lista.length === 0) return null
                  const aberto = grupoAberto(grupo.chave)
                  const limite = limiteGrupo(grupo.chave)
                  const visivel = lista.slice(0, limite)
                  const temMais = lista.length > limite
                  return (
                    <section key={grupo.chave} className="cliente-historico-secao">
                      <button
                        type="button"
                        className="cliente-historico-topo"
                        onClick={() => alternarGrupo(grupo.chave)}
                        aria-expanded={aberto}
                      >
                        <h2 className="cliente-viagens-grupo-titulo">
                          {t(grupo.chave)} ({lista.length})
                        </h2>
                        <em>{aberto ? 'Minimizar' : 'Abrir'}</em>
                      </button>
                      {aberto && (
                        <>
                          <div className="cliente-viagens-lista">
                            {visivel.map((viagem) => (
                              <CartaoReservaCliente
                                key={viagem.id}
                                viagem={viagem}
                                categoria={mapaCategorias.get(viagem.categoria_id)}
                                empresa={
                                  viagem.empresa_id
                                    ? mapaEmpresas.get(viagem.empresa_id)
                                    : undefined
                                }
                                motorista={
                                  viagem.motorista_id
                                    ? mapaMotoristas.get(viagem.motorista_id)
                                    : undefined
                                }
                                pedirAvaliacao={
                                  viagem.status === 'viagem_finalizada' &&
                                  Boolean(viagem.empresa_id) &&
                                  !idsAvaliados.has(viagem.id)
                                }
                              />
                            ))}
                          </div>
                          {temMais && (
                            <button
                              type="button"
                              className="cliente-historico-ver-mais"
                              onClick={() => verMais(grupo.chave)}
                            >
                              {t('comum.verMais')}
                            </button>
                          )}
                        </>
                      )}
                    </section>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </details>
    </div>
  )
}

function ProximoAgendamento({
  viagem,
  emAndamento,
  categoria,
  empresa,
  motorista,
  locale,
}: {
  viagem: Viagem
  emAndamento: boolean
  categoria?: string
  empresa?: string
  motorista?: string
  locale: string
}) {
  const { t } = usarIdioma()
  const { usuario } = useAuth()
  const simularPagamentoEDistribuir = useDemoStore((s) => s.simularPagamentoEDistribuir)
  const [pagando, setPagando] = useState(false)
  const [msg, setMsg] = useState('')
  const faltaPagamento =
    viagem.payment_status !== 'paid' &&
    (viagem.status === 'pending_payment' || viagem.payment_status === 'pending_payment')
  const podeSimular = faltaPagamento

  return (
    <section className="cliente-agenda-proxima" aria-labelledby="proximo-agendamento">
      <div className="cliente-agenda-proxima-topo">
        <p id="proximo-agendamento" className="cliente-agenda-selo">
          {emAndamento ? t('cliente.viagens.andamento') : t('cliente.viagens.proximo')}
        </p>
        <BadgeStatus status={viagem.status} />
      </div>
      <p className="cliente-agenda-explicacao">
        {emAndamento ? t('cliente.viagens.andamentoTexto') : t('cliente.viagens.proximoTexto')}
      </p>

      <div className="cliente-agenda-bloco">
        <p className="cliente-agenda-bloco-rotulo">{t('cliente.viagens.quando')}</p>
        <p className="fonte-display cliente-agenda-quando">
          {formatarData(viagem.data_viagem, locale)}
          <span> · {viagem.horario}</span>
        </p>
      </div>

      <div className="cliente-agenda-bloco">
        <p className="cliente-agenda-bloco-rotulo">{t('cliente.viagens.rota')}</p>
        <div className="cliente-agenda-trajeto">
          <div className="cliente-agenda-ponto">
            <span className="cliente-agenda-marca" aria-hidden />
            <div>
              <p className="cliente-agenda-rotulo">{t('cliente.viagens.embarque')}</p>
              <p className="cliente-agenda-endereco">{viagem.origem}</p>
            </div>
          </div>
          <div className="cliente-agenda-ponto">
            <span className="cliente-agenda-marca cliente-agenda-marca--fim" aria-hidden />
            <div>
              <p className="cliente-agenda-rotulo">{t('cliente.viagens.destino')}</p>
              <p className="cliente-agenda-endereco">{viagem.destino}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="cliente-agenda-chips">
        <div className="cliente-agenda-chip">
          <span className="cliente-agenda-chip-rotulo">{t('cliente.viagens.servico')}</span>
          <strong>
            {viagem.codigo}
            {categoria ? ` · ${categoria}` : ''}
          </strong>
        </div>
        <div className="cliente-agenda-chip">
          <span className="cliente-agenda-chip-rotulo">{t('cliente.viagens.passageiros')}</span>
          <strong className="cliente-agenda-chip-linha">
            <Users size={14} aria-hidden />
            {viagem.passageiros}
          </strong>
        </div>
        <div className="cliente-agenda-chip">
          <span className="cliente-agenda-chip-rotulo">{t('cliente.viagens.preco')}</span>
          <strong>{formatarMoeda(viagem.preco_total, locale)}</strong>
        </div>
      </div>

      <div className="cliente-agenda-equipe">
        <p className="cliente-agenda-bloco-rotulo">{t('cliente.viagens.equipe')}</p>
        {empresa || motorista ? (
          <p className="cliente-agenda-equipe-texto">
            {empresa ? `${t('comum.empresa')}: ${empresa}` : null}
            {empresa && motorista ? ' · ' : null}
            {motorista ? `${t('comum.motorista')}: ${motorista}` : null}
          </p>
        ) : (
          <p className="cliente-agenda-equipe-texto">{t('cliente.viagens.aguardandoEquipe')}</p>
        )}
      </div>

      {faltaPagamento && <p className="cliente-agenda-aviso">{t('cliente.viagens.pagar')}</p>}
      {msg && <p className="cliente-agenda-aviso">{msg}</p>}

      {podeSimular && (
        <button
          type="button"
          className="btn-ouro w-full"
          disabled={pagando || !usuario}
          onClick={() => {
            if (!usuario) return
            setPagando(true)
            setMsg('')
            void simularPagamentoEDistribuir(viagem.id, usuario.id)
              .then(() => setMsg('Pagamento simulado. Corrida liberada para as empresas.'))
              .catch((err) =>
                setMsg(err instanceof Error ? err.message : 'Erro ao simular pagamento'),
              )
              .finally(() => setPagando(false))
          }}
        >
          {pagando ? 'Processando...' : 'Simular pagamento'}
        </button>
      )}

      <Link to={`/app/viagens/${viagem.id}`} className="cliente-agenda-ver-btn">
        {t('cliente.viagens.ver')}
        <ChevronRight size={18} />
      </Link>
    </section>
  )
}
