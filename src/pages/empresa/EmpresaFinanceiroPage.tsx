import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { GraficoRosca } from '@/components/graficos/GraficoRosca'
import { Sparkline } from '@/components/graficos/Sparkline'
import { useAuth } from '@/contexts/AuthContext'
import type { ChaveTraducao } from '@/i18n/mensagens'
import { usarIdioma } from '@/i18n/usarIdioma'
import {
  fundirComissoesComViagens,
  resumoFinanceiroEmpresa,
  type PeriodoFinanceiroEmpresa,
} from '@/services/financeiroEmpresa'
import { listarDespesasEmpresaNuvem } from '@/services/nuvemDespesasEmpresa'
import { useDemoStore } from '@/store/demoStore'
import type { CategoriaDespesaEmpresa } from '@/types'
import { cn, formatarData, formatarMoeda } from '@/utils/format'
import './EmpresaFinanceiroPage.css'

const PERIODOS: PeriodoFinanceiroEmpresa[] = ['mes', 'trimestre', 'ano', 'tudo']

const CORES_CATEGORIA: Record<CategoriaDespesaEmpresa, string> = {
  combustivel: '#c9a46c',
  manutencao: '#7aa2ff',
  lavagem: '#6bc4a6',
  seguro: '#d98b8b',
  pedagio: '#b59ad9',
  outros: '#9aa3b2',
}

const CATEGORIAS: CategoriaDespesaEmpresa[] = [
  'combustivel',
  'manutencao',
  'lavagem',
  'seguro',
  'pedagio',
  'outros',
]

