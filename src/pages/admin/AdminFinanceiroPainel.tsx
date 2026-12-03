import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { GraficoRosca } from '@/components/graficos/GraficoRosca'
import { Sparkline } from '@/components/graficos/Sparkline'
import type { ChaveTraducao } from '@/i18n/mensagens'
import { usarIdioma } from '@/i18n/usarIdioma'
import {
  fundirComissoesGlobais,
  resumoPainelAdmin,
} from '@/services/financeiroAdmin'
import type { PeriodoFinanceiroEmpresa } from '@/services/financeiroEmpresa'
import { listarComissoesNuvem } from '@/services/nuvemComissoes'
import { useDemoStore } from '@/store/demoStore'
import type { CategoriaDespesaPlataforma } from '@/types'
import { cn, formatarData, formatarMoeda } from '@/utils/format'
import './AdminFinanceiroPainel.css'

const PERIODOS: PeriodoFinanceiroEmpresa[] = ['mes', 'trimestre', 'ano', 'tudo']

const CORES_EMPRESA = ['#c9a46c', '#7aa2ff', '#6bc4a6', '#d98b8b', '#b59ad9', '#9aa3b2', '#e0b35a']

const CORES_CATEGORIA: Record<CategoriaDespesaPlataforma, string> = {
  marketing: '#c9a46c',
  infraestrutura: '#7aa2ff',
  software: '#6bc4a6',
  suporte: '#d98b8b',
  juridico: '#b59ad9',
  outros: '#9aa3b2',
}

const CATEGORIAS: CategoriaDespesaPlataforma[] = [
  'marketing',
  'infraestrutura',
  'software',
  'suporte',
  'juridico',
  'outros',
]

