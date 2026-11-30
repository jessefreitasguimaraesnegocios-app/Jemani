import { createPortal } from 'react-dom'
import './DialogoConfirmacao.css'

type Props = {
  titulo: string
  mensagem: string
  rotuloConfirmar?: string
  rotuloCancelar?: string
  perigo?: boolean
  aoConfirmar: () => void
  aoCancelar: () => void
}

export function DialogoConfirmacao({
  titulo,
  mensagem,
  rotuloConfirmar = 'Confirmar',
  rotuloCancelar = 'Voltar',
  perigo = false,
  aoConfirmar,
  aoCancelar,
}: Props) {
  return createPortal(
    <div className="dialogo-confirmacao" role="presentation" onClick={aoCancelar}>
      <div
        className="dialogo-confirmacao-painel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialogo-confirmacao-titulo"
        onClick={(evento) => evento.stopPropagation()}
      >
        <h2 id="dialogo-confirmacao-titulo" className="fonte-display dialogo-confirmacao-titulo">
          {titulo}
        </h2>
        <p className="dialogo-confirmacao-texto">{mensagem}</p>
        <div className="dialogo-confirmacao-acoes">
          <button type="button" className="btn-secundario" onClick={aoCancelar}>
            {rotuloCancelar}
          </button>
          <button
            type="button"
            className={perigo ? 'btn-perigo' : 'btn-ouro'}
            onClick={aoConfirmar}
          >
            {rotuloConfirmar}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
