import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Check, Luggage, User } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { CampoEndereco } from '@/components/CampoEndereco'
import { SeletorCategoria3D } from '@/components/cliente/SeletorCategoria3D'
import { SeletorDataHorario } from '@/components/cliente/SeletorDataHorario'
import { useAuth } from '@/contexts/AuthContext'
import type { ChaveTraducao } from '@/i18n/mensagens'
import { usarIdioma } from '@/i18n/usarIdioma'
import { obterRotaRua, type RotaRua } from '@/services/mapasService'
import {
  hourlyConfigurado,
  listarPacotesMinutos,
  montarJanelaHourly,
  rotuloDuracao,
  type ModalidadeReserva,
} from '@/services/hourlyChauffeur'
import {
  lerAntecedenciaHoras,
  listarHorariosDisponiveis,
  primeiraDataDisponivel,
  validarAntecedenciaMinima,
} from '@/services/reservaValidacao'
import { listarEmpresasNuvem } from '@/services/nuvemCatalogo'
import { listarVeiculosNuvem } from '@/services/nuvemVeiculos'
import { useDemoStore } from '@/store/demoStore'
import type { EnderecoLocal } from '@/types'
import { enderecoEhAeroporto, enderecoProntoParaReserva } from '@/utils/endereco'
import { SLUG_SHIELD } from '@/data/seed'
import { categoriasComFrotaDisponivel } from '@/services/frotaCliente'
import { formatarCodigoCupom } from '@/utils/cupom'
import { formatarMoeda, gerarId } from '@/utils/format'
import './ReservarPage.css'

const ETAPAS: ChaveTraducao[] = [
  'reserva.etapaTrecho',
  'reserva.etapaQuando',
  'reserva.etapaCategoria',
]
const MAX_MALAS = 12
const OPCOES_PASSAGEIROS = [1, 2, 3] as const
const OPCOES_MALAS = [0, 1, 2] as const

import type { EmpresaReservaDireta } from './ReservaDiretaPage'
import { supabase } from '@/lib/supabase'
import { usarNuvemComoFonte } from '@/lib/nuvemAtiva'

