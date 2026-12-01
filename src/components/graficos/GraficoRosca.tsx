type Fatia = {
  rotulo: string
  valor: number
  cor: string
}

type Props = {
  fatias: Fatia[]
  tamanho?: number
  espessura?: number
  className?: string
  centroTitulo?: string
  centroValor?: string
}

export function GraficoRosca({
  fatias,
  tamanho = 180,
  espessura = 28,
  className,
  centroTitulo,
  centroValor,
}: Props) {
  const total = fatias.reduce((a, f) => a + f.valor, 0)
  const raio = (tamanho - espessura) / 2
  const circunferencia = 2 * Math.PI * raio
  let acumulado = 0

  return (
    <div className={className} style={{ position: 'relative', width: tamanho, height: tamanho }}>
      <svg width={tamanho} height={tamanho} viewBox={`0 0 ${tamanho} ${tamanho}`} aria-hidden="true">
        <circle
          cx={tamanho / 2}
          cy={tamanho / 2}
          r={raio}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={espessura}
        />
        {total > 0 &&
          fatias.map((fatia) => {
            const comprimento = (fatia.valor / total) * circunferencia
            const offset = circunferencia - acumulado
            acumulado += comprimento
            return (
              <circle
                key={fatia.rotulo}
                cx={tamanho / 2}
                cy={tamanho / 2}
                r={raio}
                fill="none"
                stroke={fatia.cor}
                strokeWidth={espessura}
                strokeDasharray={`${comprimento} ${circunferencia - comprimento}`}
                strokeDashoffset={offset}
                strokeLinecap="butt"
                transform={`rotate(-90 ${tamanho / 2} ${tamanho / 2})`}
              />
            )
          })}
      </svg>
      {(centroTitulo || centroValor) && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            pointerEvents: 'none',
            padding: '0 1rem',
          }}
        >
          {centroTitulo && (
            <span style={{ fontSize: '0.7rem', letterSpacing: '0.08em', textTransform: 'uppercase', opacity: 0.55 }}>
              {centroTitulo}
            </span>
          )}
          {centroValor && (
            <strong className="fonte-display" style={{ fontSize: '1.05rem', fontWeight: 500 }}>
              {centroValor}
            </strong>
          )}
        </div>
      )}
    </div>
  )
}
