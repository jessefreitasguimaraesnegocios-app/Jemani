import type { Comissao, CategoriaDespesaEmpresa, DespesaEmpresa } from '@/types'

export type PeriodoFinanceiroEmpresa = 'mes' | 'trimestre' | 'ano' | 'tudo'

export function inicioDoPeriodoFinanceiro(
  periodo: PeriodoFinanceiroEmpresa,
  referencia = new Date(),
): Date | null {
  if (periodo === 'tudo') return null
  const d = new Date(referencia)
  d.setHours(0, 0, 0, 0)
  if (periodo === 'mes') {
    d.setDate(1)
    return d
  }
  if (periodo === 'trimestre') {
    const mes = d.getMonth()
    d.setMonth(mes - (mes % 3), 1)
    return d
  }
  d.setMonth(0, 1)
  return d
}

export function filtrarPorPeriodoData(
  dataIso: string,
  periodo: PeriodoFinanceiroEmpresa,
  referencia = new Date(),
): boolean {
  const inicio = inicioDoPeriodoFinanceiro(periodo, referencia)
  if (!inicio) return true
  const data = new Date(`${dataIso.slice(0, 10)}T12:00:00`)
  return data >= inicio
}

export function montarSerieDiaria(
  pontos: Array<{ data: string; valor: number }>,
  dias = 14,
  referencia = new Date(),
): number[] {
  const mapa = new Map<string, number>()
  for (const ponto of pontos) {
    const chave = ponto.data.slice(0, 10)
    mapa.set(chave, (mapa.get(chave) ?? 0) + ponto.valor)
  }
  const serie: number[] = []
  for (let i = dias - 1; i >= 0; i -= 1) {
    const dia = new Date(referencia)
    dia.setHours(12, 0, 0, 0)
    dia.setDate(dia.getDate() - i)
    const chave = dia.toISOString().slice(0, 10)
    serie.push(mapa.get(chave) ?? 0)
  }
  return serie
}

export function agruparDespesasPorCategoria(
  despesas: DespesaEmpresa[],
): Array<{ categoria: CategoriaDespesaEmpresa; valor: number }> {
  const mapa = new Map<CategoriaDespesaEmpresa, number>()
  for (const item of despesas) {
    mapa.set(item.categoria, (mapa.get(item.categoria) ?? 0) + item.valor)
  }
  return [...mapa.entries()]
    .map(([categoria, valor]) => ({ categoria, valor }))
    .sort((a, b) => b.valor - a.valor)
}

export function resumoFinanceiroEmpresa(params: {
  comissoes: Comissao[]
  despesas: DespesaEmpresa[]
  periodo: PeriodoFinanceiroEmpresa
}) {
  const comissoes = params.comissoes.filter((c) =>
    filtrarPorPeriodoData(c.created_at, params.periodo),
  )
  const despesas = params.despesas.filter((d) =>
    filtrarPorPeriodoData(d.data, params.periodo),
  )
  const receita = comissoes.reduce((a, c) => a + c.valor_empresa, 0)
  const comissao = comissoes.reduce((a, c) => a + c.valor_plataforma, 0)
  const gasto = despesas.reduce((a, c) => a + c.valor, 0)
  return {
    comissoes,
    despesas,
    receita,
    comissao,
    gasto,
    saldo: receita - gasto,
    sparkReceita: montarSerieDiaria(
      comissoes.map((c) => ({ data: c.created_at, valor: c.valor_empresa })),
    ),
    sparkComissao: montarSerieDiaria(
      comissoes.map((c) => ({ data: c.created_at, valor: c.valor_plataforma })),
    ),
    sparkDespesa: montarSerieDiaria(
      despesas.map((d) => ({ data: d.data, valor: d.valor })),
    ),
    sparkSaldo: montarSerieDiaria([
      ...comissoes.map((c) => ({ data: c.created_at, valor: c.valor_empresa })),
      ...despesas.map((d) => ({ data: d.data, valor: -d.valor })),
    ]),
    porCategoria: agruparDespesasPorCategoria(despesas),
  }
}