export function ReservarPage({ empresaDireta }: { empresaDireta?: EmpresaReservaDireta } = {}) {
  const { t, locale } = usarIdioma()
  const { usuario } = useAuth()
  const navigate = useNavigate()
  const todasCategorias = useDemoStore((s) => s.categorias)
  const todaFrota = useDemoStore((s) => s.veiculos)
  const empresas = useDemoStore((s) => s.empresas)
  const configuracoes = useDemoStore((s) => s.configuracoes)
  const aplicarVeiculosNuvem = useDemoStore((s) => s.aplicarVeiculosNuvem)
  const aplicarEmpresasNuvem = useDemoStore((s) => s.aplicarEmpresasNuvem)
  const calcularPreco = useDemoStore((s) => s.calcularPreco)
  const calcularPrecoHourlyReserva = useDemoStore((s) => s.calcularPrecoHourlyReserva)
  const criarViagem = useDemoStore((s) => s.criarViagem)
  const regraPreco = useDemoStore((s) => s.regrasPreco.find((r) => r.ativo))
  const antecedenciaHoras = useMemo(
    () => lerAntecedenciaHoras(configuracoes),
    [configuracoes],
  )

  /** Só escolhe modalidade no 1º passo; depois fica travada até voltar. */
  const [modalidadeConfirmada, setModalidadeConfirmada] = useState(false)
  const [modalidade, setModalidade] = useState<ModalidadeReserva>('one_way')
  const [duracaoMinutos, setDuracaoMinutos] = useState(120)
  const [etapa, setEtapa] = useState(0)
  const [origemEndereco, setOrigemEndereco] = useState<EnderecoLocal | null>(null)
  const [destinoEndereco, setDestinoEndereco] = useState<EnderecoLocal | null>(null)
  const ehHourly = modalidade === 'hourly'
  const hourlyOk = hourlyConfigurado(regraPreco)
  const pacotesHourly = regraPreco ? listarPacotesMinutos(regraPreco) : [120]
  const [dataViagem, setDataViagem] = useState(() => primeiraDataDisponivel())
  const [horario, setHorario] = useState('18:00')
  const [agoraTick, setAgoraTick] = useState(() => Date.now())
  const [passageiros, setPassageiros] = useState(2)
  const [disponiveis, setDisponiveis] = useState<{ consulta: string; ids: Set<string> }>()
  const consulta = empresaDireta && etapa === 2 && origemEndereco && usarNuvemComoFonte()
    ? JSON.stringify({ p_slug: empresaDireta.slug_reservas, p_data: dataViagem, p_hora: horario,
        p_minutos: ehHourly ? duracaoMinutos : 120, p_passageiros: passageiros,
        p_lat: origemEndereco.latitude, p_lng: origemEndereco.longitude }) : ''
  useEffect(() => {
    if (!consulta || !supabase) return
    let ativa = true
    void supabase.rpc('frota_reserva_direta', JSON.parse(consulta)).then(({ data, error }) => {
      if (ativa) setDisponiveis({ consulta, ids: new Set(error ? [] : (data ?? []).map((v: { id: string }) => v.id)) })
    })
    return () => { ativa = false }
  }, [consulta])
  const veiculos = useMemo(() => empresaDireta
    ? todaFrota.filter((v) => v.empresa_id === empresaDireta.id && v.status !== 'inativo'
        && v.capacidade >= passageiros && (!consulta || (disponiveis?.consulta === consulta && disponiveis.ids.has(v.id))))
    : todaFrota, [empresaDireta, todaFrota, passageiros, consulta, disponiveis])
  const categorias = useMemo(
    () =>
      (empresaDireta ? todasCategorias.filter((c) => c.ativo && veiculos.some((v) => v.categoria_id === c.id)) : categoriasComFrotaDisponivel(todasCategorias, veiculos, empresas)).sort((a, b) => {
        if (a.slug === SLUG_SHIELD) return -1
        if (b.slug === SLUG_SHIELD) return 1
        return a.ordem - b.ordem
      }),
    [todasCategorias, veiculos, empresas, empresaDireta],
  )
  const [categoriaId, setCategoriaId] = useState('')
  const [veiculoId, setVeiculoId] = useState('')
  const [frotaEscolhida, setFrotaEscolhida] = useState(false)
  const [podeConfirmarEtapa, setPodeConfirmarEtapa] = useState(false)
  const escolherFrota = useCallback((categoria: string, veiculo?: string) => {
    setCategoriaId(categoria)
    setVeiculoId(veiculo ?? '')
    setFrotaEscolhida(true)
    setErro('')
  }, [])
  const [malas, setMalas] = useState(2)
  const [numeroVoo, setNumeroVoo] = useState('')
  const [terminal, setTerminal] = useState('')
  const [naoVouEmbarcar, setNaoVouEmbarcar] = useState(false)
  const [nomePassageiro, setNomePassageiro] = useState(usuario?.nome ?? '')
  const [telefoneContato, setTelefoneContato] = useState(usuario?.telefone ?? '')
  const [observacoes, setObservacoes] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [cupom, setCupom] = useState('')
  const tentativaCupom = useRef<{ dados: string; id: string }>(null)

  const definirOrigem = useCallback((endereco: EnderecoLocal | null) => {
    setOrigemEndereco(endereco)
    setErro('')
  }, [])
  const definirDestino = useCallback((endereco: EnderecoLocal | null) => {
    setDestinoEndereco(endereco)
    setErro('')
  }, [])

  const embarqueAeroporto = enderecoEhAeroporto(origemEndereco)
  const destinoAeroporto = enderecoEhAeroporto(destinoEndereco)
  const origemPronta = enderecoProntoParaReserva(origemEndereco).ok
  const destinoPronto = enderecoProntoParaReserva(destinoEndereco).ok

  useEffect(() => {
    if (!ehHourly) return
    if (!pacotesHourly.includes(duracaoMinutos)) {
      setDuracaoMinutos(pacotesHourly[0] ?? 120)
    }
  }, [ehHourly, pacotesHourly, duracaoMinutos])

  useEffect(() => {
    if (etapa !== 2) {
      setPodeConfirmarEtapa(false)
      return
    }
    setPodeConfirmarEtapa(false)
    const timer = window.setTimeout(() => setPodeConfirmarEtapa(true), 450)
    return () => window.clearTimeout(timer)
  }, [etapa])

  useEffect(() => {
    const irAoTopo = () => {
      const painel = document.querySelector('.layout-cliente-scroll')
      if (painel instanceof HTMLElement) {
        painel.scrollTo({ top: 0, behavior: 'auto' })
        return
      }
      window.scrollTo({ top: 0, behavior: 'auto' })
    }
    const quadro = window.requestAnimationFrame(irAoTopo)
    return () => window.cancelAnimationFrame(quadro)
  }, [etapa, modalidadeConfirmada])

  const trechoComAeroporto = embarqueAeroporto || destinoAeroporto
  const pedirDadosVoo = trechoComAeroporto && !naoVouEmbarcar

  useEffect(() => {
    if (!trechoComAeroporto) {
      setNumeroVoo('')
      setTerminal('')
      setNaoVouEmbarcar(false)
    }
  }, [trechoComAeroporto])

  useEffect(() => {
    if (naoVouEmbarcar) {
      setNumeroVoo('')
      setTerminal('')
    }
  }, [naoVouEmbarcar])

  useEffect(() => {
    const id = window.setInterval(() => setAgoraTick(Date.now()), 60_000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    let vivo = true
    void Promise.all([listarVeiculosNuvem(), listarEmpresasNuvem()]).then(([frota, remotas]) => {
      if (!vivo) return
      if (remotas.length) aplicarEmpresasNuvem(remotas)
      if (frota.length) aplicarVeiculosNuvem(frota)
    })
    return () => {
      vivo = false
    }
  }, [aplicarVeiculosNuvem, aplicarEmpresasNuvem])

  const agora = useMemo(() => new Date(agoraTick), [agoraTick])
  const dataMinima = useMemo(
    () => primeiraDataDisponivel(agora, undefined, 14, antecedenciaHoras),
    [agora, antecedenciaHoras],
  )
  const horariosDisponiveis = useMemo(
    () => listarHorariosDisponiveis(dataViagem, agora, undefined, 15, antecedenciaHoras),
    [dataViagem, agora, antecedenciaHoras],
  )

  useEffect(() => {
    if (dataViagem < dataMinima) {
      setDataViagem(dataMinima)
      return
    }
    if (horariosDisponiveis.length === 0) {
      const proxima = primeiraDataDisponivel(agora)
      if (proxima !== dataViagem) setDataViagem(proxima)
      return
    }
    if (!horariosDisponiveis.includes(horario)) {
      setHorario(horariosDisponiveis[0])
    }
  }, [dataViagem, dataMinima, horariosDisponiveis, horario, agora])

  const [rota, setRota] = useState<RotaRua | null>(null)

  useEffect(() => {
    if (ehHourly || !origemPronta || !destinoPronto || !origemEndereco || !destinoEndereco) {
      setRota(null)
      return
    }
    let ativo = true
    setRota(null)
    void obterRotaRua(origemEndereco, destinoEndereco).then((resultado) => {
      if (ativo) setRota(resultado)
    })
    return () => {
      ativo = false
    }
  }, [
    ehHourly,
    origemPronta,
    destinoPronto,
    origemEndereco,
    destinoEndereco,
    origemEndereco?.latitude,
    origemEndereco?.longitude,
    destinoEndereco?.latitude,
    destinoEndereco?.longitude,
  ])

  const aguardandoRota = Boolean(!ehHourly && origemPronta && destinoPronto && !rota)

  const validacaoHorario = useMemo(
    () => validarAntecedenciaMinima(dataViagem, horario, agora, undefined, antecedenciaHoras),
    [dataViagem, horario, agora, antecedenciaHoras],
  )

  function escolherModalidade(proxima: ModalidadeReserva) {
    setModalidade(proxima)
    setErro('')
    if (proxima === 'hourly') {
      setDestinoEndereco(null)
      setRota(null)
      setMalas(0)
    } else if (malas < 0) {
      setMalas(2)
    }
  }

  function reiniciarEscolhaModalidade() {
    setModalidadeConfirmada(false)
    setEtapa(0)
    setErro('')
    setOrigemEndereco(null)
    setDestinoEndereco(null)
    setRota(null)
    setNumeroVoo('')
    setTerminal('')
    setNaoVouEmbarcar(false)
    setObservacoes('')
    setCategoriaId('')
    setVeiculoId('')
    setFrotaEscolhida(false)
  }

  const categoria = categorias.find((c) => c.id === categoriaId)

  const janelaHourly = useMemo(() => {
    if (!ehHourly || !dataViagem || !horario || !duracaoMinutos) return null
    try {
      return montarJanelaHourly(dataViagem, horario, duracaoMinutos)
    } catch {
      return null
    }
  }, [ehHourly, dataViagem, horario, duracaoMinutos])

  const preco = useMemo(() => {
    if (!categoriaId || !horario) return null
    try {
      if (ehHourly) {
        if (!hourlyOk) return null
        return calcularPrecoHourlyReserva(categoriaId, horario, duracaoMinutos)
      }
      if (origemEndereco && destinoEndereco && !rota) return null
      return calcularPreco(categoriaId, horario, rota?.distanciaKm)
    } catch {
      return null
    }
  }, [
    calcularPreco,
    calcularPrecoHourlyReserva,
    categoriaId,
    horario,
    origemEndereco,
    destinoEndereco,
    rota,
    ehHourly,
    hourlyOk,
    duracaoMinutos,
  ])

  function montarObservacoes(): string | undefined {
    const partes: string[] = []
    if (telefoneContato.trim()) partes.push(`Contato: ${telefoneContato.trim()}`)
    if (trechoComAeroporto && naoVouEmbarcar) {
      partes.push('Cliente marcou: não vou embarcar (sem dados de voo).')
    }
    if (pedirDadosVoo && terminal.trim()) {
      partes.push(`Portão: ${terminal.trim()}`)
    }
    if (observacoes.trim()) partes.push(observacoes.trim())
    return partes.length ? partes.join('\n') : undefined
  }

  function avancar() {
    setErro('')
    if (etapa === 0) {
      if (ehHourly && !hourlyOk) {
        setErro(
          'Hourly Chauffeur ainda sem preço por hora. Peça ao admin para configurar em Preços.',
        )
        return
      }
      const checkOrigem = enderecoProntoParaReserva(origemEndereco)
      if (!checkOrigem.ok) {
        setErro(`Embarque: ${checkOrigem.mensagem}`)
        return
      }
      const checkDestino = enderecoProntoParaReserva(destinoEndereco)
      if (!checkDestino.ok) {
        setErro(
          ehHourly
            ? `Desembarque: ${checkDestino.mensagem}`
            : `Destino: ${checkDestino.mensagem}`,
        )
        return
      }
      if (
        origemEndereco!.latitude === destinoEndereco!.latitude &&
        origemEndereco!.longitude === destinoEndereco!.longitude
      ) {
        setErro(
          ehHourly
            ? 'Embarque e desembarque precisam ser diferentes.'
            : 'Origem e destino precisam ser diferentes.',
        )
        return
      }
      if (ehHourly && (!duracaoMinutos || !pacotesHourly.includes(duracaoMinutos))) {
        setErro('Selecione a duração contratada (mínimo 2 horas).')
        return
      }
    }
    if (etapa === 1) {
      if (!dataViagem || !horario) {
        setErro(ehHourly ? 'Informe data e horário de início' : 'Informe data e horário')
        return
      }
      if (horariosDisponiveis.length === 0) {
        setErro(
          `Não há horários com ${antecedenciaHoras}h de antecedência nesta data. Escolha outro dia.`,
        )
        return
      }
      if (!horariosDisponiveis.includes(horario) || !validacaoHorario.valido) {
        setErro(
          validacaoHorario.mensagem ??
            `Horário inválido. Escolha um dos horários disponíveis (mín. ${antecedenciaHoras}h).`,
        )
        return
      }
      if (pedirDadosVoo && !numeroVoo.trim()) {
        setErro(
          embarqueAeroporto
            ? 'Embarque no aeroporto: informe o número do voo para o motorista acompanhar o pouso.'
            : 'Destino no aeroporto: informe o número do voo para o motorista acompanhar a partida.',
        )
        return
      }
      if (passageiros < 1) {
        setErro('Informe a quantidade de passageiros')
        return
      }
      if (!nomePassageiro.trim()) {
        setErro('Informe o nome do passageiro principal.')
        return
      }
      if (!ehHourly && (malas < 0 || malas > MAX_MALAS)) {
        setErro(`Quantidade de malas deve ser entre 0 e ${MAX_MALAS}.`)
        return
      }
    }
    if (etapa === 2) {
      if (!categoriaId || !categoria) {
        setErro('Escolha uma categoria')
        return
      }
      if (passageiros > categoria.capacidade_max) {
        setErro(
          `${categoria.nome} comporta até ${categoria.capacidade_max} passageiros. Ajuste a quantidade ou escolha outra categoria.`,
        )
        return
      }
    }
    setEtapa((e) => Math.min(e + 1, ETAPAS.length - 1))
  }

  function voltar() {
    setErro('')
    setEtapa((e) => Math.max(e - 1, 0))
  }

  async function confirmar(e?: FormEvent) {
    e?.preventDefault()
    if (etapa !== ETAPAS.length - 1 || !frotaEscolhida || !podeConfirmarEtapa) {
      setErro(t('reserva.escolhaVeiculo'))
      return
    }
    if (!usuario || !preco || !origemEndereco || !destinoEndereco) return
    if (!ehHourly && !rota) return
    if (ehHourly && !hourlyOk) {
      setErro('Hourly Chauffeur sem preço configurado.')
      return
    }
    if (!categoriaId || !categoria) {
      setErro(t('reserva.escolhaVeiculo'))
      return
    }
    if (passageiros > categoria.capacidade_max) {
      setErro(
        `${categoria.nome} comporta até ${categoria.capacidade_max} passageiros. Ajuste a quantidade ou escolha outra categoria.`,
      )
      return
    }
    const check = validarAntecedenciaMinima(
      dataViagem,
      horario,
      new Date(),
      undefined,
      antecedenciaHoras,
    )
    if (!check.valido || !listarHorariosDisponiveis(dataViagem).includes(horario)) {
      setErro(
        check.mensagem ??
          `Horário inválido — mínimo de ${antecedenciaHoras} ${
            antecedenciaHoras === 1 ? 'hora' : 'horas'
          } de antecedência.`,
      )
      return
    }
    if (!nomePassageiro.trim()) {
      setErro('Informe o nome do passageiro principal.')
      return
    }
    setEnviando(true)
    setErro('')
    try {
      const codigoCupom = cupom.trim().toUpperCase()
      const dados = {
        codigoCupom: codigoCupom || undefined,
        slugReservaDireta: empresaDireta?.slug_reservas,
        modalidade,
        origemEndereco,
        destinoEndereco,
        data_viagem: dataViagem,
        horario,
        passageiros,
        categoria_id: categoriaId,
        duracao_minutos: ehHourly ? duracaoMinutos : undefined,
        malas: ehHourly ? undefined : malas,
        numero_voo:
          pedirDadosVoo && numeroVoo.trim() ? numeroVoo.trim().toUpperCase() : undefined,
        nome_passageiro: nomePassageiro.trim(),
        observacoes: montarObservacoes(),
        distancia_km: ehHourly ? undefined : rota?.distanciaKm,
      }
      const assinatura = codigoCupom ? JSON.stringify(dados) : ''
      if (assinatura && tentativaCupom.current?.dados !== assinatura) {
        tentativaCupom.current = { dados: assinatura, id: gerarId() }
      }
      const viagem = await criarViagem(usuario.id, {
        ...dados,
        idReservaCupom: assinatura ? tentativaCupom.current?.id : undefined,
      })
      // Revisão + pagamento ficam na tela da viagem (sem passo 4 separado).
      navigate(`/app/viagens/${viagem.id}`)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao confirmar')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="animar-entrada mx-auto max-w-2xl">
      <h1 className="fonte-display text-3xl">{empresaDireta ? t('direta.reservar', { empresa: empresaDireta.nome_comercial }) : t('cliente.reservar.titulo')}</h1>
      <p className="mt-1 text-sm text-[var(--color-slate)]">
        {t('reserva.etapaDe', {
          atual: etapa + 1,
          total: ETAPAS.length,
          nome: t(ETAPAS[etapa]),
        })}
      </p>

      {empresaDireta && etapa === 2 && categorias.length === 0 && (
        <p role="status">{consulta && disponiveis?.consulta !== consulta ? t('comum.carregando') : t('direta.semFrota')}</p>
      )}
      {!modalidadeConfirmada ? (
        <div className="reserva-escolha">
          <p className="reserva-escolha-texto">{t('reserva.escolherTipo')}</p>
          <div className="reserva-modalidade" role="group" aria-label={t('reserva.tipoViagem')}>
            <button
              type="button"
              className={`reserva-modalidade-btn ${!ehHourly ? 'reserva-modalidade-btn--ativo' : ''}`}
              onClick={() => escolherModalidade('one_way')}
            >
              ONE-WAY RIDE
            </button>
            <button
              type="button"
              className={`reserva-modalidade-btn ${ehHourly ? 'reserva-modalidade-btn--ativo' : ''}`}
              onClick={() => escolherModalidade('hourly')}
              disabled={!hourlyOk}
            >
              HOURLY CHAUFFEUR
            </button>
          </div>
          {!hourlyOk && (
            <p className="reserva-hourly-aviso">{t('reserva.hourlySemPreco')}</p>
          )}
          <button
            type="button"
            className="btn-primario reserva-escolha-iniciar"
            onClick={() => {
              setModalidadeConfirmada(true)
              setEtapa(0)
              setErro('')
            }}
          >
            {t('reserva.continuarCom', {
              tipo: ehHourly ? 'Hourly Chauffeur' : 'One-Way Ride',
            })}
          </button>
        </div>
      ) : (
        <>
      <div className="reserva-modalidade-travada">
        <p>
          <span>{t('reserva.tipoViagem')}</span>
          <strong>{ehHourly ? 'HOURLY CHAUFFEUR' : 'ONE-WAY RIDE'}</strong>
        </p>
        {etapa === 0 && (
          <button type="button" className="reserva-trocar-modalidade" onClick={reiniciarEscolhaModalidade}>
            {t('reserva.trocarTipo')}
          </button>
        )}
      </div>

      <ol className="reserva-progresso" aria-label={t('reserva.progressoAria')}>
        {ETAPAS.map((nome, i) => {
          const estado = i < etapa ? 'feito' : i === etapa ? 'atual' : 'proximo'
          return (
            <li
              key={nome}
              className={`reserva-progresso-passo reserva-progresso-passo--${estado}`}
              aria-current={estado === 'atual' ? 'step' : undefined}
            >
              <span className="reserva-progresso-indice" aria-hidden="true">
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="reserva-progresso-trilho" aria-hidden="true">
                <i className="reserva-progresso-joia" />
                <i className="reserva-progresso-preenchimento" />
              </span>
              <span className="reserva-progresso-rotulo">
                <span className="reserva-progresso-nome">{t(nome)}</span>
                {estado === 'feito' && (
                  <Check
                    className="reserva-progresso-check"
                    size={14}
                    strokeWidth={2.75}
                    aria-hidden
                  />
                )}
              </span>
            </li>
          )
        })}
      </ol>

      <form
        className="cartao space-y-4"
        onSubmit={(evento) => {
          evento.preventDefault()
          if (etapa === ETAPAS.length - 1) void confirmar(evento)
        }}
      >
        {etapa === 0 && (
          <>
            <CampoEndereco
              rotulo={ehHourly ? t('reserva.embarquePickup') : t('reserva.embarque')}
              valor={origemEndereco}
              onChange={definirOrigem}
              placeholder={t('reserva.placeholderEndereco')}
              papel="origem"
            />
            {embarqueAeroporto && (
              <p className="text-xs text-[var(--color-success)]">
                {t('reserva.embarqueAeroportoDica')}
              </p>
            )}
            <CampoEndereco
              rotulo={ehHourly ? t('reserva.desembarque') : t('reserva.destino')}
              valor={destinoEndereco}
              onChange={definirDestino}
              placeholder={t('reserva.placeholderEndereco')}
              papel="destino"
            />
            {ehHourly && (
              <p className="reserva-horario-dica">
                Informe onde o passageiro será deixado. Paradas extras você adiciona depois na
                viagem.
              </p>
            )}
            {destinoAeroporto && !embarqueAeroporto && (
              <p className="text-xs text-[var(--color-slate)]">
                Destino no aeroporto: o desembarque do carro fica no nível de embarque (saídas) do
                terminal escolhido.
              </p>
            )}
            {ehHourly && (
              <div>
                <label className="rotulo" htmlFor="reserva-duracao">
                  Duração contratada (mín. 2h)
                </label>
                <select
                  id="reserva-duracao"
                  className="campo"
                  value={duracaoMinutos}
                  onChange={(e) => setDuracaoMinutos(Number(e.target.value))}
                >
                  {pacotesHourly.map((m) => (
                    <option key={m} value={m}>
                      {rotuloDuracao(m)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {aguardandoRota && (
              <p className="text-sm text-[var(--color-slate)]">Calculando a rota pelas ruas...</p>
            )}
            {rota?.provedor === 'mapbox' && (
              <p className="text-sm text-[var(--color-slate)]">
                Distância pela rota: {rota.distanciaKm} km · cerca de {rota.tempoMinutos} min
              </p>
            )}
            {rota?.provedor === 'haversine' && (
              <p className="text-sm text-[var(--color-slate)]">
                Rota pelas ruas indisponível. Distância estimada em linha reta: {rota.distanciaKm} km
              </p>
            )}
          </>
        )}

        {etapa === 1 && (
          <>
            <SeletorDataHorario
              data={dataViagem}
              horario={horario}
              dataMinima={dataMinima}
              agora={agora}
              antecedenciaHoras={antecedenciaHoras}
              aoMudarData={setDataViagem}
              aoMudarHorario={setHorario}
              dicaHorario={
                horariosDisponiveis[0]
                  ? t('reserva.primeiroHorario', { hora: horariosDisponiveis[0] })
                  : t('reserva.semHorarios')
              }
            />
            {embarqueAeroporto && (
              <p className="text-xs text-[var(--color-slate)]">
                Para aeroporto, use o horário de pouso previsto — o motorista acompanha atrasos pelo
                voo.
              </p>
            )}
            {!validacaoHorario.valido && horario && (
              <p className="text-sm text-[var(--color-danger)]">{validacaoHorario.mensagem}</p>
            )}

            {trechoComAeroporto && (
              <div className="reserva-bloco-voo">
                <p className="reserva-bloco-voo-titulo">
                  {embarqueAeroporto
                    ? 'Dados do voo (embarque no aeroporto)'
                    : 'Dados do voo (destino no aeroporto)'}
                </p>
                <label className="reserva-check-nao-embarcar">
                  <input
                    type="checkbox"
                    checked={naoVouEmbarcar}
                    onChange={(e) => setNaoVouEmbarcar(e.target.checked)}
                  />
                  <span>Não vou embarcar</span>
                </label>
                {!naoVouEmbarcar && (
                  <>
                    <p className="reserva-bloco-voo-dica">
                      Obrigatório. O motorista acompanha a previsão de{' '}
                      {embarqueAeroporto ? 'pouso' : 'decolagem'} pelo número do voo.
                    </p>
                    <div>
                      <label className="rotulo" htmlFor="numero-voo">
                        Número do voo *
                      </label>
                      <input
                        id="numero-voo"
                        className="campo"
                        value={numeroVoo}
                        onChange={(e) => setNumeroVoo(e.target.value.toUpperCase())}
                        placeholder="Ex.: AA1234, UA892"
                        autoComplete="off"
                        required
                      />
                    </div>
                    <div>
                      <label className="rotulo" htmlFor="terminal">
                        Portão (opcional)
                      </label>
                      <input
                        id="terminal"
                        className="campo"
                        value={terminal}
                        onChange={(e) => setTerminal(e.target.value)}
                        placeholder="Ex.: 42B"
                      />
                    </div>
                  </>
                )}
              </div>
            )}

            <div>
              <label className="rotulo" htmlFor="nome-passageiro">
                Nome do passageiro principal
              </label>
              <input
                id="nome-passageiro"
                className="campo"
                value={nomePassageiro}
                onChange={(e) => setNomePassageiro(e.target.value)}
                placeholder="Quem o motorista deve procurar"
                required
              />
            </div>

            <div>
              <label className="rotulo" htmlFor="telefone-contato">
                Telefone de contato (opcional)
              </label>
              <input
                id="telefone-contato"
                className="campo"
                type="tel"
                value={telefoneContato}
                onChange={(e) => setTelefoneContato(e.target.value)}
                placeholder="(310) 555-0000"
              />
            </div>

            <div>
              <p className="rotulo reserva-quantidade-rotulo" id="rotulo-passageiros">
                Quantidade de passageiros
                <User size={16} aria-hidden />
              </p>
              <div
                className="reserva-quantidade"
                role="group"
                aria-labelledby="rotulo-passageiros"
              >
                {OPCOES_PASSAGEIROS.map((opcao) => {
                  const ativo = opcao === 3 ? passageiros >= 3 : passageiros === opcao
                  return (
                    <button
                      key={`pax-${opcao}`}
                      type="button"
                      className={`reserva-quantidade-btn${ativo ? ' reserva-quantidade-btn--ativo' : ''}`}
                      aria-pressed={ativo}
                      onClick={() => setPassageiros(opcao)}
                    >
                      {opcao === 3 ? '3+' : String(opcao)}
                    </button>
                  )
                })}
              </div>
            </div>

            {!ehHourly && (
              <div>
                <p className="rotulo reserva-quantidade-rotulo" id="rotulo-malas">
                  Quantidade de malas
                  <Luggage size={16} aria-hidden />
                </p>
                <div className="reserva-quantidade" role="group" aria-labelledby="rotulo-malas">
                  {OPCOES_MALAS.map((opcao) => {
                    const ativo = opcao === 2 ? malas >= 2 : malas === opcao
                    return (
                      <button
                        key={`malas-${opcao}`}
                        type="button"
                        className={`reserva-quantidade-btn${ativo ? ' reserva-quantidade-btn--ativo' : ''}`}
                        aria-pressed={ativo}
                        onClick={() => setMalas(opcao)}
                      >
                        {opcao === 2 ? '2+' : String(opcao)}
                      </button>
                    )
                  })}
                </div>
                <p className="mt-1 text-xs text-[var(--color-slate)]">
                  Inclua bagagem de mão e despachada (máx. {MAX_MALAS}).
                </p>
              </div>
            )}

            <div>
              <label className="rotulo" htmlFor="observacoes">
                Observações (opcional)
              </label>
              <textarea
                id="observacoes"
                className="campo min-h-24"
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder={
                  trechoComAeroporto
                    ? 'Ex.: placa com nome, cadeira infantil, atraso previsto...'
                    : 'Ex.: portaria, código do prédio, preferências...'
                }
              />
            </div>
          </>
        )}

        {etapa === 2 && (
          <div className="reserva-etapa-categoria">
            <SeletorCategoria3D
              categorias={categorias}
              categoriaId={categoriaId}
              veiculoId={veiculoId}
              passageiros={passageiros}
              veiculos={veiculos}
              empresas={empresas}
              aoSelecionar={escolherFrota}
              formatarAdicional={(valor) => formatarMoeda(valor, locale)}
            />
            {frotaEscolhida && preco ? (
              <div className="reserva-revisao-pagamento">
                <div className="reserva-revisao-pagamento-topo">
                  <div>
                    <p className="reserva-revisao-pagamento-rotulo">{t('reserva.revisaoRapida')}</p>
                    <p className="reserva-revisao-pagamento-rota">
                      {ehHourly
                        ? `${origemEndereco?.formatted ?? '—'} · ${rotuloDuracao(duracaoMinutos)}`
                        : `${origemEndereco?.formatted ?? '—'} → ${destinoEndereco?.formatted ?? '—'}`}
                    </p>
                    <p className="reserva-revisao-pagamento-meta">
                      {dataViagem.split('-').reverse().join('/')} · {horario}
                      {ehHourly && janelaHourly
                        ? ` · ${t('reserva.termino')} ${janelaHourly.fim.toLocaleTimeString(locale, {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}`
                        : ''}
                      {' · '}
                      {categoria?.nome ?? '—'}
                      {' · '}
                      {passageiros} {t('reserva.paxCurto')}
                    </p>
                  </div>
                  <p className="fonte-display reserva-revisao-pagamento-total">
                    {formatarMoeda(preco.total, locale)}
                  </p>
                </div>
                <p className="reserva-revisao-pagamento-dica">{t('reserva.irPagamentoDica')}</p>
                {usarNuvemComoFonte() && (
                  <div className="mt-3">
                    <label htmlFor="reserva-cupom" className="rotulo">{t('cupom.codigo')}</label>
                    <input id="reserva-cupom" className="campo uppercase" value={cupom}
                      onChange={(event) => setCupom(formatarCodigoCupom(event.target.value))} maxLength={32}
                      placeholder="JM-_____-__"
                      autoComplete="off" autoCapitalize="characters" spellCheck={false}
                      aria-describedby="reserva-cupom-dica" />
                    <p id="reserva-cupom-dica" className="reserva-revisao-pagamento-dica">{t('cupom.dica')}</p>
                  </div>
                )}
              </div>
            ) : (
              <p className="reserva-escolha-frota-dica">{t('reserva.escolhaVeiculo')}</p>
            )}
          </div>
        )}

        {erro && <p className="text-sm text-[var(--color-danger)]">{erro}</p>}

        <div className="flex flex-wrap gap-2 pt-2">
          {etapa > 0 && (
            <button type="button" className="btn-secundario" onClick={voltar}>
              {t('comum.voltar')}
            </button>
          )}
          {etapa < ETAPAS.length - 1 ? (
            <button type="button" className="btn-primario" onClick={avancar}>
              {t('reserva.continuar')}
            </button>
          ) : (
            <button
              type="button"
              className="btn-ouro"
              disabled={enviando || !preco || !frotaEscolhida || !podeConfirmarEtapa}
              onClick={() => void confirmar()}
            >
              {enviando ? t('reserva.confirmando') : t('reserva.continuar')}
            </button>
          )}
        </div>
      </form>
        </>
      )}
    </div>
  )
}

