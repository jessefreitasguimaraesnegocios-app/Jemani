import { retornoReserva, urlAutenticacao } from '@/lib/linksReserva'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth, rotaPorTipo } from '@/contexts/AuthContext'
import type { TipoUsuario } from '@/types'

export function RotaProtegida({ tipos }: { tipos?: TipoUsuario[] }) {
  const local = useLocation()
  const { usuario, carregando } = useAuth()

  if (carregando) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-[var(--color-slate)]">Carregando...</p>
      </div>
    )
  }

  if (!usuario) return <Navigate to={urlAutenticacao('/entrar', retornoReserva(local.pathname + local.search))} replace />

  if (tipos && !tipos.includes(usuario.tipo)) {
    return <Navigate to={rotaPorTipo(usuario.tipo)} replace />
  }

  return <Outlet />
}
