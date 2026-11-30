import { useEffect, useMemo, useRef, useState } from 'react'
import { usarIdioma } from '@/i18n/usarIdioma'
import { listarHorariosDisponiveis } from '@/services/reservaValidacao'
import './SeletorDataHorario.css'

type Props = {
  data: string
  horario: string
  dataMinima: string
  agora: Date
  antecedenciaHoras: number
  aoMudarData: (data: string) => void
  aoMudarHorario: (horario: string) => void
  dicaHorario?: string
}

type Periodo = 'manha' | 'tarde' | 'noite'

const DIAS_JANELA = 21

function somarDiasIso(iso: string, dias: number): string {
  const [ano, mes, dia] = iso.split('-').map(Number)
  const base = Date.UTC(ano, mes - 1, dia)
  const proximo = new Date(base + dias * 24 * 60 * 60 * 1000)
  const y = proximo.getUTCFullYear()
  const m = String(proximo.getUTCMonth() + 1).padStart(2, '0')
  const d = String(proximo.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function periodoDoHorario(horario: string): Periodo {
  const hora = Number(horario.slice(0, 2))
  if (hora < 12) return 'manha'
  if (hora < 18) return 'tarde'
  return 'noite'
}

function horaDoSlot(horario: string): string {
  return horario.slice(0, 2)
}

function minutoDoSlot(horario: string): string {
  return horario.slice(3, 5)
}

export function SeletorDataHorario({
  data,
  horario,
  dataMinima,
  agora,
  antecedenciaHoras,
  aoMudarData,
  aoMudarHorario,
  dicaHorario,
}: Props) {
  const { t, locale } = usarIdioma()
  const faixaRef = useRef<HTMLDivElement>(null)
  const [periodo, setPeriodo] = useState<Periodo>(() =>
    horario ? periodoDoHorario(horario) : 'tarde',
  )
  const [horaEscolhida, setHoraEscolhida] = useState(() =>
    horario ? horaDoSlot(horario) : '',
  )

  const datas = useMemo(() => {
    const lista: string[] = []
    for (let i = 0; i < DIAS_JANELA; i++) {
      const iso = somarDiasIso(dataMinima, i)
      if (
        listarHorariosDisponiveis(iso, agora, undefined, 15, antecedenciaHoras).length > 0
      ) {
        lista.push(iso)
      }
    }
    return lista
  }, [dataMinima, agora, antecedenciaHoras])

  const horarios = useMemo(
    () => listarHorariosDisponiveis(data, agora, undefined, 15, antecedenciaHoras),
    [data, agora, antecedenciaHoras],
  )

  const periodos = useMemo(() => {
    const manha = horarios.filter((h) => periodoDoHorario(h) === 'manha')
    const tarde = horarios.filter((h) => periodoDoHorario(h) === 'tarde')
    const noite = horarios.filter((h) => periodoDoHorario(h) === 'noite')
    return [
      { id: 'manha' as const, rotulo: t('reserva.periodoManha'), itens: manha },
      { id: 'tarde' as const, rotulo: t('reserva.periodoTarde'), itens: tarde },
      { id: 'noite' as const, rotulo: t('reserva.periodoNoite'), itens: noite },
    ].filter((g) => g.itens.length > 0)
  }, [horarios, t])

  const slotsDoPeriodo = useMemo(
    () => periodos.find((item) => item.id === periodo)?.itens ?? periodos[0]?.itens ?? [],
    [periodos, periodo],
  )

  const horasDoPeriodo = useMemo(() => {
    const vistas = new Set<string>()
    const lista: string[] = []
    for (const slot of slotsDoPeriodo) {
      const hora = horaDoSlot(slot)
      if (vistas.has(hora)) continue
      vistas.add(hora)
      lista.push(hora)
    }
    return lista
  }, [slotsDoPeriodo])

  const minutosDaHora = useMemo(() => {
    if (!horaEscolhida) return []
    return slotsDoPeriodo
      .filter((slot) => horaDoSlot(slot) === horaEscolhida)
      .map(minutoDoSlot)
  }, [slotsDoPeriodo, horaEscolhida])

  useEffect(() => {
    if (periodos.length === 0) {
      setHoraEscolhida('')
      return
    }

    const periodoPreferido =
      (horario && periodos.find((item) => item.id === periodoDoHorario(horario))?.id) ||
      (periodos.some((item) => item.id === periodo) ? periodo : periodos[0].id)

    if (periodoPreferido !== periodo) setPeriodo(periodoPreferido)

    const slots = periodos.find((item) => item.id === periodoPreferido)?.itens ?? []
    if (slots.length === 0) return

    if (horario && slots.includes(horario)) {
      setHoraEscolhida(horaDoSlot(horario))
      return
    }

    const primeiro = slots[0]
    setHoraEscolhida(horaDoSlot(primeiro))
    if (primeiro !== horario) aoMudarHorario(primeiro)
  }, [data, horarios])

  useEffect(() => {
    const faixa = faixaRef.current
    if (!faixa) return
    const ativo = faixa.querySelector<HTMLElement>('[data-ativo="true"]')
    if (!ativo) return
    ativo.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [data, datas])

  function escolherPeriodo(proximo: Periodo) {
    setPeriodo(proximo)
    const slots = periodos.find((item) => item.id === proximo)?.itens ?? []
    if (slots.length === 0) return
    const hora = horaDoSlot(slots[0])
    setHoraEscolhida(hora)
    aoMudarHorario(slots[0])
  }

  function escolherHora(hora: string) {
    setHoraEscolhida(hora)
    const slots = slotsDoPeriodo.filter((slot) => horaDoSlot(slot) === hora)
    if (slots.length === 0) return
    const mesmoMinuto = slots.find((slot) => minutoDoSlot(slot) === minutoDoSlot(horario))
    aoMudarHorario(mesmoMinuto ?? slots[0])
  }

  function escolherMinuto(minuto: string) {
    if (!horaEscolhida) return
    aoMudarHorario(`${horaEscolhida}:${minuto}`)
  }

  function rotuloDia(iso: string) {
    const [ano, mes, dia] = iso.split('-').map(Number)
    const dataLocal = new Date(ano, mes - 1, dia)
    return {
      semana: dataLocal.toLocaleDateString(locale, { weekday: 'short' }).replace('.', ''),
      numero: String(dia).padStart(2, '0'),
      mes: dataLocal.toLocaleDateString(locale, { month: 'short' }).replace('.', ''),
    }
  }

  const minutoAtivo = horario ? minutoDoSlot(horario) : ''

  return (
    <div className="seletor-agenda">
      <div className="seletor-agenda-bloco">
        <div className="seletor-agenda-cabeca">
          <p className="seletor-agenda-rotulo">{t('reserva.data')}</p>
          <p className="seletor-agenda-resumo">
            {new Date(`${data}T12:00:00`).toLocaleDateString(locale, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </p>
        </div>
        <div
          ref={faixaRef}
          className="seletor-agenda-dias"
          role="listbox"
          aria-label={t('reserva.data')}
        >
          {datas.map((iso) => {
            const { semana, numero, mes } = rotuloDia(iso)
            const ativo = iso === data
            return (
              <button
                key={iso}
                type="button"
                role="option"
                aria-selected={ativo}
                data-ativo={ativo ? 'true' : undefined}
                className={`seletor-agenda-dia ${ativo ? 'seletor-agenda-dia--ativo' : ''}`}
                onClick={() => aoMudarData(iso)}
              >
                <span className="seletor-agenda-dia-semana">{semana}</span>
                <span className="seletor-agenda-dia-numero">{numero}</span>
                <span className="seletor-agenda-dia-mes">{mes}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="seletor-agenda-bloco">
        <div className="seletor-agenda-cabeca">
          <p className="seletor-agenda-rotulo">{t('reserva.horario')}</p>
          <p className="seletor-agenda-resumo">
            {horario || '—'}
            <span>
              · {t('reserva.antecedenciaCurta', { n: antecedenciaHoras })}
            </span>
          </p>
        </div>

        {horarios.length === 0 ? (
          <p className="seletor-agenda-vazio">{t('reserva.semHorarios')}</p>
        ) : (
          <div className="seletor-agenda-escolha">
            <div
              className="seletor-agenda-periodos-tabs"
              role="tablist"
              aria-label={t('reserva.horario')}
              style={{ gridTemplateColumns: `repeat(${periodos.length}, minmax(0, 1fr))` }}
            >
              {periodos.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={item.id === periodo}
                  className={`seletor-agenda-periodo-tab ${
                    item.id === periodo ? 'seletor-agenda-periodo-tab--ativa' : ''
                  }`}
                  onClick={() => escolherPeriodo(item.id)}
                >
                  {item.rotulo}
                </button>
              ))}
            </div>

            <div className="seletor-agenda-passo">
              <p className="seletor-agenda-passo-rotulo">{t('reserva.escolherHora')}</p>
              <div className="seletor-agenda-horas-faixa" role="listbox" aria-label={t('reserva.escolherHora')}>
                {horasDoPeriodo.map((hora) => {
                  const ativa = hora === horaEscolhida
                  return (
                    <button
                      key={hora}
                      type="button"
                      role="option"
                      aria-selected={ativa}
                      className={`seletor-agenda-hora-chip ${
                        ativa ? 'seletor-agenda-hora-chip--ativo' : ''
                      }`}
                      onClick={() => escolherHora(hora)}
                    >
                      {hora}h
                    </button>
                  )
                })}
              </div>
            </div>

            {horaEscolhida && minutosDaHora.length > 0 && (
              <div className="seletor-agenda-passo">
                <p className="seletor-agenda-passo-rotulo">{t('reserva.escolherMinuto')}</p>
                <div className="seletor-agenda-minutos" role="listbox" aria-label={t('reserva.escolherMinuto')}>
                  {minutosDaHora.map((minuto) => {
                    const ativo = minuto === minutoAtivo && horaDoSlot(horario) === horaEscolhida
                    return (
                      <button
                        key={minuto}
                        type="button"
                        role="option"
                        aria-selected={ativo}
                        className={`seletor-agenda-minuto ${
                          ativo ? 'seletor-agenda-minuto--ativo' : ''
                        }`}
                        onClick={() => escolherMinuto(minuto)}
                      >
                        :{minuto}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {dicaHorario && <p className="seletor-agenda-dica">{dicaHorario}</p>}
      </div>
    </div>
  )
}
