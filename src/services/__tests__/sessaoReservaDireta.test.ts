import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { plataformaNativa } = vi.hoisted(() => ({ plataformaNativa: vi.fn() }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: plataformaNativa } }))

const valores = new Map<string, string>()

beforeEach(() => {
  vi.resetModules()
  valores.clear()
  plataformaNativa.mockReturnValue(false)
  vi.stubGlobal('sessionStorage', {
    getItem: (chave: string) => valores.get(chave) ?? null,
    setItem: (chave: string, valor: string) => valores.set(chave, valor),
  })
})

afterEach(() => vi.unstubAllGlobals())

describe('empresa da sessão de reserva', () => {
  it('mantém a empresa ao recarregar a mesma aba', async () => {
    const sessao = await import('@/lib/sessaoReservaDireta')
    sessao.guardarEmpresaDaReserva('la-premier')
    vi.resetModules()
    expect((await import('@/lib/sessaoReservaDireta')).empresaDaReservaAtual()).toBe('la-premier')
    valores.clear()
    vi.resetModules()
    expect((await import('@/lib/sessaoReservaDireta')).empresaDaReservaAtual()).toBeUndefined()
  })

  it('mantém a empresa somente em memória no app nativo', async () => {
    plataformaNativa.mockReturnValue(true)
    const sessao = await import('@/lib/sessaoReservaDireta')
    sessao.guardarEmpresaDaReserva('la-premier')
    expect(sessao.empresaDaReservaAtual()).toBe('la-premier')
    expect(valores.size).toBe(0)
    vi.resetModules()
    expect((await import('@/lib/sessaoReservaDireta')).empresaDaReservaAtual()).toBeUndefined()
  })

  it('preserva a empresa ao receber uma identificação malformada', async () => {
    const sessao = await import('@/lib/sessaoReservaDireta')
    sessao.guardarEmpresaDaReserva('la-premier')
    sessao.guardarEmpresaDaReserva('../outra-empresa')
    expect(sessao.empresaDaReservaAtual()).toBe('la-premier')
  })
})
