import { usarIdioma } from '@/i18n/usarIdioma'
import type { CategoriaVeiculo, Veiculo, Viagem } from '@/types'
import { formatarData } from '@/utils/format'
import './MotoristaAgenda.css'

const EM_ROTA = new Set([
  'motorista_a_caminho',
  'motorista_chegou',
  'passageiro_embarcou',
  'viagem_em_andamento',
])

export function MotoristaAgenda({
  viagens,
  veiculos,
  categorias,
  aoAbrir,
}: {
  viagens: Viagem[]
  veiculos: Veiculo[]
  categorias: CategoriaVeiculo[]
  aoAbrir: (viagemId: string) => void
}) {
  const { t, locale } = usarIdioma()
  const lista = [...viagens].sort((a, b) =>
    `${a.data_viagem}T${a.horario}`.localeCompare(`${b.data_viagem}T${b.horario}`),
  )

  return (
    <section className="agenda-motorista">
      <h1 className="fonte-display agenda-motorista-titulo">{t('motorista.agenda.titulo')}</h1>
      <p className="agenda-motorista-sub">{t('motorista.agenda.sub')}</p>
      {lista.length === 0 ? (
        <p className="agenda-motorista-vazio">{t('motorista.agenda.vazio')}</p>
      ) : (
        <ol className="agenda-motorista-lista">
          {lista.map((viagem) => {
            const carro = veiculos.find((item) => item.id === viagem.veiculo_id)
            const categoria = categorias.find((item) => item.id === viagem.categoria_id)
            const agora = EM_ROTA.has(viagem.status)
            return (
              <li key={viagem.id}>
                <button type="button" className="agenda-motorista-item" onClick={() => aoAbrir(viagem.id)}>
                  <span className="agenda-motorista-quando">
                    {formatarData(viagem.data_viagem, locale)} · {viagem.horario.slice(0, 5)}
                    {agora && <i>{t('motorista.agenda.atual')}</i>}
                  </span>
                  <strong>{viagem.codigo}</strong>
                  <span>
                    {viagem.origem} → {viagem.destino}
                  </span>
                  <span className="agenda-motorista-carro">
                    {categoria?.nome ?? ''}
                    {carro ? ` · ${carro.marca} ${carro.modelo}` : ''}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
