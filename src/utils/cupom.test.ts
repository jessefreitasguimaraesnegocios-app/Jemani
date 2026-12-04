import { describe, expect, it } from 'vitest'
import { formatarCodigoCupom } from './cupom'

describe('formatação do código de desconto', () => {
  it.each([
    ['jmh4t5f10', 'JM-H4T5F-10'],
    ['jmh4t5f5', 'JM-H4T5F-5'],
    ['jm-h4t5f-10', 'JM-H4T5F-10'],
    ['JM-1KNLD8-6CTGBV6', 'JM-1KNLD8-6CTGBV6'],
    ['JM-0H-AAM-7KE80E8', 'JM-0H-AAM-7KE80E8'],
  ])('converte a digitação de %s em %s', (entrada, esperado) => {
    const digitado = Array.from(entrada).reduce((parcial, caractere) => formatarCodigoCupom(parcial + caractere), '')
    expect(digitado).toBe(esperado)
  })

  it('aceita códigos novos e antigos colados no campo', () => {
    expect(formatarCodigoCupom('  jm-h4t5f-10\n')).toBe('JM-H4T5F-10')
    expect(formatarCodigoCupom('  jm-0h-aam-7ke80e8\n')).toBe('JM-0H-AAM-7KE80E8')
  })
})
