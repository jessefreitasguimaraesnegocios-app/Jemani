import { usarIdioma } from '@/i18n/usarIdioma'

export function CampoRaioAtendimento({
  id,
  valor,
  onChange,
}: {
  id: string
  valor: string
  onChange: (valor: string) => void
}) {
  const { t } = usarIdioma()
  return (
    <div>
      <label className="rotulo" htmlFor={id}>
        {t('raio.rotulo')}
      </label>
      <input
        id={id}
        className="campo"
        type="number"
        min={1}
        max={500}
        step={1}
        required
        value={valor}
        onChange={(evento) => onChange(evento.target.value)}
      />
      <p className="mt-1 text-sm text-[var(--color-slate)]">{t('raio.dica')}</p>
    </div>
  )
}
