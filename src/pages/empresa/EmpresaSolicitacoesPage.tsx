import { useState } from 'react'
import { Link } from 'react-router-dom'
import { OpcoesAceiteAutomatico } from '@/components/AceiteAutomaticoEmpresa'
import { DialogoConfirmacao } from '@/components/DialogoConfirmacao'
import { useAuth } from '@/contexts/AuthContext'
import { usarIdioma } from '@/i18n/usarIdioma'
import { empresaPodeAtenderCorrida } from '@/services/atendimentoEmpresa'
import { useDemoStore } from '@/store/demoStore'
import { formatarData, formatarMoeda } from '@/utils/format'

export function EmpresaSolicitacoesPage() {
  const { t } = usarIdioma()
  const { usuario } = useAuth()
  const empresa = useDemoStore((s) => s.obterEmpresaDoUsuario(usuario?.id ?? ''))
  const atribuicoes = useDemoStore((s) => s.atribuicoes)
  const viagens = useDemoStore((s) => s.viagens)
  const categorias = useDemoStore((s) => s.categorias)
  const veiculos = useDemoStore((s) => s.veiculos)
  const agendamentos = useDemoStore((s) => s.agendamentosVeiculo)
  const aceitarViagem = useDemoStore((s) => s.aceitarViagem)
  const recusarViagem = useDemoStore((s) => s.recusarViagem)
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState('')
  const [recusandoId, setRecusandoId] = useState<string | null>(null)

  if (!empresa) return <div className="cartao">{t('hist.empresaAusente')}</div>

  const ofertas = (() => {
    const vistas = new Set<string>()
    const lista: { atribuicao: (typeof atribuicoes)[number]; viagem: (typeof viagens)[number] }[] = []
    for (const a of atribuicoes) {
      if (a.empresa_id !== empresa.id || a.status !== 'oferecida') continue
      if (vistas.has(a.viagem_id)) continue
      const viagem = viagens.find((v) => v.id === a.viagem_id)
      if (!viagem || !['aguardando_empresa', 'oferta_enviada', 'paid'].includes(viagem.status))
        continue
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
      vistas.add(a.viagem_id)
      lista.push({ atribuicao: a, viagem })
    }
    return lista
  })()

  const viagemRecusando = recusandoId
    ? ofertas.find((item) => item.viagem.id === recusandoId)?.viagem
    : undefined

  async function aceitar(viagemId: string) {
    setErro('')
    setOk('')
    try {
      const aceita = await aceitarViagem(viagemId, empresa!.id)
      const carro = veiculos.find((item) => item.id === aceita.veiculo_id)
      const nomeCarro = carro ? `${carro.marca} ${carro.modelo}` : t('comum.veiculo')
      if (aceita.motorista_id) {
        const nome =
          useDemoStore.getState().motoristas.find((item) => item.id === aceita.motorista_id)?.nome ??
          t('comum.motorista')
        setOk(t('empresa.solicitacoes.aceitaFixa', { veiculo: nomeCarro, motorista: nome }))
        return
      }
      setOk(t('empresa.solicitacoes.aceitaVeiculo', { veiculo: nomeCarro }))
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao aceitar')
    }
  }

  async function confirmarRecusa() {
    if (!recusandoId) return
    try { await recusarViagem(recusandoId, empresa!.id) }
    catch (err) { setErro(err instanceof Error ? err.message : 'Erro ao recusar'); return }
    setRecusandoId(null)
    setOk(t('empresa.solicitacoes.recusada'))
  }

  return (
    <div className="animar-entrada space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="fonte-display text-3xl">{t('empresa.solicitacoes.titulo')}</h1>
        <OpcoesAceiteAutomatico key={empresa.id} empresaId={empresa.id} />
      </div>
      {erro && <p className="text-sm text-[var(--color-danger)]">{erro}</p>}
      {ok && <p className="text-sm text-[var(--color-success)]">{ok}</p>}
      {ofertas.length === 0 && (
        <div className="cartao text-[var(--color-slate)]">
          Nenhuma solicitação disponível no momento.
        </div>
      )}
      {ofertas.map(({ viagem }) => {
        if (!viagem) return null
        const cat = categorias.find((c) => c.id === viagem.categoria_id)
        return (
          <div key={viagem.id} className="cartao space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs uppercase tracking-wide text-[var(--color-gold-deep)]">
                  Nova solicitação
                </p>
                {viagem.canal_reserva === 'direta' && <p>{t('direta.rotulo')} · {viagem.empresa_destino_nome}</p>}
                <h2 className="fonte-display text-3xl">{viagem.codigo}</h2>
              </div>
            </div>
            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <p>
                <span className="text-[var(--color-slate)]">Origem:</span> {viagem.origem}
              </p>
              <p>
                <span className="text-[var(--color-slate)]">Destino:</span> {viagem.destino}
              </p>
              <p>
                <span className="text-[var(--color-slate)]">Data:</span>{' '}
                {formatarData(viagem.data_viagem)}
              </p>
              <p>
                <span className="text-[var(--color-slate)]">Horário:</span> {viagem.horario}
              </p>
              <p>
                <span className="text-[var(--color-slate)]">Passageiros:</span> {viagem.passageiros}
              </p>
              <p>
                <span className="text-[var(--color-slate)]">Categoria:</span> {cat?.nome}
              </p>
              <p>
                <span className="text-[var(--color-slate)]">Valor:</span>{' '}
                {formatarMoeda(viagem.preco_total)}
              </p>
              <p>
                <span className="text-[var(--color-slate)]">Comissão:</span>{' '}
                {formatarMoeda(viagem.valor_plataforma)}
              </p>
              <p className="sm:col-span-2">
                <span className="text-[var(--color-slate)]">Empresa recebe:</span>{' '}
                <strong>{formatarMoeda(viagem.valor_empresa)}</strong>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-ouro" onClick={() => aceitar(viagem.id)}>
                Aceitar
              </button>
              <Link to={`/empresa/viagens/${viagem.id}`} className="btn-secundario">
                Detalhes
              </Link>
              <button
                type="button"
                className="btn-perigo"
                onClick={() => {
                  setOk('')
                  setRecusandoId(viagem.id)
                }}
              >
                Recusar
              </button>
            </div>
          </div>
        )
      })}

      {recusandoId && (
        <DialogoConfirmacao
          titulo={t('empresa.solicitacoes.recusarTitulo')}
          mensagem={t('empresa.solicitacoes.recusarTexto', {
            codigo: viagemRecusando?.codigo ?? '',
          })}
          rotuloConfirmar={t('empresa.solicitacoes.recusarConfirmar')}
          rotuloCancelar={t('comum.voltar')}
          perigo
          aoConfirmar={confirmarRecusa}
          aoCancelar={() => setRecusandoId(null)}
        />
      )}
    </div>
  )
}
