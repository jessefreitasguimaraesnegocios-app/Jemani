import { supabase } from '@/lib/supabase'
import type { Session } from '@supabase/supabase-js'

/** Uma confirmação no Auth vale para o lote de consultas seguinte. */
const CACHE_SESSAO_MS = 75_000
const MARGEM_EXPIRACAO_MS = 60_000

let memoria: { sessao: Session; ate: number } | null = null
let emAndamento: Promise<Session | null> | null = null

export function invalidarCacheSessaoAuth() {
  memoria = null
}

function memoriaAindaVale(agora: number) {
  if (!memoria || memoria.ate <= agora) return false
  const expiraMs = (memoria.sessao.expires_at ?? 0) * 1000
  return expiraMs - agora > MARGEM_EXPIRACAO_MS
}

/**
 * Valida a sessão com o servidor (não confia só no JWT em cache).
 * Renova com refresh token quando o access token expirou.
 * Consultas paralelas compartilham a mesma ida ao Auth.
 */
export function obterSessaoAuthValida(): Promise<Session | null> {
  const agora = Date.now()
  if (memoriaAindaVale(agora) && memoria) return Promise.resolve(memoria.sessao)
  if (emAndamento) return emAndamento
  emAndamento = consultarSessaoNoServidor().finally(() => {
    emAndamento = null
  })
  return emAndamento
}

async function consultarSessaoNoServidor(): Promise<Session | null> {
  const db = supabase
  if (!db) return null

  const { data: local } = await db.auth.getSession()
  const atual = local.session

  const { data: usuario, error: erroUsuario } = await db.auth.getUser()
  if (!erroUsuario && usuario.user && atual?.access_token) {
    memoria = { sessao: atual, ate: Date.now() + CACHE_SESSAO_MS }
    return atual
  }

  const { data: renovada, error: erroRefresh } = await db.auth.refreshSession()
  if (!erroRefresh && renovada.session) {
    const checagem = await db.auth.getUser()
    if (!checagem.error && checagem.data.user) {
      memoria = { sessao: renovada.session, ate: Date.now() + CACHE_SESSAO_MS }
      return renovada.session
    }
  }

  memoria = null
  return null
}

/** Garante JWT válido para consultas RLS e Edge Functions. */
export async function exigirSessaoAuthValida(): Promise<Session> {
  const sessao = await obterSessaoAuthValida()
  if (!sessao?.access_token) {
    throw new Error('Sessão expirada. Saia e entre de novo para continuar.')
  }
  return sessao
}

/**
 * Alinha a sessão Auth ao e-mail da conta local.
 * Se o JWT estiver inválido e houver senha, refaz o login.
 */
export async function assegurarSessaoParaEmail(
  email: string,
  senha?: string,
): Promise<boolean> {
  const db = supabase
  if (!db || !email) return false
  const emailLimpo = email.trim().toLowerCase()

  const valida = await obterSessaoAuthValida()
  if (valida?.user.email?.toLowerCase() === emailLimpo) return true

  if (senha) {
    const { data, error } = await db.auth.signInWithPassword({
      email: emailLimpo,
      password: senha,
    })
    return !error && Boolean(data.session)
  }

  // Sessão de outro usuário ou inválida sem senha para reentrar.
  if (valida && valida.user.email?.toLowerCase() !== emailLimpo) {
    invalidarCacheSessaoAuth()
    await db.auth.signOut({ scope: 'local' })
  }
  return false
}
