import { describe, expect, it, vi } from 'vitest'
import { confirmarSessao } from '../../../supabase/functions/_shared/checkoutReserva.js'

const viagem = { id: 'corrida', cliente_id: 'cliente', preco_total: 80 }
const sessao = {
  id: 'cs_teste', metadata: { viagem_id: viagem.id, cliente_id: viagem.cliente_id },
  mode: 'payment', currency: 'usd', amount_total: 8000, payment_intent: 'pi_teste', payment_status: 'paid',
}

describe('confirmação de checkout', () => {
  it.each([
    { currency: 'eur' }, { amount_total: 7999 }, { metadata: { viagem_id: 'outra' } },
    { metadata: { viagem_id: viagem.id, cliente_id: 'outro' } },
  ])('recusa sessão incompatível antes de distribuir', async (alteracao) => {
    const db = { rpc: vi.fn() }
    await expect(confirmarSessao(db, { ...sessao, ...alteracao }, viagem)).rejects.toThrow()
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it('aguarda pagamento efetivo mesmo quando a sessão foi concluída', async () => {
    const db = { rpc: vi.fn() }
    const result = await confirmarSessao(db, { ...sessao, status: 'complete', payment_status: 'unpaid' }, viagem)
    expect(result.pago).toBe(false)
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it('confirma a reserva com a operação transacional do servidor', async () => {
    const db = { rpc: vi.fn().mockResolvedValue({ data: { ofertas: 1 } }) }
    expect((await confirmarSessao(db, sessao, viagem)).ofertas).toBe(1)
    expect(db.rpc).toHaveBeenCalledWith('confirmar_pagamento_reserva', expect.objectContaining({
      p_viagem_id: viagem.id, p_session_id: sessao.id, p_centavos: 8000,
    }))
  })
})
