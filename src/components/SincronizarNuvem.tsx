import { useEffect, useRef } from 'react'
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import type { PluginListenerHandle } from '@capacitor/core'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { usarNuvemComoFonte } from '@/lib/nuvemAtiva'
import { ofertaLocalPodeSubir } from '@/services/filtroGravacaoNuvem'
import { nuvemEstaAtrasada } from '@/services/fundirViagemNuvem'
import {
  assinarNuvem,
  buscarViagemNuvem,
  garantirSessaoNuvem,
  gravarOfertasNuvem,
  gravarViagemNuvem,
  gravarViagensNuvem,
  INTERVALO_CATALOGO_NUVEM_MS,
  INTERVALO_OPERACAO_NUVEM_MS,
  INTERVALO_SEGURANCA_NUVEM_MS,
  listarOfertasNuvem,
  listarViagensNuvem,
} from '@/services/nuvemCorrida'
import {
  assinarOperacao,
  gravarAgendamentosNuvem,
  gravarHistoricosNuvem,
  gravarMensagensNuvem,
  gravarTurnosNuvem,
  listarAgendamentosNuvem,
  listarHistoricosNuvem,
  listarMensagensNuvem,
  listarTurnosNuvem,
} from '@/services/nuvemOperacao'
import {
  garantirFotosFrotaNoCatalogo,
  listarCatalogoFotosVeiculo,
} from '@/services/catalogoFotosVeiculo'
import {
  assinarNotificacoesNuvem,
  gravarNotificacoesNuvem,
  listarNotificacoesNuvem,
} from '@/services/nuvemNotificacoes'
import {
  assinarExtensoesNuvem,
  listarExtensoesNuvem,
} from '@/services/nuvemExtensoes'
import {
  assinarAvaliacoesNuvem,
  listarAvaliacoesNuvem,
} from '@/services/nuvemAvaliacoes'
import {
  buscarClientesNuvem,
  buscarMotoristasNuvem,
  buscarPerfisNuvem,
  refrescarMeuPerfilNuvem,
} from '@/services/nuvemPerfis'
import {
  listarCategoriasNuvem,
  listarConfiguracoesNuvem,
  listarEmpresasNuvem,
  listarRegrasPrecoNuvem,
} from '@/services/nuvemCatalogo'
import { listarComissoesNuvem } from '@/services/nuvemComissoes'
import { listarDespesasEmpresaNuvem } from '@/services/nuvemDespesasEmpresa'
import { listarVinculosMotoristaNuvem } from '@/services/nuvemVinculosMotorista'
import { gravarVeiculosNuvem, listarVeiculosNuvem } from '@/services/nuvemVeiculos'
import { useDemoStore } from '@/store/demoStore'
import type { TurnoMotorista, Viagem } from '@/types'
import { gerarId } from '@/utils/format'

