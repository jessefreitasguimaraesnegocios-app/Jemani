import { useEffect, useState } from 'react'
import { chaveDiaOperacao } from '@/services/quadroViagens'

/** Atualiza quando vira o dia no fuso da operação, para o Kanban resetar à meia-noite. */
export function usarDiaQuadro() {
  const [dia, setDia] = useState(() => chaveDiaOperacao())

  useEffect(() => {
    const id = window.setInterval(() => {
      const atual = chaveDiaOperacao()
      setDia((anterior) => (anterior === atual ? anterior : atual))
    }, 15_000)
    return () => window.clearInterval(id)
  }, [])

  return dia
}
