/** Liga a simulação de pagamento no servidor (mesmo critério do app). */
export function simulacaoPagamentoPermitida(): boolean {
  const bruto = Deno.env.get('ALLOW_DEV_PAYMENT')
  if (bruto == null) return true
  const flag = String(bruto).trim().toLowerCase()
  return flag !== 'false' && flag !== '0' && flag !== 'off' && flag !== 'no'
}
