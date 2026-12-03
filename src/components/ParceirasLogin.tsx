import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { usarIdioma } from '@/i18n/usarIdioma'
import { supabase } from '@/lib/supabase'
import { useDemoStore } from '@/store/demoStore'

type Parceira = { nome_comercial: string }

export function ParceirasLogin({ modoDemo }: { modoDemo: boolean }) {
  const { t } = usarIdioma()
  const empresasDemo = useDemoStore((s) => s.empresas)
  const [parceiras, setParceiras] = useState<Parceira[]>([])

  useEffect(() => {
    if (modoDemo || !supabase) return
    const controller = new AbortController()
    void supabase.rpc('parceiras_publicas_login').abortSignal(controller.signal).then(({ data, error }) => {
      if (!controller.signal.aborted && !error) setParceiras(data ?? [])
    })
    return () => controller.abort()
  }, [modoDemo])

  const nomes = [...new Set((modoDemo
    ? empresasDemo.filter((empresa) => empresa.status === 'ativa' && empresa.habilitada_receber)
    : parceiras
  ).map((empresa) => empresa.nome_comercial.trim()).filter(Boolean))]
  if (!nomes.length) return null
  return <FaixaParceiras key={JSON.stringify(nomes)} nomes={nomes} titulo={t('entrar.parceiras')} />
}

function FaixaParceiras({ nomes, titulo }: { nomes: string[]; titulo: string }) {
  const { t } = usarIdioma()
  const trilho = useRef<HTMLDivElement>(null)
  const grupo = useRef<HTMLUListElement>(null)
  const varias = nomes.length > 1
  const [pausado, setPausado] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  function avancar(direcao: number) {
    const faixa = trilho.current
    const largura = grupo.current?.getBoundingClientRect().width
    if (faixa && largura) {
      const movimentoReduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      faixa.scrollBy({ left: direcao * largura / nomes.length, behavior: movimentoReduzido ? 'auto' : 'smooth' })
    }
  }

  useEffect(() => {
    const faixa = trilho.current
    const lista = grupo.current
    if (!varias || !faixa || !lista) return
    const centralizar = () => { faixa.scrollLeft = lista.getBoundingClientRect().width }
    centralizar()
    const observador = new ResizeObserver(centralizar)
    observador.observe(faixa)
    return () => observador.disconnect()
  }, [varias])

  useEffect(() => {
    if (!varias || pausado) return
    const faixa = trilho.current
    const quantidade = nomes.length
    const timer = window.setInterval(() => {
      const largura = grupo.current?.getBoundingClientRect().width
      if (!faixa || !largura || document.hidden || faixa.matches(':hover, :focus-within')) return
      const movimentoReduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      faixa.scrollBy({ left: largura / quantidade, behavior: movimentoReduzido ? 'auto' : 'smooth' })
    }, 3400)
    return () => window.clearInterval(timer)
  }, [nomes.length, pausado, varias])

  function repetir() {
    const faixa = trilho.current
    const largura = grupo.current?.getBoundingClientRect().width
    if (!varias || !faixa || !largura) return
    if (faixa.scrollLeft < largura / 2) {
      faixa.scrollLeft += largura
    } else if (faixa.scrollLeft >= largura * 2 - 2) {
      faixa.scrollLeft -= largura
    }
  }

  return (
    <section className="entrar-parceiras" aria-label={titulo}>
      <div className="entrar-parceiras-faixa">
        {varias && <button type="button" aria-label={t('entrar.anterior')} onClick={() => avancar(-1)}><ChevronLeft size={19} aria-hidden /></button>}
        <div
          className="entrar-parceiras-trilho"
          ref={trilho}
          onScroll={repetir}
          style={{ maxWidth: `calc(${nomes.length} * (var(--parceira-largura) + .55rem))` }}
        >
          {(varias ? [0, 1, 2] : [1]).map((copia) => (
            <ul className="entrar-parceiras-grupo" key={copia} ref={copia === 1 ? grupo : undefined} aria-hidden={copia !== 1 || undefined}>
              {nomes.map((nome) => (
                <li className="entrar-parceira" key={nome}>
                  <span className="entrar-parceira-monograma" aria-hidden>
                    {nome.split(/\s+/).slice(0, 2).map((palavra) => Array.from(palavra)[0]).join('')}
                  </span>
                  <span>{nome}</span>
                </li>
              ))}
            </ul>
          ))}
        </div>
        {varias && <button type="button" aria-label={t('entrar.proxima')} onClick={() => avancar(1)}><ChevronRight size={19} aria-hidden /></button>}
      </div>
      {varias && (
        <button className="entrar-parceiras-pausa" type="button" aria-label={t(pausado ? 'entrar.retomar' : 'entrar.pausar')} onClick={() => setPausado((valor) => !valor)}>
          {pausado ? <Play size={13} aria-hidden /> : <Pause size={13} aria-hidden />}
        </button>
      )}
    </section>
  )
}
