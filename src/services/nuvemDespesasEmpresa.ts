import { supabase } from '@/lib/supabase'
import type { CategoriaDespesaEmpresa, DespesaEmpresa } from '@/types'

const COLUNAS =
  'id,empresa_id,categoria,descricao,valor,data,veiculo_id,motorista_id,created_at,updated_at'

export type ResultadoGravacaoDespesa =
  | { ok: true; nuvem: boolean }
  | { ok: false; tabelaAusente: true; mensagem: string }
  | { ok: false; tabelaAusente: false; mensagem: string }

function mensagemErro(error: { message?: string; code?: string } | null): string {
  return error?.message ?? ''
}

/** PostgREST / Postgres quando a migration ainda não rodou. */
export function tabelaDespesasAusente(erro: string | null | undefined): boolean {
  if (!erro) return false
  return /company_expenses|schema cache|relation|does not exist|could not find the table|PGRST205/i.test(
    erro,
  )
}

function daLinha(linha: Record<string, unknown>): DespesaEmpresa {
  return {
    id: String(linha.id),
    empresa_id: String(linha.empresa_id),
    categoria: String(linha.categoria) as CategoriaDespesaEmpresa,
    descricao: String(linha.descricao ?? ''),
    valor: Number(linha.valor),
    data: String(linha.data).slice(0, 10),
    veiculo_id: linha.veiculo_id ? String(linha.veiculo_id) : undefined,
    motorista_id: linha.motorista_id ? String(linha.motorista_id) : undefined,
    created_at: String(linha.created_at),
    updated_at: String(linha.updated_at),
  }
}

export async function listarDespesasEmpresaNuvem(
  empresaId?: string,
): Promise<DespesaEmpresa[]> {
  const db = supabase
  if (!db) return []
  let consulta = db
    .from('company_expenses')
    .select(COLUNAS)
    .order('data', { ascending: false })
    .order('created_at', { ascending: false })
  if (empresaId) consulta = consulta.eq('empresa_id', empresaId)
  const { data, error } = await consulta.limit(1000)
  if (error || !data) {
    if (error && !tabelaDespesasAusente(mensagemErro(error))) {
      console.warn('Falha ao listar despesas', error.message)
    }
    return []
  }
  return data.map((linha) => daLinha(linha as Record<string, unknown>))
}

export async function gravarDespesaEmpresaNuvem(
  despesa: DespesaEmpresa,
): Promise<ResultadoGravacaoDespesa> {
  const db = supabase
  if (!db) return { ok: true, nuvem: false }
  const { error } = await db.from('company_expenses').upsert(
    {
      id: despesa.id,
      empresa_id: despesa.empresa_id,
      categoria: despesa.categoria,
      descricao: despesa.descricao,
      valor: despesa.valor,
      data: despesa.data,
      veiculo_id: despesa.veiculo_id ?? null,
      motorista_id: despesa.motorista_id ?? null,
      created_at: despesa.created_at,
      updated_at: despesa.updated_at,
    },
    { onConflict: 'id' },
  )
  if (!error) return { ok: true, nuvem: true }
  const msg = mensagemErro(error)
  if (tabelaDespesasAusente(msg)) {
    return {
      ok: false,
      tabelaAusente: true,
      mensagem:
        'Tabela company_expenses ausente no Supabase. Aplique a migration 20261201020000_vinculos_motorista_e_despesas.sql. A despesa ficou salva neste aparelho.',
    }
  }
  return { ok: false, tabelaAusente: false, mensagem: msg || 'Falha ao gravar despesa na nuvem.' }
}

export async function apagarDespesaEmpresaNuvem(id: string): Promise<ResultadoGravacaoDespesa> {
  const db = supabase
  if (!db || !id) return { ok: true, nuvem: false }
  const { error } = await db.from('company_expenses').delete().eq('id', id)
  if (!error) return { ok: true, nuvem: true }
  const msg = mensagemErro(error)
  if (tabelaDespesasAusente(msg)) {
    return {
      ok: false,
      tabelaAusente: true,
      mensagem:
        'Tabela company_expenses ausente no Supabase. A exclusão ficou só neste aparelho até a migration.',
    }
  }
  return { ok: false, tabelaAusente: false, mensagem: msg || 'Falha ao excluir despesa na nuvem.' }
}