export function EmpresaFinanceiroPage() {
  const { t, locale } = usarIdioma()
  const { usuario } = useAuth()
  const empresa = useDemoStore((s) => s.obterEmpresaDoUsuario(usuario?.id ?? ''))
  const todasComissoes = useDemoStore((s) => s.comissoes)
  const todasDespesas = useDemoStore((s) => s.despesasEmpresa)
  const viagens = useDemoStore((s) => s.viagens)
  const salvarDespesaEmpresa = useDemoStore((s) => s.salvarDespesaEmpresa)
  const excluirDespesaEmpresa = useDemoStore((s) => s.excluirDespesaEmpresa)
  const aplicarDespesasEmpresaNuvem = useDemoStore((s) => s.aplicarDespesasEmpresaNuvem)

  const [periodo, setPeriodo] = useState<PeriodoFinanceiroEmpresa>('mes')
  const [categoria, setCategoria] = useState<CategoriaDespesaEmpresa>('combustivel')
  const [descricao, setDescricao] = useState('')
  const [valor, setValor] = useState('')
  const [data, setData] = useState(() => new Date().toISOString().slice(0, 10))
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState('')
  const [aviso, setAviso] = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!empresa?.id) return
    let ativo = true
    void listarDespesasEmpresaNuvem(empresa.id).then((lista) => {
      if (!ativo || !lista.length) return
      aplicarDespesasEmpresaNuvem(lista)
    })
    return () => {
      ativo = false
    }
  }, [empresa?.id, aplicarDespesasEmpresaNuvem])

  const comissoes = useMemo(
    () =>
      empresa?.id
        ? fundirComissoesComViagens(todasComissoes, viagens, empresa.id)
        : [],
    [todasComissoes, viagens, empresa?.id],
  )
  const despesas = useMemo(
    () => todasDespesas.filter((d) => d.empresa_id === empresa?.id),
    [todasDespesas, empresa?.id],
  )

  const resumo = useMemo(
    () => resumoFinanceiroEmpresa({ comissoes, despesas, periodo }),
    [comissoes, despesas, periodo],
  )

  const fatias = useMemo(
    () =>
      resumo.porCategoria.map((item) => ({
        rotulo: t(`empresa.financeiro.cat.${item.categoria}` as ChaveTraducao),
        valor: item.valor,
        cor: CORES_CATEGORIA[item.categoria],
      })),
    [resumo.porCategoria, t],
  )

  async function aoSalvarDespesa(e: FormEvent) {
    e.preventDefault()
    if (!empresa) return
    const valorNum = Number(String(valor).replace(',', '.'))
    if (!descricao.trim() || !Number.isFinite(valorNum) || valorNum <= 0 || !data) {
      setErro(t('empresa.financeiro.despesaInvalida'))
      setOk('')
      setAviso('')
      return
    }
    setSalvando(true)
    setErro('')
    setOk('')
    setAviso('')
    try {
      const { avisoNuvem } = await salvarDespesaEmpresa({
        empresa_id: empresa.id,
        categoria,
        descricao: descricao.trim(),
        valor: valorNum,
        data,
      })
      setDescricao('')
      setValor('')
      setOk(t('empresa.financeiro.despesaSalva'))
      if (avisoNuvem) setAviso(t('empresa.financeiro.avisoTabelaAusente'))
    } catch (err) {
      setErro(err instanceof Error ? err.message : t('empresa.financeiro.despesaErro'))
    } finally {
      setSalvando(false)
    }
  }

  async function aoExcluir(id: string) {
    setErro('')
    setOk('')
    setAviso('')
    try {
      const { avisoNuvem } = await excluirDespesaEmpresa(id)
      setOk(t('empresa.financeiro.despesaRemovida'))
      if (avisoNuvem) setAviso(t('empresa.financeiro.avisoTabelaAusente'))
    } catch (err) {
      setErro(err instanceof Error ? err.message : t('empresa.financeiro.despesaErro'))
    }
  }

  if (!empresa) {
    return (
      <div className="animar-entrada">
        <h1 className="fonte-display text-3xl">{t('empresa.financeiro.titulo')}</h1>
      </div>
    )
  }

  return (
    <div className="animar-entrada emp-fin">
      <div className="emp-fin-topo">
        <div>
          <h1 className="fonte-display text-3xl">{t('empresa.financeiro.titulo')}</h1>
          <p className="emp-fin-sub">{t('empresa.financeiro.sub')}</p>
        </div>
        <div className="emp-fin-periodos">
          {PERIODOS.map((item) => (
            <button
              key={item}
              type="button"
              className={cn('emp-fin-periodo', periodo === item && 'emp-fin-periodo--ativo')}
              onClick={() => setPeriodo(item)}
            >
              {t(`empresa.financeiro.periodo.${item}` as ChaveTraducao)}
            </button>
          ))}
        </div>
      </div>

      <div className="emp-fin-kpis">
        <article className="emp-fin-kpi">
          <div className="emp-fin-kpi-topo">
            <span>{t('empresa.financeiro.receita')}</span>
            <Sparkline valores={resumo.sparkReceita} cor="#6bc4a6" />
          </div>
          <strong className="fonte-display">{formatarMoeda(resumo.receita, locale)}</strong>
        </article>
        <article className="emp-fin-kpi">
          <div className="emp-fin-kpi-topo">
            <span>{t('empresa.financeiro.comissao')}</span>
            <Sparkline valores={resumo.sparkComissao} cor="#d98b8b" />
          </div>
          <strong className="fonte-display">{formatarMoeda(resumo.comissao, locale)}</strong>
        </article>
        <article className="emp-fin-kpi">
          <div className="emp-fin-kpi-topo">
            <span>{t('empresa.financeiro.despesas')}</span>
            <Sparkline valores={resumo.sparkDespesa} cor="#c9a46c" />
          </div>
          <strong className="fonte-display">{formatarMoeda(resumo.gasto, locale)}</strong>
        </article>
        <article className="emp-fin-kpi emp-fin-kpi--destaque">
          <div className="emp-fin-kpi-topo">
            <span>{t('empresa.financeiro.saldo')}</span>
            <Sparkline valores={resumo.sparkSaldo} cor="#f6f1e8" />
          </div>
          <strong className="fonte-display">{formatarMoeda(resumo.saldo, locale)}</strong>
        </article>
      </div>

      <div className="emp-fin-grade">
        <section className="cartao emp-fin-painel">
          <h2>{t('empresa.financeiro.despesasPorCategoria')}</h2>
          <div className="emp-fin-rosca">
            <GraficoRosca
              fatias={fatias}
              centroTitulo={t('empresa.financeiro.despesas')}
              centroValor={formatarMoeda(resumo.gasto, locale)}
            />
            <ul className="emp-fin-legenda">
              {fatias.length === 0 && <li>{t('empresa.financeiro.semDespesas')}</li>}
              {fatias.map((fatia) => (
                <li key={fatia.rotulo}>
                  <span style={{ background: fatia.cor }} />
                  <em>{fatia.rotulo}</em>
                  <strong>{formatarMoeda(fatia.valor, locale)}</strong>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="cartao emp-fin-painel">
          <h2>{t('empresa.financeiro.novaDespesa')}</h2>
          <form className="emp-fin-form" onSubmit={(e) => void aoSalvarDespesa(e)}>
            <label>
              <span>{t('empresa.financeiro.categoria')}</span>
              <select
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as CategoriaDespesaEmpresa)}
              >
                {CATEGORIAS.map((item) => (
                  <option key={item} value={item}>
                    {t(`empresa.financeiro.cat.${item}` as ChaveTraducao)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{t('empresa.financeiro.descricao')}</span>
              <input
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder={t('empresa.financeiro.descricaoPh')}
              />
            </label>
            <div className="emp-fin-form-linha">
              <label>
                <span>{t('empresa.financeiro.valor')}</span>
                <input
                  inputMode="decimal"
                  value={valor}
                  onChange={(e) => setValor(e.target.value)}
                  placeholder="0.00"
                />
              </label>
              <label>
                <span>{t('empresa.financeiro.data')}</span>
                <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
              </label>
            </div>
            <button type="submit" className="btn-primario" disabled={salvando}>
              {salvando ? t('empresa.financeiro.salvando') : t('empresa.financeiro.adicionar')}
            </button>
            {erro && <p className="emp-fin-erro">{erro}</p>}
            {ok && <p className="emp-fin-ok">{ok}</p>}
            {aviso && <p className="emp-fin-aviso">{aviso}</p>}
          </form>
        </section>
      </div>

      <section className="cartao emp-fin-painel">
        <h2>{t('empresa.financeiro.listaDespesas')}</h2>
        {resumo.despesas.length === 0 && (
          <p className="emp-fin-vazio">{t('empresa.financeiro.semDespesas')}</p>
        )}
        <div className="emp-fin-lista">
          {resumo.despesas.map((item) => (
            <article key={item.id} className="emp-fin-item">
              <div>
                <strong>
                  {item.descricao || t(`empresa.financeiro.cat.${item.categoria}` as ChaveTraducao)}
                </strong>
                <p>
                  {formatarData(item.data, locale)} ·{' '}
                  {t(`empresa.financeiro.cat.${item.categoria}` as ChaveTraducao)}
                </p>
              </div>
              <div className="emp-fin-item-acoes">
                <span>{formatarMoeda(item.valor, locale)}</span>
                <button type="button" className="btn-perigo" onClick={() => void aoExcluir(item.id)}>
                  {t('empresa.financeiro.excluir')}
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="cartao emp-fin-painel">
        <h2>{t('empresa.financeiro.lancamentos')}</h2>
        {resumo.comissoes.length === 0 && (
          <p className="emp-fin-vazio">{t('empresa.financeiro.semLancamentos')}</p>
        )}
        <div className="emp-fin-lista">
          {resumo.comissoes.map((c) => {
            const v = viagens.find((x) => x.id === c.viagem_id)
            return (
              <article key={c.id} className="emp-fin-item">
                <div>
                  <strong>{v?.codigo ?? c.viagem_id}</strong>
                  <p>{formatarData(c.created_at, locale)}</p>
                </div>
                <span>{formatarMoeda(c.valor_empresa, locale)}</span>
              </article>
            )
          })}
        </div>
      </section>
    </div>
  )
}
