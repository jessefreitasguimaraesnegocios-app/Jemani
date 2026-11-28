import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { BadgeStatus } from '@/components/BadgeStatus'
import { FotoPerfilCliente } from '@/components/FotoPerfilCliente'
import { ModalFinalizarViagem } from '@/components/ModalFinalizarViagem'
import { useAuth } from '@/contexts/AuthContext'
import { SLUG_SHIELD } from '@/data/seed'
import { usarIdioma } from '@/i18n/usarIdioma'
import { motoristaLivreNoHorario, veiculoLivreNoHorario } from '@/services/atendimentoEmpresa'
import { useDemoStore } from '@/store/demoStore'
import { formatarData, formatarMoeda } from '@/utils/format'

export function EmpresaViagemDetalhePage() {
  const { id } = useParams()
  const { usuario } = useAuth()
  const empresa = useDemoStore((s) => s.obterEmpresaDoUsuario(usuario?.id ?? ''))
  const viagem = useDemoStore((s) => s.viagens.find((v) => v.id === id))
  const todosMotoristas = useDemoStore((s) => s.motoristas)
  const todosVeiculos = useDemoStore((s) => s.veiculos)
  const categorias = useDemoStore((s) => s.categorias)
  const perfis = useDemoStore((s) => s.perfis)
  const viagens = useDemoStore((s) => s.viagens)
  const agendamentos = useDemoStore((s) => s.agendamentosVeiculo)
  const { t } = usarIdioma()
  const corridaShield = useMemo(
    () => categorias.find((c) => c.id === viagem?.categoria_id)?.slug === SLUG_SHIELD,
    [categorias, viagem?.categoria_id],
  )
  const motoristas = useMemo(
    () =>
      todosMotoristas.filter((m) => {
        if (m.empresa_id !== empresa?.id || m.status === 'inativo') return false
        if (corridaShield && !m.eh_categoria_shield) return false
        if (!viagem) return true
        return motoristaLivreNoHorario({ motoristaId: m.id, viagem, viagens })
      }),
    [todosMotoristas, empresa?.id, corridaShield, viagem, viagens],
  )
  const veiculos = useMemo(() => {
    if (!viagem || !empresa) return []
    return todosVeiculos.filter((v) => {
      if (v.empresa_id !== empresa.id || v.status === 'inativo') return false
      if (v.categoria_id !== viagem.categoria_id) return false
      if (v.capacidade < viagem.passageiros) return false
      return veiculoLivreNoHorario({
        veiculoId: v.id,
        viagem,
        viagens,
        agendamentos,
      })
    })
  }, [todosVeiculos, empresa, viagem, viagens, agendamentos])
  const atribuirEquipe = useDemoStore((s) => s.atribuirEquipe)
  const solicitarFinalizacao = useDemoStore((s) => s.solicitarFinalizacao)
  const confirmarFinalizacao = useDemoStore((s) => s.confirmarFinalizacao)

  const [motoristaId, setMotoristaId] = useState('')
  const [veiculoId, setVeiculoId] = useState('')
  const [trocarMotorista, setTrocarMotorista] = useState(false)
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState('')
  const [mostrarFinalizar, setMostrarFinalizar] = useState(false)
  const [finalizando, setFinalizando] = useState(false)

  const veiculoReservado = viagem?.veiculo_id
    ? todosVeiculos.find((v) => v.id === viagem.veiculo_id)
    : undefined

  useEffect(() => {
    if (!viagem) return
    if (viagem.veiculo_id) setVeiculoId(viagem.veiculo_id)
    const fixo = veiculoReservado?.motorista_fixo_id
    if (fixo && motoristas.some((m) => m.id === fixo)) {
      setMotoristaId((atual) => atual || fixo)
    }
  }, [viagem, veiculoReservado?.motorista_fixo_id, motoristas])

  if (!empresa || !viagem || (viagem.empresa_id && viagem.empresa_id !== empresa.id)) {
    return (
      <div className="cartao">
        Viagem não encontrada. <Link to="/empresa/viagens">Voltar</Link>
      </div>
    )
  }

  const cat = categorias.find((c) => c.id === viagem.categoria_id)
  const cliente = perfis.find((p) => p.id === viagem.cliente_id)
  const motoristaAtual = todosMotoristas.find((m) => m.id === viagem.motorista_id)
  const veiculoAtual = todosVeiculos.find((v) => v.id === viagem.veiculo_id)
  const nomeCliente = cliente?.nome ?? viagem.nome_passageiro ?? 'Cliente'

  function handleAtribuir(e: FormEvent) {
    e.preventDefault()
    setErro('')
    setOk('')
    try {
      atribuirEquipe(viagem!.id, motoristaId, viagem!.veiculo_id || veiculoId)
      setTrocarMotorista(false)
      setOk('Motorista confirmado')
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro')
    }
  }

  function abrirFinalizacao() {
    const check = solicitarFinalizacao(viagem!.id)
    if (!check.ok) {
      setErro(check.mensagem)
      return
    }
    setMostrarFinalizar(true)
  }

  function concluirFinalizacao() {
    if (!usuario) return
    setFinalizando(true)
    setErro('')
    try {
      confirmarFinalizacao(viagem!.id, usuario.id, true)
      setOk('Viagem finalizada com checagem dupla')
      setMostrarFinalizar(false)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro')
    } finally {
      setFinalizando(false)
    }
  }

  return (
    <div className="animar-entrada space-y-4">
      <Link to="/empresa/viagens" className="text-sm text-[var(--color-gold-deep)]">
        ← Histórico
      </Link>
      <div className="cartao">
        <div className="flex flex-wrap justify-between gap-2">
          <h1 className="fonte-display text-3xl">{viagem.codigo}</h1>
          <BadgeStatus status={viagem.status} />
        </div>
        <div className="mt-4 flex items-center gap-3">
          <FotoPerfilCliente url={cliente?.avatar_url} nome={nomeCliente} tamanho="corrida" />
          <div className="text-sm">
            <p className="rotulo">Cliente</p>
            <p className="font-medium">{nomeCliente}</p>
            {cliente?.telefone && <p className="text-[var(--color-slate)]">{cliente.telefone}</p>}
          </div>
        </div>
        <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          <p>
            {viagem.origem} → {viagem.destino}
          </p>
          <p>
            {formatarData(viagem.data_viagem)} · {viagem.horario}
          </p>
          <p>Categoria: {cat?.nome}</p>
          <p>Passageiros: {viagem.passageiros}</p>
          {viagem.malas != null && <p>Malas: {viagem.malas}</p>}
          {viagem.numero_voo && <p>Voo: {viagem.numero_voo}</p>}
          {viagem.nome_passageiro && <p>Passageiro: {viagem.nome_passageiro}</p>}
          {viagem.observacoes && <p className="sm:col-span-2">Obs.: {viagem.observacoes}</p>}
          <p>Total: {formatarMoeda(viagem.preco_total)}</p>
          <p>Empresa recebe: {formatarMoeda(viagem.valor_empresa)}</p>
          <p>Comissão: {formatarMoeda(viagem.valor_plataforma)}</p>
          <p>Motorista: {motoristaAtual?.nome ?? '—'}</p>
          <p>
            Veículo:{' '}
            {veiculoAtual ? `${veiculoAtual.marca} ${veiculoAtual.modelo}` : '—'}
          </p>
        </div>
      </div>

      {viagem.status === 'motorista_atribuido' && !trocarMotorista && (
        <div className="cartao">
          <button type="button" className="btn-secundario" onClick={() => setTrocarMotorista(true)}>
            {t('empresa.viagem.trocarMotorista')}
          </button>
        </div>
      )}

      {(viagem.status === 'empresa_confirmada' || trocarMotorista) && (
        <form className="cartao space-y-3" onSubmit={handleAtribuir}>
          <h2 className="fonte-display text-2xl">
            {viagem.veiculo_id ? t('empresa.viagem.soMotorista') : 'Selecionar motorista e veículo'}
          </h2>
          {veiculoReservado && (
            <p className="text-sm">
              {t('comum.veiculo')}: {veiculoReservado.marca} {veiculoReservado.modelo}
              {veiculoReservado.placa ? ` · ${veiculoReservado.placa}` : ''}
            </p>
          )}
          <div>
            <label className="rotulo">Motorista</label>
            <select
              className="campo"
              value={motoristaId}
              onChange={(e) => setMotoristaId(e.target.value)}
              required
              disabled={motoristas.length === 0}
            >
              <option value="">
                {corridaShield && motoristas.length === 0
                  ? 'Nenhum motorista Shield disponível'
                  : 'Selecione'}
              </option>
              {motoristas.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome} · CNH {m.categoria_cnh}
                  {m.eh_categoria_shield ? ' · Shield' : ''}
                  {veiculoReservado?.motorista_fixo_id === m.id ? ' · fixo' : ''}
                </option>
              ))}
            </select>
            {corridaShield && (
              <p className="mt-1 text-xs text-[var(--color-slate)]">
                Corrida JEMANI SHIELD: só motorista marcado como Shield pode assumir.
              </p>
            )}
          </div>
          {!viagem.veiculo_id && (
            <div>
              <label className="rotulo">Veículo</label>
              <select
                className="campo"
                value={veiculoId}
                onChange={(e) => setVeiculoId(e.target.value)}
                required
                disabled={veiculos.length === 0}
              >
                <option value="">
                  {veiculos.length === 0 ? 'Nenhum veículo disponível' : 'Selecione'}
                </option>
                {veiculos.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.marca} {v.modelo} · {v.capacidade} lugares · {v.placa}
                  </option>
                ))}
              </select>
              {veiculos.length === 0 && (
                <p className="mt-1 text-xs text-[var(--color-danger)]">
                  Nenhum {cat?.nome} livre nesse horário com capacidade para {viagem.passageiros}{' '}
                  passageiro(s).
                </p>
              )}
            </div>
          )}
          <button type="submit" className="btn-ouro">
            Confirmar motorista
          </button>
        </form>
      )}

      {viagem.status === 'viagem_em_andamento' && (
        <div className="cartao">
          <h2 className="fonte-display text-2xl">Finalizar corrida</h2>
          <p className="mt-1 text-sm text-[var(--color-slate)]">
            Exige confirmação em duas etapas para evitar clique acidental.
          </p>
          <button type="button" className="btn-ouro mt-3" onClick={abrirFinalizacao}>
            Finalizar viagem
          </button>
        </div>
      )}

      {mostrarFinalizar && (
        <ModalFinalizarViagem
          viagem={viagem}
          clienteNome={perfis.find((p) => p.id === viagem.cliente_id)?.nome}
          empresaNome={empresa.nome_comercial}
          veiculoLabel={
            veiculoAtual ? `${veiculoAtual.marca} ${veiculoAtual.modelo}` : undefined
          }
          onCancelar={() => setMostrarFinalizar(false)}
          onConfirmar={concluirFinalizacao}
          carregando={finalizando}
        />
      )}

      {erro && <p className="text-sm text-[var(--color-danger)]">{erro}</p>}
      {ok && <p className="text-sm text-[var(--color-success)]">{ok}</p>}
    </div>
  )
}
