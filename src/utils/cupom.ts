const FORMATO_ANTIGO = /^JM-[A-Z0-9_-]{6}-[A-Z0-9_-]{6}[0-9]$/
const FORMATO_CURTO = /^JM-?([A-Z0-9]{5})-?([0-9]{1,2})$/

export function formatarCodigoCupom(valor: string) {
  const codigo = valor.toUpperCase().replace(/[^A-Z0-9_-]/g, '').replace(/^JM(?=[A-Z0-9])/, 'JM-')
  if (FORMATO_ANTIGO.test(codigo)) return codigo

  const curto = FORMATO_CURTO.exec(codigo)
  if (curto) return `JM-${curto[1]}-${curto[2]}`

  // Ao digitar um código antigo, o sexto caractere pode ter recebido o hífen do formato curto.
  const semHifenExtra = codigo.replace(/^(JM-[A-Z0-9]{5})-/, '$1')
  return FORMATO_ANTIGO.test(semHifenExtra) ? semHifenExtra : codigo
}
