import { useEffect, useState, type FormEvent } from 'react'
import { DialogoConfirmacao } from '@/components/DialogoConfirmacao'
import { usarIdioma } from '@/i18n/usarIdioma'
import { supabase } from '@/lib/supabase'
import { formatarData } from '@/utils/format'

type Cupom = { codigo: string; percentual: number; criado_em: string; utilizado: boolean }

export function AdminCuponsPage() {
  const { t, locale } = usarIdioma()
  const [quantidade, setQuantidade] = useState('10')
  const [percentual, setPercentual] = useState('10')
  const [cupons, setCupons] = useState<Cupom[]>([])
  const [lote, setLote] = useState<Cupom[]>([])
  const [carregando, setCarregando] = useState(true)
  const [gerando, setGerando] = useState(false)
  const [erro, setErro] = useState('')
  const [copiado, setCopiado] = useState(false)
  const [mostrarCodigos, setMostrarCodigos] = useState(false)
  const [cupomParaExcluir, setCupomParaExcluir] = useState('')
  const [excluindo, setExcluindo] = useState('')
  const [cupomExcluido, setCupomExcluido] = useState('')

  useEffect(() => {
    const db = supabase
    if (!db) {
      setErro(t('cupom.indisponivel'))
      setCarregando(false)
      return
    }
    const controller = new AbortController()
    void db.rpc('listar_cupons_corrida').abortSignal(controller.signal).then(({ data, error }) => {
      if (controller.signal.aborted) return
      if (error) setErro(error.message)
      else setCupons(data ?? [])
      setCarregando(false)
    })
    return () => controller.abort()
  }, [t])

  async function gerar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || gerando) return
    setGerando(true)
    setErro('')
    try {
      const { data, error } = await supabase.rpc('gerar_cupons_corrida', {
        p_quantidade: Number(quantidade),
        p_percentual: Number(percentual),
      })
      if (error) throw new Error(error.message)
      const novos: Cupom[] = data ?? []
      setLote(novos)
      setCopiado(false)
      setMostrarCodigos(false)
      setCupons((atuais) => [...novos, ...atuais].slice(0, 500))
    } catch (error) {
      setErro(error instanceof Error ? error.message : t('cupom.indisponivel'))
    } finally {
      setGerando(false)
    }
  }

  const codigosDoLote = lote.map((cupom) => cupom.codigo).join('\n')

  async function copiarLote() {
    try {
      await navigator.clipboard.writeText(codigosDoLote)
      setCopiado(true)
    } catch {
      setMostrarCodigos(true)
    }
  }

  async function excluirCupom(codigo: string) {
    if (!supabase || excluindo) return
    setCupomParaExcluir('')
    setExcluindo(codigo)
    setCupomExcluido('')
    setErro('')
    try {
      const { error } = await supabase.rpc('excluir_cupom_corrida', { p_codigo: codigo })
      if (error) throw new Error(error.message)
      setCupons((atuais) => atuais.filter((cupom) => cupom.codigo !== codigo))
      setLote((atual) => atual.filter((cupom) => cupom.codigo !== codigo))
      setCopiado(false)
      setCupomExcluido(codigo)
    } catch (error) {
      setErro(error instanceof Error ? error.message : t('cupom.indisponivel'))
    } finally {
      setExcluindo('')
    }
  }

  return (
    <div className="animar-entrada space-y-4">
      <h1 className="fonte-display text-3xl">{t('cupom.titulo')}</h1>
      <form className="cartao space-y-3" onSubmit={(event) => void gerar(event)}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="rotulo">
            {t('cupom.quantidade')}
            <input className="campo mt-1" type="number" min={1} max={500} step={1}
              required value={quantidade} onChange={(event) => setQuantidade(event.target.value)} />
          </label>
          <label className="rotulo">
            {t('cupom.percentual')}
            <input className="campo mt-1" type="number" min={1} max={99} step={1}
              required value={percentual} onChange={(event) => setPercentual(event.target.value)} />
          </label>
        </div>
        <p className="text-sm text-[var(--color-slate)]">{t('cupom.usoUnico')}</p>
        <button className="btn-primario" type="submit" disabled={!supabase || carregando || gerando}>
          {t(gerando ? 'comum.carregando' : 'cupom.gerar')}
        </button>
      </form>

      {erro && <p role="alert" className="text-[var(--color-danger)]">{erro}</p>}
      {cupomExcluido && <p role="status">{t('cupom.excluido', { codigo: cupomExcluido })}</p>}
      {lote.length > 0 && (
        <div className="cartao space-y-2">
          <p role="status">{t('cupom.gerados', { quantidade: lote.length })}</p>
          <button className="btn-secundario" type="button" onClick={() => void copiarLote()}>
            {t(copiado ? 'cupom.copiados' : 'cupom.copiar')}
          </button>
          {mostrarCodigos && (
            <textarea aria-label={t('cupom.codigos')} className="campo block" readOnly
              value={codigosDoLote} rows={Math.min(lote.length, 10)}
              onFocus={(event) => event.target.select()} />
          )}
        </div>
      )}

      <section className="cartao space-y-3">
        <h2 className="fonte-display text-2xl">{t('cupom.recentes')}</h2>
        {carregando ? <p role="status">{t('comum.carregando')}</p> : cupons.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-current/15">
                  {[t('cupom.codigo'), t('cupom.desconto'), t('cupom.criado'), t('cupom.status'), t('cupom.acoes')].map((rotulo) => (
                    <th key={rotulo} scope="col" className="p-2">{rotulo}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cupons.map((cupom) => (
                  <tr key={cupom.codigo} className="border-b border-current/10">
                    <td className="whitespace-nowrap p-2 font-mono">{cupom.codigo}</td>
                    <td className="p-2">{cupom.percentual}%</td>
                    <td className="whitespace-nowrap p-2">{formatarData(cupom.criado_em.slice(0, 10), locale)}</td>
                    <td className="whitespace-nowrap p-2">{t(cupom.utilizado ? 'cupom.usado' : 'cupom.disponivel')}</td>
                    <td className="p-2">
                      <button type="button" className="btn-secundario" disabled={Boolean(excluindo)}
                        aria-label={t('cupom.excluirCodigo', { codigo: cupom.codigo })}
                        onClick={() => setCupomParaExcluir(cupom.codigo)}>
                        {t(excluindo === cupom.codigo ? 'comum.carregando' : 'cupom.excluir')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-sm">{t('cupom.vazio')}</p>}
      </section>

      {cupomParaExcluir && (
        <DialogoConfirmacao
          titulo={t('cupom.excluirTitulo')}
          mensagem={t('cupom.excluirConfirma', { codigo: cupomParaExcluir })}
          rotuloConfirmar={t('cupom.excluir')}
          rotuloCancelar={t('cupom.cancelar')}
          perigo
          aoCancelar={() => setCupomParaExcluir('')}
          aoConfirmar={() => void excluirCupom(cupomParaExcluir)}
        />
      )}
    </div>
  )
}
