import { useEffect, useState } from 'react'
import { usarIdioma } from '@/i18n/usarIdioma'
import { supabase, supabaseConfigurado } from '@/lib/supabase'
import {
  buscarRegraAceite,
  liberarAceiteAutomatico,
  type RegraAceiteAutomatico,
} from '@/services/aceiteAutomatico'

type Carregamento = {
  regra: RegraAceiteAutomatico | null
  carregando: boolean
  falhou: boolean
}

function useRegraAceite(empresaId: string) {
  const [estado, setEstado] = useState<Carregamento>({ regra: null, carregando: true, falhou: false })

  useEffect(() => {
    const cliente = supabase
    if (!supabaseConfigurado || !cliente) return
    let ativo = true
    let requisicao = 0

    async function carregar() {
      const atual = ++requisicao
      try {
        const regra = await buscarRegraAceite(empresaId)
        if (ativo && atual === requisicao) setEstado({ regra, carregando: false, falhou: false })
      } catch {
        if (ativo && atual === requisicao) {
          setEstado({ regra: null, carregando: false, falhou: true })
        }
      }
    }

    void carregar()
    let ultimoFoco = Date.now()
    const canal = cliente.channel(`aceite-automatico:${empresaId}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'company_auto_accept_settings',
        filter: `empresa_id=eq.${empresaId}`,
      }, () => void carregar())
      .subscribe()
    function aoFocar() {
      const agora = Date.now()
      if (agora - ultimoFoco < 60_000) return
      ultimoFoco = agora
      void carregar()
    }
    window.addEventListener('focus', aoFocar)
    return () => {
      ativo = false
      window.removeEventListener('focus', aoFocar)
      void cliente.removeChannel(canal)
    }
  }, [empresaId])

  return { ...estado, setEstado }
}

export function LiberacaoAceiteAutomatico({ empresaId }: { empresaId: string }) {
  const { t } = usarIdioma()
  const { regra, carregando, falhou, setEstado } = useRegraAceite(empresaId)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState(false)
  const liberada = regra?.liberada ?? false

  async function alternar() {
    setSalvando(true)
    setErro(false)
    try {
      const atual = await liberarAceiteAutomatico(empresaId, !liberada)
      setEstado({ regra: atual, carregando: false, falhou: false })
    } catch {
      setErro(true)
    } finally {
      setSalvando(false)
    }
  }

  if (!supabaseConfigurado) return null

  return (
    <section className="admin-empresa-bloco space-y-2">
      <h3>{t('aceiteAuto.titulo')}</h3>
      <p className="text-sm text-[var(--color-slate)]">{t('aceiteAuto.adminDica')}</p>
      <button type="button" className="btn-secundario" aria-pressed={liberada}
        disabled={carregando || salvando || falhou} onClick={() => void alternar()}>
        {t('aceiteAuto.liberar')}
      </button>
      <span className="ml-2 text-sm" role="status">
        {!carregando && !falhou && t(liberada ? 'aceiteAuto.liberada' : 'aceiteAuto.bloqueada')}
      </span>
      {(falhou || erro) && (
        <p role="alert" className="text-sm text-[var(--color-danger)]">{t('aceiteAuto.erro')}</p>
      )}
    </section>
  )
}
