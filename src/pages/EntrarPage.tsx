import { retornoReserva, urlAutenticacao } from '@/lib/linksReserva'
import { useState, type FormEvent } from 'react'
import { Mail, Shield } from 'lucide-react'
import { ParceirasLogin } from '@/components/ParceirasLogin'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth, rotaPorTipo } from '@/contexts/AuthContext'
import { usarIdioma } from '@/i18n/usarIdioma'
import type { ChaveTraducao } from '@/i18n/mensagens'
import './EntrarPage.css'

const CONTAS_DEMO: Array<{ email: string; chave: ChaveTraducao }> = [
  { email: 'cliente@jemani.app', chave: 'entrar.perfilCliente' },
  { email: 'empresa@lapremier.app', chave: 'entrar.perfilEmpresaLa' },
  { email: 'motorista@jemani.app', chave: 'entrar.perfilMotorista' },
  { email: 'admin@jemani.app', chave: 'entrar.perfilAdmin' },
]

export function EntrarPage() {
  const { entrar, modoDemo, senhaDemo } = useAuth()
  const navigate = useNavigate()
  const [parametros] = useSearchParams()
  const retorno = retornoReserva(parametros.get('retorno'))
  const { t } = usarIdioma()
  const [etapaEmail, setEtapaEmail] = useState(false)
  const [email, setEmail] = useState(modoDemo ? 'cliente@jemani.app' : '')
  const [senha, setSenha] = useState(modoDemo ? senhaDemo : '')
  const [erro, setErro] = useState('')
  const [avisoSocial, setAvisoSocial] = useState('')
  const [carregando, setCarregando] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setErro('')
    setCarregando(true)
    try {
      const usuario = await entrar(email, senha)
      navigate(usuario.tipo === 'cliente' && retorno ? retorno : rotaPorTipo(usuario.tipo), { replace: true })
    } catch (err) {
      setErro(err instanceof Error ? err.message : t('entrar.falha'))
    } finally {
      setCarregando(false)
    }
  }

  function avisarSocial(provedor: 'apple' | 'google') {
    setAvisoSocial(
      provedor === 'apple' ? t('entrar.appleEmBreve') : t('entrar.googleEmBreve'),
    )
  }

  return (
    <main className="entrar-tela">
      <div className="entrar-experiencia">
        <section className="entrar-hero">
          <img className="entrar-hero-foto" src="/images/jemani-login-la.jpg" alt="" fetchPriority="high" />
          <div className="entrar-hero-conteudo">
            <Link to="/" className="entrar-marca" aria-label="Jemani">
              <span className="entrar-monograma" aria-hidden>J</span>
              <span className="entrar-nome fonte-display">Jemani</span>
            </Link>
            <p className="entrar-marca-servico">{t('entrar.servico')}</p>
            <p className="entrar-apresentacao">{t('entrar.apresentacao')}</p>
            <ParceirasLogin modoDemo={modoDemo} />
          </div>
        </section>
        <div className="entrar-conteudo">

          {!etapaEmail ? (
            <section className="entrar-opcoes" aria-labelledby="entrar-titulo">
              <h1 id="entrar-titulo" className="entrar-titulo-acesso fonte-display">{t('entrar.titulo')}</h1>
              <button
                type="button"
                className="entrar-btn-apple"
                onClick={() => avisarSocial('apple')}
              >
                <IconeApple />
                <span>{t('entrar.apple')}</span>
              </button>

              <button
                type="button"
                className="entrar-btn-google"
                onClick={() => avisarSocial('google')}
              >
                <IconeGoogle />
                <span>{t('entrar.google')}</span>
              </button>

              <div className="entrar-divisor" aria-hidden>{t('entrar.ou')}</div>
              <button
                type="button"
                className="entrar-btn-email"
                onClick={() => {
                  setAvisoSocial('')
                  setEtapaEmail(true)
                }}
              >
                <Mail size={19} aria-hidden />
                {t('entrar.continuarEmail')}
              </button>

              {avisoSocial && <p className="entrar-aviso-social" role="status">{avisoSocial}</p>}

              <p className="entrar-cadastro">
                {t('entrar.semConta')}{' '}
                <Link to={urlAutenticacao('/cadastrar', retorno)}>{t('entrar.cadastre')}</Link>
              </p>
            </section>
          ) : (
            <div className="entrar-cartao">
              <button
                type="button"
                className="entrar-voltar"
                onClick={() => {
                  setErro('')
                  setEtapaEmail(false)
                }}
              >
                ← {t('comum.voltar')}
              </button>
              <h1 className="fonte-display entrar-titulo">{t('entrar.titulo')}</h1>
              <p className="entrar-subtitulo">{t('entrar.subtitulo')}</p>

              <form className="entrar-formulario" onSubmit={handleSubmit}>
                <div>
                  <label className="rotulo" htmlFor="email">
                    {t('comum.email')}
                  </label>
                  <input
                    id="email"
                    className="campo"
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="rotulo" htmlFor="senha">
                    {t('comum.senha')}
                  </label>
                  <input
                    id="senha"
                    className="campo"
                    type="password"
                    autoComplete="current-password"
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    required
                  />
                </div>
                {erro && <p className="entrar-erro" role="alert">{erro}</p>}
                <button type="submit" className="btn-primario w-full" disabled={carregando}>
                  {carregando ? t('entrar.entrando') : t('comum.entrar')}
                </button>
              </form>

              <p className="entrar-cadastro">
                {t('entrar.semConta')}{' '}
                <Link to={urlAutenticacao('/cadastrar', retorno)}>{t('entrar.cadastre')}</Link>
              </p>

              {modoDemo && (
                <div className="entrar-demo">
                  <p className="entrar-demo-titulo">{t('entrar.contasDemo')}</p>
                  <p className="entrar-demo-texto">
                    {t('config.demoTexto', { senha: senhaDemo })}
                  </p>
                  <div className="entrar-demo-lista">
                    {CONTAS_DEMO.map((c) => (
                      <button
                        key={c.email}
                        type="button"
                        className="btn-secundario w-full !justify-between !py-2 text-left text-sm"
                        onClick={() => {
                          setEmail(c.email)
                          setSenha(senhaDemo)
                        }}
                      >
                        <span>{t(c.chave)}</span>
                        <span className="text-[var(--color-slate)]">{c.email}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <footer className="entrar-rodape">
        <Shield size={15} aria-hidden />
        <Link to="/privacidade">{t('entrar.privacidade')}</Link>
        <span aria-hidden>·</span>
        <Link to="/termos">{t('entrar.termos')}</Link>
      </footer>
    </main>
  )
}

function IconeApple() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden fill="currentColor">
      <path d="M16.365 1.43c0 1.14-.42 2.2-1.18 3.01-.79.84-2.1 1.49-3.2 1.4-.14-1.1.4-2.27 1.16-3.05.79-.82 2.17-1.42 3.22-1.36zM20.5 17.2c-.58 1.34-.86 1.93-1.61 3.11-1.05 1.6-2.53 3.59-4.36 3.61-1.62.02-2.04-1.06-4.25-1.05-2.21.01-2.67 1.07-4.29 1.05-1.83-.02-3.23-1.82-4.28-3.42C-.2 17.3-1.1 12.58.9 9.3c1.13-1.84 2.92-3 4.66-3 1.74 0 2.83 1.08 4.27 1.08 1.4 0 2.25-1.09 4.26-1.09 1.52 0 3.12.83 4.24 2.26-3.73 2.04-3.12 7.35.17 8.65z" />
    </svg>
  )
}

function IconeGoogle() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.4 12 2.4 6.9 2.4 2.8 6.5 2.8 11.6S6.9 20.8 12 20.8c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
      />
      <path fill="#34A853" d="M3.9 14.5l3.2-2.5c.9 2.3 2.8 3.5 4.9 3.5 1.2 0 2.3-.4 3.1-1.1l3.1 2.4c-1.8 1.7-4.2 2.7-7.1 2.7-3.8 0-7-2.2-8.5-5.4z" />
      <path fill="#FBBC05" d="M12 5.6c1.6 0 3 .5 4.1 1.6l3.1-3.1C17.4 2.4 14.9 1.4 12 1.4 7.8 1.4 4.2 3.9 2.6 7.6l3.5 2.7C7.2 7.4 9.4 5.6 12 5.6z" />
      <path fill="#4285F4" d="M21.1 11.5c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.4-1.1 2.4-2.2 3.1l3.1 2.4c1.8-1.7 2.7-4.2 2.7-7.8z" />
    </svg>
  )
}
