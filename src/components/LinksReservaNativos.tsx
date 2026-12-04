import { useEffect, useEffectEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { caminhoDoLinkNativo } from '@/lib/linksReserva'

export function LinksReservaNativos() {
  const navigate = useNavigate()
  const abrir = useEffectEvent((url?: string) => {
    const caminho = url && caminhoDoLinkNativo(url)
    if (caminho) navigate(caminho, { replace: true })
  })

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    let ativo = true
    let recebeuEvento = false
    let remover: (() => Promise<void>) | undefined
    void (async () => {
      if (!ativo) return
      const listener = await App.addListener('appUrlOpen', ({ url }) => {
        if (!ativo) return
        recebeuEvento = true
        abrir(url)
      })
      if (!ativo) return listener.remove()
      remover = () => listener.remove()
      const inicio = await App.getLaunchUrl()
      if (ativo && !recebeuEvento) abrir(inicio?.url)
    })().catch(() => { /* Navegação interna disponível se o SO não entregar o link. */ })
    return () => {
      ativo = false
      void remover?.()
    }
  }, [])
  return null
}
