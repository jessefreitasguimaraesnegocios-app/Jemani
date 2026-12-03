import { describe, expect, it } from 'vitest'
import { caminhoDoLinkNativo, origemReservas, retornoReserva } from '@/lib/linksReserva'

describe('destino da reserva durante a autenticação', () => {
  it('aceita a empresa do link oficial e restaura o detalhe após checkout', () => {
    expect(caminhoDoLinkNativo(origemReservas + '/reservar/la-premier')).toBe('/reservar/la-premier')
    expect(retornoReserva('/app/viagens/abc?pagamento=ok&session_id=cs_test_1')).toBe('/app/viagens/abc?pagamento=ok&session_id=cs_test_1')
  })

  it('rejeita origens e caminhos externos', () => {
    expect(caminhoDoLinkNativo('https://example.org/reservar/la-premier')).toBeUndefined()
    expect(retornoReserva('//example.org')).toBeUndefined()
    expect(retornoReserva('/reservar/a%2Fb')).toBeUndefined()
  })
})
