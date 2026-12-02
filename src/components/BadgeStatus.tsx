import { useAuth } from '@/contexts/AuthContext'
import type { ChaveTraducao } from '@/i18n/mensagens'
import { usarIdioma } from '@/i18n/usarIdioma'
import type { StatusViagem } from '@/types'
import { cn } from '@/utils/format'
import './BadgeStatus.css'

const TOM: Record<StatusViagem, string> = {
  pending_payment: 'badge-status--aviso',
  paid: 'badge-status--ok',
  solicitada: 'badge-status--info',
  aguardando_empresa: 'badge-status--aviso',
  oferta_enviada: 'badge-status--info',
  empresa_confirmada: 'badge-status--ok',
  parceiro_externo: 'badge-status--ok',
  motorista_atribuido: 'badge-status--ok',
  motorista_a_caminho: 'badge-status--info',
  motorista_chegou: 'badge-status--info',
  passageiro_embarcou: 'badge-status--ok',
  viagem_em_andamento: 'badge-status--neutro',
  viagem_finalizada: 'badge-status--ok',
  cancelada: 'badge-status--erro',
  expired: 'badge-status--erro',
}

type Props = {
  status: StatusViagem
  /** Força o rótulo da empresa (Disponível na Fila). Sem isso, usa o papel logado. */
  papel?: 'admin' | 'empresa' | 'cliente' | 'motorista'
}

export function BadgeStatus({ status, papel }: Props) {
  const { t } = usarIdioma()
  const { usuario } = useAuth()
  const papelEfetivo = papel ?? usuario?.tipo

  // Na visão da empresa, "oferta_enviada" é rótulo de admin (e-mail). Na Fila = Disponível.
  if (papelEfetivo === 'empresa' && (status === 'oferta_enviada' || status === 'paid')) {
    return (
      <span className={cn('badge-status', TOM[status])}>{t('comum.disponivel')}</span>
    )
  }

  const chave = `status.${status}` as ChaveTraducao
  return <span className={cn('badge-status', TOM[status])}>{t(chave)}</span>
}