export function SincronizarNuvem() {
  const { usuario } = useAuth()
  const ativoRef = useRef(true)
  const puxandoRef = useRef(false)
  const ultimaViagemSyncRef = useRef<string | null>(null)
  const ultimoCatalogoRef = useRef(0)
  const ultimaOperacaoRef = useRef(0)
  const viagemRecebidaEm = useRef(new Map<string, number>())

  useEffect(() => {
    if (!usuario) return
    const sessao = usuario
    ativoRef.current = true
    puxandoRef.current = false
    ultimaViagemSyncRef.current = null
    let relogio = 0
    let aoVoltar: (() => void) | null = null
    let listenerApp: PluginListenerHandle | null = null
    let canalCorrida: RealtimeChannel | null = null
    let canalOperacao: RealtimeChannel | null = null
    let canalNotificacoes: RealtimeChannel | null = null
    let canalExtensoes: RealtimeChannel | null = null
    let canalAvaliacoes: RealtimeChannel | null = null

    const store = () => useDemoStore.getState()

    async function puxarCatalogoPlataforma() {
      const [categorias, regras, configs, empresas] = await Promise.all([
        listarCategoriasNuvem(),
        listarRegrasPrecoNuvem(),
        listarConfiguracoesNuvem(),
        listarEmpresasNuvem(),
      ])
      if (!ativoRef.current) return
      store().aplicarCategoriasNuvem(categorias)
      store().aplicarRegrasPrecoNuvem(regras)
      store().aplicarConfiguracoesNuvem(configs)
      store().aplicarEmpresasNuvem(empresas)
      // Não empurra seed/local → nuvem automaticamente (evita poluir o catálogo).
      if (sessao.tipo === 'admin' || sessao.tipo === 'empresa') {
        const comissoes = await listarComissoesNuvem()
        if (ativoRef.current && comissoes.length) store().aplicarComissoesNuvem(comissoes)
      }
      if (sessao.tipo === 'empresa') {
        const empresa = store().obterEmpresaDoUsuario(sessao.id)
        const [vinculos, despesas] = await Promise.all([
          listarVinculosMotoristaNuvem(empresa?.id),
          listarDespesasEmpresaNuvem(empresa?.id),
        ])
        if (!ativoRef.current) return
        if (vinculos.length) store().aplicarVinculosMotoristaNuvem(vinculos)
        if (despesas.length) store().aplicarDespesasEmpresaNuvem(despesas)
      }
    }

    async function puxarPerfisEFotos(viagensAgora: Viagem[]) {
      const meuPerfil = await refrescarMeuPerfilNuvem(sessao.id)
      if (!ativoRef.current) return
      if (meuPerfil) store().aplicarPerfisNuvem([meuPerfil])

      const idsCliente = [...new Set(viagensAgora.map((v) => v.cliente_id).filter(Boolean))]
      const idsMotorista = [
        ...new Set(viagensAgora.map((v) => v.motorista_id).filter(Boolean) as string[]),
      ]
      const empresa = store().obterEmpresaDoUsuario(sessao.id)

      if (sessao.tipo === 'admin') {
        const [clientes, motoristas, catalogo, frotaAdmin] = await Promise.all([
          buscarClientesNuvem(),
          buscarMotoristasNuvem(),
          garantirFotosFrotaNoCatalogo(),
          listarVeiculosNuvem(),
        ])
        if (!ativoRef.current) return
        store().substituirClientesNuvem(clientes)
        store().aplicarMotoristasNuvem(motoristas, { substituirTodos: true })
        store().substituirCatalogoFotosVeiculo(catalogo)
        store().aplicarVeiculosNuvem(frotaAdmin)
        return
      }

      if (sessao.tipo === 'empresa') {
        const [motoristas, clientes, catalogo, frotaEmpresa] = await Promise.all([
          buscarMotoristasNuvem(empresa ? { empresaId: empresa.id } : undefined),
          buscarPerfisNuvem(idsCliente),
          listarCatalogoFotosVeiculo(),
          listarVeiculosNuvem(),
        ])
        if (!ativoRef.current) return
        store().aplicarMotoristasNuvem(
          motoristas,
          empresa ? { substituirEmpresaId: empresa.id } : undefined,
        )
        store().aplicarPerfisNuvem(clientes)
        store().substituirCatalogoFotosVeiculo(catalogo)
        store().aplicarVeiculosNuvem(frotaEmpresa)
        return
      }

      if (sessao.tipo === 'motorista') {
        const meuMotorista = store().obterMotoristaDoUsuario(sessao.id)
        const [motoristas, clientes] = await Promise.all([
          buscarMotoristasNuvem({
            ids: [...new Set([...(meuMotorista ? [meuMotorista.id] : []), ...idsMotorista])],
          }),
          buscarPerfisNuvem(idsCliente),
        ])
        if (!ativoRef.current) return
        store().aplicarMotoristasNuvem(motoristas)
        store().aplicarPerfisNuvem(clientes)
        return
      }

      if (sessao.tipo === 'cliente') {
        const [motoristas, frota] = await Promise.all([
          idsMotorista.length > 0
            ? buscarMotoristasNuvem({ ids: idsMotorista })
            : Promise.resolve([]),
          listarVeiculosNuvem(),
        ])
        if (!ativoRef.current) return
        if (motoristas.length) store().aplicarMotoristasNuvem(motoristas)
        store().aplicarVeiculosNuvem(frota)
      }
    }

    async function puxarCorridasAoVivo(opcoes: {
      comPerfis?: boolean
      completo?: boolean
      comCatalogo?: boolean
    } = {}) {
      if (!ativoRef.current) return
      if (document.visibilityState !== 'visible') return
      if (puxandoRef.current) return
      puxandoRef.current = true
      try {
        const desde =
          !opcoes.completo && ultimaViagemSyncRef.current
            ? ultimaViagemSyncRef.current
            : undefined
        const agoraMs = Date.now()
        const pedirCatalogo =
          Boolean(opcoes.comCatalogo) ||
          agoraMs - ultimoCatalogoRef.current >= INTERVALO_CATALOGO_NUVEM_MS
        const pedirOperacao =
          Boolean(opcoes.completo) ||
          agoraMs - ultimaOperacaoRef.current >= INTERVALO_OPERACAO_NUVEM_MS
        const puxarChat =
          sessao.tipo === 'motorista' || sessao.tipo === 'empresa' || (pedirOperacao && sessao.tipo === 'admin')
        const [
          viagensAgora,
          ofertasAgora,
          mensagensAgora,
          turnosAgora,
          agendamentosAgora,
          extensoesAgora,
          avaliacoesAgora,
          alertasAgora,
        ] = await Promise.all([
          listarViagensNuvem(desde ? { atualizadoDesde: desde } : undefined),
          // Ofertas: lista completa (tabela pequena via RLS); evita perder mudança de status.
          listarOfertasNuvem(),
          puxarChat ? listarMensagensNuvem() : Promise.resolve([]),
          pedirOperacao ? listarTurnosNuvem() : Promise.resolve([]),
          pedirOperacao ? listarAgendamentosNuvem() : Promise.resolve([]),
          pedirOperacao ? listarExtensoesNuvem() : Promise.resolve([]),
          pedirOperacao ? listarAvaliacoesNuvem() : Promise.resolve([]),
          listarNotificacoesNuvem(),
        ])
        if (!ativoRef.current) return
        if (viagensAgora == null || ofertasAgora == null) {
          console.warn('Sync de corridas adiado: falha ao listar — mantendo store local')
        } else if (usarNuvemComoFonte() && opcoes.completo) {
          // Evita apagar corridas ativas se o select voltar vazio por RLS/timing.
          const locaisAtivas = store().viagens.some(
            (v) =>
              v.payment_status === 'paid' ||
              ['aguardando_empresa', 'oferta_enviada', 'pending_payment'].includes(v.status),
          )
          if (viagensAgora.length === 0 && locaisAtivas) {
            console.warn('Sync completo ignorado: nuvem vazia com corridas locais ativas')
          } else {
            store().substituirViagensNuvem(viagensAgora)
            store().substituirOfertasNuvem(ofertasAgora)
          }
        } else {
          for (const viagem of viagensAgora) store().aplicarViagemNuvem(viagem, true)
          for (const oferta of ofertasAgora) store().aplicarOfertaNuvem(oferta, true)
        }
        // Chat: sem silêncio — se o Realtime falhar, o motorista ainda recebe alerta de mensagem nova.
        for (const mensagem of mensagensAgora) store().aplicarMensagemNuvem(mensagem, false)
        for (const turno of turnosAgora) store().aplicarTurnoNuvem(turno)
        for (const item of agendamentosAgora) store().aplicarAgendamentoNuvem(item, true)
        for (const ext of extensoesAgora) store().aplicarExtensaoNuvem(ext)
        for (const av of avaliacoesAgora) store().aplicarAvaliacaoNuvem(av)
        for (const alerta of alertasAgora) store().aplicarNotificacaoNuvem(alerta)
        // Margem de 2s evita perder update entre o fetch e o marcador.
        if (viagensAgora != null) {
          ultimaViagemSyncRef.current = new Date(Date.now() - 2000).toISOString()
        }
        if (pedirOperacao) ultimaOperacaoRef.current = Date.now()
        if (pedirCatalogo) {
          await puxarCatalogoPlataforma()
          ultimoCatalogoRef.current = Date.now()
          if (!ativoRef.current) return
        }
        if ((opcoes.comPerfis || pedirCatalogo) && viagensAgora != null) {
          await puxarPerfisEFotos(viagensAgora)
        }
      } finally {
        puxandoRef.current = false
      }
    }

    void (async () => {
      const senha = store().senhas[sessao.email]
      // Sem senha em memória (não persistimos): valida/renova JWT; com senha, reentra se preciso.
      const entrou = await garantirSessaoNuvem(sessao.email, senha ?? '')
      if (!ativoRef.current) return
      if (!entrou) {
        if (usarNuvemComoFonte()) {
          console.warn('Sincronização pausada: sem sessão Auth válida no Supabase')
        }
        return
      }
      const [
        viagens,
        ofertas,
        mensagens,
        turnos,
        agendamentos,
        historicos,
        frota,
        alertas,
        extensoes,
        avaliacoes,
      ] = await Promise.all([
        listarViagensNuvem(),
        listarOfertasNuvem(),
        listarMensagensNuvem(),
        listarTurnosNuvem(),
        listarAgendamentosNuvem(),
        listarHistoricosNuvem(),
        listarVeiculosNuvem(),
        listarNotificacoesNuvem(),
        listarExtensoesNuvem(),
        listarAvaliacoesNuvem(),
      ])
      if (!ativoRef.current) return
      if (viagens == null || ofertas == null) {
        console.warn('Sync inicial de corridas: falha ao listar viagens/ofertas — mantendo store local')
      } else if (usarNuvemComoFonte()) {
        const locaisAtivas = store().viagens.some(
          (v) =>
            v.payment_status === 'paid' ||
            ['aguardando_empresa', 'oferta_enviada', 'pending_payment'].includes(v.status),
        )
        if (viagens.length === 0 && locaisAtivas) {
          console.warn('Sync inicial ignorado: nuvem vazia com corridas locais ativas')
        } else {
          store().substituirViagensNuvem(viagens)
          store().substituirOfertasNuvem(ofertas)
        }
      } else {
        for (const viagem of viagens) store().aplicarViagemNuvem(viagem, true)
        for (const oferta of ofertas) store().aplicarOfertaNuvem(oferta, true)
      }
      for (const mensagem of mensagens) store().aplicarMensagemNuvem(mensagem, true)
      for (const turno of turnos) store().aplicarTurnoNuvem(turno)
      for (const item of agendamentos) store().aplicarAgendamentoNuvem(item, true)
      for (const item of historicos) store().aplicarHistoricoNuvem(item)
      for (const alerta of alertas) store().aplicarNotificacaoNuvem(alerta)
      for (const ext of extensoes) store().aplicarExtensaoNuvem(ext)
      for (const av of avaliacoes) store().aplicarAvaliacaoNuvem(av)
      store().aplicarVeiculosNuvem(frota)
      await puxarCatalogoPlataforma()
      ultimoCatalogoRef.current = Date.now()
      ultimaOperacaoRef.current = Date.now()
      if (!ativoRef.current) return
      store().limparDuplicatasNuvem()
      store().limparNotificacoesExpiradas(sessao.id)
      store().retomarCorridasPagas()
      ultimaViagemSyncRef.current = new Date().toISOString()
      await puxarPerfisEFotos(viagens ?? store().viagens)
      if (sessao.tipo === 'admin' || sessao.tipo === 'cliente') {
        for (const viagem of store().viagens) {
          if (viagem.payment_status !== 'paid' || viagem.empresa_id) continue
          if (!['paid', 'aguardando_empresa', 'oferta_enviada'].includes(viagem.status)) continue
          const temOferta = store().atribuicoes.some(
            (oferta) => oferta.viagem_id === viagem.id && oferta.status === 'oferecida',
          )
          if (!temOferta) {
            try {
              store().iniciarDistribuicaoAposPagamento(viagem.id)
            } catch (err) {
              console.warn(
                'Falha ao redistribuir corrida paga',
                err instanceof Error ? err.message : err,
              )
            }
          }
          void store().completarOfertasComNuvem(viagem.id)
        }
      }
      await gravarNotificacoesNuvem(
        store().notificacoes.filter((item) => item.usuario_id === sessao.id),
      )
      if (sessao.tipo === 'empresa') {
        const empresa = store().obterEmpresaDoUsuario(sessao.id)
        if (empresa) {
          const daEmpresa = store().veiculos.filter(
            (veiculo) =>
              veiculo.empresa_id === empresa.id &&
              !store().veiculosExcluidos.includes(veiculo.id),
          )
          if (daEmpresa.length) await gravarVeiculosNuvem(daEmpresa).catch(() => undefined)
          // Reenvia equipe (motorista+veículo) se a nuvem ainda não tinha veiculo_id.
          const comEquipe = store().viagens.filter(
            (viagem) =>
              viagem.empresa_id === empresa.id &&
              viagem.motorista_id &&
              viagem.veiculo_id &&
              !['cancelada', 'expired', 'viagem_finalizada'].includes(viagem.status),
          )
          const viagensRemotas = viagens ?? []
          for (const viagem of comEquipe) {
            const remota = viagensRemotas.find((item) => item.id === viagem.id)
            if (remota && !remota.veiculo_id) {
              await gravarViagemNuvem(viagem).catch(() => undefined)
            }
          }
        }
      }
      const ofertasRemotas = ofertas ?? []
      const viagensRemotas = viagens ?? []
      // Com nuvem como fonte, não sobe seed/local antigo — só o que já está no Supabase.
      if (!usarNuvemComoFonte() && sessao.tipo === 'cliente') {
        const locais = store().viagens.filter((v) => v.cliente_id === sessao.id)
        const porId = new Map(viagensRemotas.map((item) => [item.id, item]))
        const paraSubir = locais.flatMap((local) => {
          const atual = store().viagens.find((v) => v.id === local.id) ?? local
          const remota = porId.get(local.id)
          return !remota || nuvemEstaAtrasada(atual, remota) ? [atual] : []
        })
        if (paraSubir.length > 0) await gravarViagensNuvem(paraSubir)
        store().garantirOfertasAbertas()
        store().limparDuplicatasNuvem()
        const idsLocais = new Set(locais.map((item) => item.id))
        await gravarOfertasNuvem(
          store().atribuicoes.filter(
            (oferta) =>
              idsLocais.has(oferta.viagem_id) && ofertaLocalPodeSubir(oferta, ofertasRemotas),
          ),
        )
      }
      if (usarNuvemComoFonte() && sessao.tipo === 'cliente') {
        store().garantirOfertasAbertas()
        store().limparDuplicatasNuvem()
        const idsLocais = new Set(
          store()
            .viagens.filter((v) => v.cliente_id === sessao.id)
            .map((item) => item.id),
        )
        await gravarOfertasNuvem(
          store().atribuicoes.filter(
            (oferta) =>
              idsLocais.has(oferta.viagem_id) && ofertaLocalPodeSubir(oferta, ofertasRemotas),
          ),
        )
      }

      if (!ativoRef.current) return
      canalCorrida = assinarNuvem(
        (viagem) => {
          viagemRecebidaEm.current.set(viagem.id, Date.now())
          store().aplicarViagemNuvem(viagem, false)
        },
        (oferta) => store().aplicarOfertaNuvem(oferta, false),
        sessao.id,
      )
      canalOperacao = assinarOperacao(
        (mensagem) => store().aplicarMensagemNuvem(mensagem, false),
        (turno) => store().aplicarTurnoNuvem(turno),
        (item) => store().aplicarAgendamentoNuvem(item, false),
        (id) => store().removerAgendamentoNuvem(id),
        (item) => {
          store().aplicarHistoricoNuvem(item)
          const recente = viagemRecebidaEm.current.get(item.viagem_id) ?? 0
          if (Date.now() - recente < 4000) return
          void buscarViagemNuvem(item.viagem_id).then((viagem) => {
            if (!ativoRef.current || !viagem) return
            viagemRecebidaEm.current.set(viagem.id, Date.now())
            store().aplicarViagemNuvem(viagem, false)
          })
        },
      )
      canalNotificacoes = assinarNotificacoesNuvem((alerta) => {
        if (alerta.usuario_id === sessao.id) store().aplicarNotificacaoNuvem(alerta)
      }, sessao.id)
      canalExtensoes = assinarExtensoesNuvem((ext) => {
        store().aplicarExtensaoNuvem(ext)
        if (ext.status === 'pago') {
          void buscarViagemNuvem(ext.viagem_id).then((viagem) => {
            if (ativoRef.current && viagem) store().aplicarViagemNuvem(viagem, false)
          })
        }
      })
      canalAvaliacoes = assinarAvaliacoesNuvem((av) => store().aplicarAvaliacaoNuvem(av))

      aoVoltar = () => {
        if (document.visibilityState === 'visible') {
          void puxarCorridasAoVivo({ comPerfis: true, completo: true, comCatalogo: true })
        }
      }
      document.addEventListener('visibilitychange', aoVoltar)
      if (Capacitor.isNativePlatform()) {
        void App.addListener('appStateChange', ({ isActive }) => {
          if (isActive) {
            void puxarCorridasAoVivo({ comPerfis: true, completo: true, comCatalogo: true })
          }
        }).then((handle) => {
          listenerApp = handle
        })
      }
      relogio = window.setInterval(() => {
        void puxarCorridasAoVivo()
      }, INTERVALO_SEGURANCA_NUVEM_MS)

      // Em modo nuvem, o Supabase é a fonte — não reenvia resíduos locais/seed.
      if (usarNuvemComoFonte()) return

      const depois = store()
      const motorista = depois.motoristas.find((m) => m.usuario_id === sessao.id)
      const empresa = depois.obterEmpresaDoUsuario(sessao.id)
      const daEmpresa = (empresaId: string) => {
        if (sessao.tipo === 'admin') return true
        if (empresa) return empresaId === empresa.id
        if (motorista) return empresaId === motorista.empresa_id
        return false
      }
      const idsMensagem = new Set(mensagens.map((item) => item.id))
      await gravarMensagensNuvem(
        depois.mensagensEmpresa.filter(
          (item) =>
            daEmpresa(item.empresa_id) &&
            !idsMensagem.has(item.id) &&
            (!motorista || item.motorista_id === motorista.id),
        ),
      )

      const turnosLocais: TurnoMotorista[] = depois.turnos.map((turno) =>
        turno.id ? turno : { ...turno, id: gerarId() },
      )
      if (turnosLocais.some((turno, indice) => turno.id !== depois.turnos[indice]?.id)) {
        useDemoStore.setState({ turnos: turnosLocais })
      }
      const idsTurno = new Set(turnos.map((item) => item.id))
      const chavesTurno = new Set(turnos.map((item) => `${item.motorista_id}|${item.inicio}`))
      await gravarTurnosNuvem(
        turnosLocais.filter(
          (item) =>
            daEmpresa(item.empresa_id) &&
            !idsTurno.has(item.id) &&
            !chavesTurno.has(`${item.motorista_id}|${item.inicio}`) &&
            (!motorista || item.motorista_id === motorista.id),
        ),
      )

      const idsAgendamento = new Set(agendamentos.map((item) => item.id))
      await gravarAgendamentosNuvem(
        (depois.agendamentosVeiculo ?? []).filter(
          (item) =>
            daEmpresa(item.empresa_id) &&
            !idsAgendamento.has(item.id) &&
            (!motorista || !item.motorista_id || item.motorista_id === motorista.id),
        ),
      )

      const idsViagem = new Set((viagens ?? []).map((item) => item.id))
      const idsHistorico = new Set(historicos.map((item) => item.id))
      await gravarHistoricosNuvem(
        depois.historicos.filter((item) => idsViagem.has(item.viagem_id) && !idsHistorico.has(item.id)),
      )
    })()

    return () => {
      ativoRef.current = false
      puxandoRef.current = false
      window.clearInterval(relogio)
      if (aoVoltar) document.removeEventListener('visibilitychange', aoVoltar)
      void listenerApp?.remove()
      const soltar = (canal: RealtimeChannel | null) => {
        if (!canal) return
        if (supabase) void supabase.removeChannel(canal)
        else void canal.unsubscribe()
      }
      soltar(canalCorrida)
      soltar(canalOperacao)
      soltar(canalNotificacoes)
      soltar(canalExtensoes)
      soltar(canalAvaliacoes)
    }
  }, [usuario?.id, usuario?.email])

  return null
}
