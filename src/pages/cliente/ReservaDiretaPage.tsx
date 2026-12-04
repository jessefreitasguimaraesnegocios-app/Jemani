import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useAuth, rotaPorTipo } from '@/contexts/AuthContext'
import { usarIdioma } from '@/i18n/usarIdioma'
import { modoDemoAtivo } from '@/lib/nuvemAtiva'
import { supabase } from '@/lib/supabase'
import { slugReservaValido, urlAutenticacao } from '@/lib/linksReserva'
import { empresaDaReservaAtual, guardarEmpresaDaReserva } from '@/lib/sessaoReservaDireta'
import { useDemoStore } from '@/store/demoStore'
import { ReservarPage } from './ReservarPage'

export type EmpresaReservaDireta = { id: string; nome_comercial: string; slug_reservas: string }

async function identificarEmpresa(slug: string): Promise<EmpresaReservaDireta | null> {
  if (!slugReservaValido(slug)) return null
  if (modoDemoAtivo()) {
    const empresa = useDemoStore.getState().empresas.find((e) =>
      e.slug_reservas === slug && e.status === 'ativa' && e.habilitada_receber)
    return empresa ? { id: empresa.id, nome_comercial: empresa.nome_comercial, slug_reservas: slug } : null
  }
  if (!supabase) throw new Error('Supabase')
  const { data, error } = await supabase.rpc('empresa_reserva_direta', { p_slug: slug }).maybeSingle()
  if (error) throw error
  return data as EmpresaReservaDireta | null
}

export function ReservaDiretaPage({ interna = false }: { interna?: boolean }) {
  const { slug = '' } = useParams()
  const { usuario, carregando } = useAuth()
  const { t } = usarIdioma()
  const [resultado, setResultado] = useState<{ slug: string; empresa: EmpresaReservaDireta | null; erro?: boolean }>()
  const [tentativa, setTentativa] = useState(0)
  useEffect(() => {
    let ativa = true
    setResultado(undefined)
    void identificarEmpresa(slug).then(
      (empresa) => {
        if (!ativa) return
        if (empresa) guardarEmpresaDaReserva(empresa.slug_reservas)
        setResultado({ slug, empresa })
      },
      () => { if (ativa) setResultado({ slug, empresa: null, erro: true }) },
    )
    return () => { ativa = false }
  }, [slug, tentativa])

  if (carregando || resultado?.slug !== slug) return <p role="status" className="p-6">{t('comum.carregando')}</p>
  const empresa = resultado.empresa
  const empresaDaSessao = empresaDaReservaAtual()
  if (!empresa) return (
    <main className="cartao mx-auto my-8 max-w-lg space-y-4">
      <h1 className="fonte-display text-2xl">{t(resultado.erro ? 'direta.falha' : 'direta.indisponivel')}</h1>
      {resultado.erro && <button className="btn-secundario" onClick={() => setTentativa((n) => n + 1)}>{t('direta.tentar')}</button>}
      {empresaDaSessao === slug ? (
        <Link className="btn-primario" to="/app">{t('comum.voltar')}</Link>
      ) : empresaDaSessao ? (
        <Link className="btn-primario" to={'/app/reservar/' + empresaDaSessao}>{t('comum.voltar')}</Link>
      ) : (
        <Link className="btn-primario" to="/app/reservar">{t('direta.marketplace')}</Link>
      )}
    </main>
  )
  if (usuario?.tipo === 'cliente') {
    if (!interna) return <Navigate replace to={'/app/reservar/' + slug} />
    return <ReservarPage key={slug} empresaDireta={empresa} />
  }

  const retorno = '/reservar/' + slug
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4">
      <section className="cartao space-y-4">
        <h1 className="fonte-display text-3xl">{t('direta.reservar', { empresa: empresa.nome_comercial })}</h1>
        {usuario ? <>
          <p>{t('direta.contaCliente')}</p>
          <Link className="btn-secundario" to={rotaPorTipo(usuario.tipo)}>{t('comum.voltar')}</Link>
        </> : <div className="flex flex-wrap gap-2">
          <Link className="btn-primario" to={urlAutenticacao('/entrar', retorno)}>{t('comum.entrar')}</Link>
          <Link className="btn-secundario" to={urlAutenticacao('/cadastrar', retorno)}>{t('comum.criarConta')}</Link>
        </div>}
      </section>
    </main>
  )
}

export function FormularioReserva() {
  const { slug } = useParams()
  if (slug) return <ReservaDiretaPage interna />

  const empresaDaSessao = empresaDaReservaAtual()
  return empresaDaSessao
    ? <Navigate replace to={'/app/reservar/' + empresaDaSessao} />
    : <ReservarPage />
}
