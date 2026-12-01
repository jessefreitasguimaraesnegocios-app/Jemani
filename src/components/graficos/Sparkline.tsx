type Props = {
  valores: number[]
  cor?: string
  largura?: number
  altura?: number
  className?: string
}

export function Sparkline({
  valores,
  cor = 'var(--ouro, #c9a46c)',
  largura = 120,
  altura = 36,
  className,
}: Props) {
  if (!valores.length) {
    return (
      <svg
        className={className}
        width={largura}
        height={altura}
        viewBox={`0 0 ${largura} ${altura}`}
        aria-hidden="true"
      >
        <line
          x1={0}
          y1={altura / 2}
          x2={largura}
          y2={altura / 2}
          stroke={cor}
          strokeOpacity={0.35}
          strokeWidth={1.5}
        />
      </svg>
    )
  }

  const min = Math.min(...valores, 0)
  const max = Math.max(...valores, 0)
  const amplitude = max - min || 1
  const passo = valores.length > 1 ? largura / (valores.length - 1) : largura
  const pontos = valores
    .map((valor, i) => {
      const x = i * passo
      const y = altura - ((valor - min) / amplitude) * (altura - 4) - 2
      return `${x},${y}`
    })
    .join(' ')

  const area = `0,${altura} ${pontos} ${largura},${altura}`

  return (
    <svg
      className={className}
      width={largura}
      height={altura}
      viewBox={`0 0 ${largura} ${altura}`}
      aria-hidden="true"
    >
      <polyline fill={`color-mix(in srgb, ${cor} 18%, transparent)`} stroke="none" points={area} />
      <polyline
        fill="none"
        stroke={cor}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        points={pontos}
      />
    </svg>
  )
}