export function AdminFinanceiroPainel() {
  const { t, locale } = usarIdioma()
  const comissoesStore = useDemoStore((s) => s.comissoes)
  const despesas = useDemoStore((s) => s.despesasPlataforma)
  const viagens = useDemoStore((s) => s.viagens)
  const empresas = useDemoStore((s) => s.empresas)
  const aplicarComissoesNuvem = useDemoStore((s) => s.aplicarComissoesNuvem)
  const salvarDespesaPlataforma = useDemoStore((s) => s.salvarDespesaPlataforma)
  const excluirDespesaPlataforma = useDemoStore((s) => s.excluirDespesaPlataforma)

  const [periodo, setPeriodo] = useState<PeriodoFinanceiroEmpresa>('mes')
  const [categoria, setCategoria] = useState<CategoriaDespesaPlataforma>('marketing')
  const [descricao, setDescricao] = useState('')
  const [valor, setValor] = useState('')
  const [data, setData] = useState(() => new Date().toISOString().slice(0, 10))
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState('')
  const [donutModo, setDonutModo] = useState<'comissao' | 'despesas'>('comissao')

  useEffect(() => {
    let ativo = true
    void listarComissoesNuvem().then((lista) => {
      if (!ativo || !lista.length) return
      aplicarComissoesNuvem(lista)
    })
    return () => {
      ativo = false
    }
  }, [aplicarComissoesNuvem])

  const comissoes = useMemo(
    () => fundirComissoesGlobais(comissoesStore, viagens),
    [comissoesStore, viagens],
  )

  const resumo = useMemo(
    () => resumoPainelAdmin({ comissoes, despesas, empresas, periodo }),
    [comissoes, despesas, empresas, periodo],
  )

  const fatias = useMemo(() => {
    if (donutModo === 'despesas') {
      return resumo.porCategoria.map((item) => ({
        rotulo: t(`admin.financeiro.catPlat.${item.categoria}` as ChaveTraducao),
        valor: item.valor,
        cor: CORES_CATEGORIA[item.categoria],
      }))
    }
    return resumo.porEmpresa.slice(0, 7).map((item, indice) => ({
      rotulo: item.nome,
      valor: item.valor,
      cor: CORES_EMPRESA[indice % CORES_EMPRESA.length],
    }))
  }, [donutModo, resumo.porCategoria, resumo.porEmpresa, t])

  function aoSalvar(e: FormEvent) {
    e.preventDefault()
    const valorNum = Number(String(valor).replace(',', '.'))
    if (!descricao.trim() || !Number.isFinite(valorNum) || valorNum <= 0 || !data) {
      setErro(t('admin.financeiro.despesaInvalida'))
      setOk('')
      return
    }
    try {
      salvarDespesaPlataforma({
        categoria,
        descricao: descricao.trim(),
        valor: valorNum,
        data,
      })
      setDescricao('')
      setValor('')
      setErro('')
      setOk(t('admin.financeiro.despesaSalva'))
    } catch (err) {
      setErro(err instanceof Error ? err.message : t('admin.financeiro.despesaErro'))
      setOk('')
    }
  }

  function aoExcluir(id: string) {
    excluirDespesaPlataforma(id)
    setOk(t('admin.financeiro.despesaRemovida'))
    setErro('')
  }

  const mapaEmpresas = useMemo(
    () => new Map(empresas.map((e) => [e.id, e.nome_comercial])),
    [empresas],
  )

  return (
    <div className="fin-dash">
      <div className="fin-dash-topo">
        <div>
          <h2 className="fin-dash-titulo">{t('admin.financeiro.painelTitulo')}</h2>
          <p className="fin-dash-sub">{t('admin.financeiro.painelSub')}</p>
        </div>
        <div className="fin-dash-periodos">
          {PERIODOS.map((item) => (
            <button
              key={item}
              type="button"
              className={cn('fin-dash-periodo', periodo === item && 'fin-dash-periodo--ativo')}
              onClick={() => setPeriodo(item)}
            >
              {t(`admin.financeiro.periodoRapido.${item}` as ChaveTraducao)}
            </button>
          ))}
        </div>
      </div>

      <div className="fin-dash-kpis">
        <article className="fin-dash-kpi">
          <div className="fin-dash-kpi-topo">
            <span>{t('admin.financeiro.volume')}</span>
            <Sparkline valores={resumo.sparkVolume} cor="#6bc4a6" />
          </div>
          <strong className="fonte-display">{formatarMoeda(resumo.volume, locale)}</strong>
        </article>
        <article className="fin-dash-kpi">
          <div className="fin-dash-kpi-topo">
            <span>{t('admin.financeiro.comissaoPlataforma')}</span>
            <Sparkline valores={resumo.sparkComissao} cor="#d98b8b" />
          </div>
          <strong className="fonte-display">{formatarMoeda(resumo.comissao, locale)}</strong>
        </article>
        <article className="fin-dash-kpi">
          <div className="fin-dash-kpi-topo">
            <span>{t('admin.financeiro.valorEmpresas')}</span>
            <Sparkline valores={resumo.sparkRepasse} cor="#7aa2ff" />
          </div>
          <strong className="fonte-display">{formatarMoeda(resumo.repasse, locale)}</strong>
        </article>
        <article className="fin-dash-kpi fin-dash-kpi--destaque">
          <div className="fin-dash-kpi-topo">
            <span>{t('admin.financeiro.saldoPlataforma')}</span>
            <Sparkline valores={resumo.sparkSaldo} cor="#f6f1e8" />
          </div>
          <strong className="fonte-display">{formatarMoeda(resumo.saldo, locale)}</strong>
        </article>
      </div>

      <div className="fin-dash-grade">
        <section className="cartao fin-dash-painel">
          <div className="fin-dash-painel-cabeca">
            <h3>
              {donutModo === 'comissao'
                ? t('admin.financeiro.comissaoPorEmpresa')
                : t('admin.financeiro.despesasPorCategoria')}
            </h3>
            <div className="fin-dash-toggle">
              <button
                type="button"
                className={cn(donutModo === 'comissao' && 'fin-dash-toggle--ativo')}
                onClick={() => setDonutModo('comissao')}
              >
                {t('admin.financeiro.donutComissao')}
              </button>
              <button
                type="button"
                className={cn(donutModo === 'despesas' && 'fin-dash-toggle--ativo')}
                onClick={() => setDonutModo('despesas')}
              >
                {t('admin.financeiro.donutDespesas')}
              </button>
            </div>
          </div>
          <div className="fin-dash-rosca">
            <GraficoRosca
              fatias={fatias}
              centroTitulo={
                donutModo === 'comissao'
                  ? t('admin.financeiro.comissaoPlataforma')
                  : t('admin.financeiro.despesasOps')
              }
              centroValor={formatarMoeda(
                donutModo === 'comissao' ? resumo.comissao : resumo.gasto,
                locale,
              )}
            />
            <ul className="fin-dash-legenda">
              {fatias.length === 0 && (
                <li>
                  {donutModo === 'comissao'
                    ? t('admin.financeiro.semComissoesPeriodo')
                    : t('admin.financeiro.semDespesasPeriodo')}
                </li>
              )}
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

        <section className="cartao fin-dash-painel">
          <h3>{t('admin.financeiro.novaDespesaOps')}</h3>
          <form className="fin-dash-form" onSubmit={aoSalvar}>
            <label>
              <span>{t('admin.financeiro.categoria')}</span>
              <select
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as CategoriaDespesaPlataforma)}
              >
                {CATEGORIAS.map((item) => (
                  <option key={item} value={item}>
                    {t(`admin.financeiro.catPlat.${item}` as ChaveTraducao)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{t('admin.financeiro.descricaoOps')}</span>
              <input
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder={t('admin.financeiro.descricaoOpsPh')}
              />
            </label>
            <div className="fin-dash-form-linha">
              <label>
                <span>{t('admin.financeiro.valorOps')}</span>
                <input
                  inputMode="decimal"
                  value={valor}
                  onChange={(e) => setValor(e.target.value)}
                  placeholder="0.00"
                />
              </label>
              <label>
                <span>{t('admin.financeiro.dataOps')}</span>
                <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
              </label>
            </div>
            <button type="submit" className="btn-primario">
              {t('admin.financeiro.adicionarDespesa')}
            </button>
            {erro && <p className="fin-dash-erro">{erro}</p>}
            {ok && <p className="fin-dash-ok">{ok}</p>}
          </form>
        </section>
      </div>

      <section className="cartao fin-dash-painel">
        <h3>{t('admin.financeiro.listaDespesasOps')}</h3>
        {resumo.despesas.length === 0 && (
          <p className="fin-dash-vazio">{t('admin.financeiro.semDespesasPeriodo')}</p>
        )}
        <div className="fin-dash-lista">
          {resumo.despesas.map((item) => (
            <article key={item.id} className="fin-dash-item">
              <div>
                <strong>
                  {item.descricao ||
                    t(`admin.financeiro.catPlat.${item.categoria}` as ChaveTraducao)}
                </strong>
                <p>
                  {formatarData(item.data, locale)} ·{' '}
                  {t(`admin.financeiro.catPlat.${item.categoria}` as ChaveTraducao)}
                </p>
              </div>
              <div className="fin-dash-item-acoes">
                <span>{formatarMoeda(item.valor, locale)}</span>
                <button type="button" className="btn-perigo" onClick={() => aoExcluir(item.id)}>
                  {t('admin.financeiro.excluirDespesa')}
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="cartao fin-dash-painel">
        <h3>{t('admin.financeiro.ultimosRepasses')}</h3>
        {resumo.comissoes.length === 0 && (
          <p className="fin-dash-vazio">{t('admin.financeiro.semComissoesPeriodo')}</p>
        )}
        <div className="fin-dash-lista">
          {resumo.comissoes.slice(0, 20).map((c) => {
            const viagem = viagens.find((v) => v.id === c.viagem_id)
            return (
              <article key={c.id} className="fin-dash-item">
                <div>
                  <strong>
                    {viagem?.codigo ?? c.viagem_id.slice(0, 8)} ·{' '}
                    {mapaEmpresas.get(c.empresa_id) ?? t('admin.financeiro.chipSemEmpresa')}
                  </strong>
                  <p>
                    {formatarData(c.created_at, locale)} ·{' '}
                    {t('admin.financeiro.comissaoLinha', {
                      valor: formatarMoeda(c.valor_plataforma, locale),
                    })}
                  </p>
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
