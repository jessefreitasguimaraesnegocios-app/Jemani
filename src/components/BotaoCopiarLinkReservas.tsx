import { useState } from 'react'
import { usarIdioma } from '@/i18n/usarIdioma'
import { origemReservas, slugReservaValido } from '@/lib/linksReserva'
import type { Empresa } from '@/types'

export function BotaoCopiarLinkReservas({
  empresa,
}: {
  empresa: Pick<Empresa, 'slug_reservas' | 'status' | 'habilitada_receber'>
}) {
  const { t } = usarIdioma()
  const [resultado, setResultado] = useState<{ link: string; copiado: boolean }>()
  const slug = empresa.slug_reservas
  if (!slug || !slugReservaValido(slug) || empresa.status !== 'ativa' || !empresa.habilitada_receber) {
    return null
  }

  const link = `${origemReservas}/reservar/${slug}`
  const atual = resultado?.link === link ? resultado : undefined

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link)
      setResultado({ link, copiado: true })
    } catch {
      setResultado({ link, copiado: false })
    }
  }

  return (
    <div className="min-w-0 max-w-sm">
      <button type="button" className="btn-secundario" onClick={() => void copiar()}>
        {t('direta.copiar')}
      </button>
      <div role="status">
        {atual?.copiado && (
          <p className="mt-2 text-sm text-[var(--color-success)]">{t('direta.copiado')}</p>
        )}
        {atual && !atual.copiado && (
          <input
            aria-label={t('direta.link')}
            className="mt-2 w-full rounded-md border border-current bg-transparent px-2 py-1 text-sm"
            readOnly
            value={link}
            onFocus={(event) => event.currentTarget.select()}
          />
        )}
      </div>
    </div>
  )
}
