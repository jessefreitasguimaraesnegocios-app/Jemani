/** Origem HTTPS publicada para o site e usada pelos links verificados nos apps. */
export const origemReservas = 'https://jemani.vercel.app'

export function slugReservaValido(slug: string) {
  return slug.length <= 160 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
}

/** Apenas rotas de reserva conhecidas podem servir como retorno do login. */
export function retornoReserva(valor: string | null): string | undefined {
  if (!valor || !valor.startsWith('/') || valor.startsWith('//')) return
  const partes = valor.split('?')
  const direta = /^\/(?:app\/)?reservar\/([^/?#]+)$/.exec(partes[0])
  if (direta && partes.length === 1 && slugReservaValido(direta[1])) return valor
  if (!/^\/app\/viagens\/[\w-]+$/.test(partes[0]) || partes.length > 2) return
  const origem = new URLSearchParams(partes[1])
  const retorno = new URLSearchParams()
  const pagamento = origem.get('pagamento')
  if (pagamento === 'ok' || pagamento === 'cancelado') {
    retorno.set('pagamento', pagamento)
    const sessao = origem.get('session_id')
    if (sessao && /^[A-Za-z0-9_]+$/.test(sessao)) retorno.set('session_id', sessao)
  }
  return partes[0] + (retorno.size ? '?' + retorno.toString() : '')
}

export function urlAutenticacao(caminho: '/entrar' | '/cadastrar', retorno?: string) {
  return retorno ? caminho + '?' + new URLSearchParams({ retorno }) : caminho
}

export function caminhoDoLinkNativo(valor: string) {
  try {
    const url = new URL(valor)
    if (url.origin === origemReservas && !url.username && !url.password && url.pathname.startsWith('/reservar/')) {
      return retornoReserva(url.pathname)
    }
  } catch {
    // Um link externo inválido não deve alterar a rota atual.
  }
}
