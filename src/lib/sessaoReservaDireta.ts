import { Capacitor } from '@capacitor/core'
import { slugReservaValido } from '@/lib/linksReserva'

const chaveReserva = 'jemani:reserva-direta'
let empresaEmMemoria: string | undefined

export function guardarEmpresaDaReserva(slug: string) {
  if (!slugReservaValido(slug)) return
  empresaEmMemoria = slug

  // O WebView mantém a empresa em memória até o encerramento do app.
  // No navegador, sessionStorage preserva recargas e é isolado por aba.
  if (!Capacitor.isNativePlatform()) {
    try {
      sessionStorage.setItem(chaveReserva, slug)
    } catch {
      // Navegadores que bloqueiam storage ainda mantêm a empresa em memória.
    }
  }
}

export function empresaDaReservaAtual() {
  if (empresaEmMemoria || Capacitor.isNativePlatform()) return empresaEmMemoria

  try {
    const slug = sessionStorage.getItem(chaveReserva)
    return slug && slugReservaValido(slug) ? slug : undefined
  } catch {
    return undefined
  }
}
