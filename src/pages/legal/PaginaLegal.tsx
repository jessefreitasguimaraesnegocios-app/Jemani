import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import './PaginaLegal.css'

type Props = {
  titulo: string
  filhos: ReactNode
}

export function PaginaLegal({ titulo, filhos }: Props) {
  return (
    <div className="pagina-legal">
      <Link to="/entrar" className="pagina-legal-marca fonte-display">
        Jemani
      </Link>
      <article className="pagina-legal-cartao animar-entrada">
        <h1 className="fonte-display pagina-legal-titulo">{titulo}</h1>
        <div className="pagina-legal-corpo">{filhos}</div>
        <Link to="/entrar" className="pagina-legal-voltar">
          ← Voltar ao login
        </Link>
      </article>
    </div>
  )
}

export function PoliticaPrivacidadePage() {
  return (
    <PaginaLegal
      titulo="Política de privacidade"
      filhos={
        <>
          <p>
            A Jemani trata dados pessoais para operar reservas de transporte executivo: conta,
            endereços de embarque e destino, pagamentos e comunicação da viagem.
          </p>
          <p>
            Usamos esses dados para autenticar você, atribuir empresa e motorista, processar
            pagamentos e enviar atualizações da reserva. Não vendemos seus dados.
          </p>
          <p>
            Você pode solicitar acesso, correção ou exclusão da conta pelo suporte. Esta página
            será atualizada quando a política formal estiver publicada.
          </p>
        </>
      }
    />
  )
}

export function TermosUsoPage() {
  return (
    <PaginaLegal
      titulo="Termos de uso"
      filhos={
        <>
          <p>
            Ao usar a Jemani, você concorda em informar dados corretos na reserva, respeitar
            horários de embarque e as regras de cancelamento informadas no app.
          </p>
          <p>
            O serviço conecta clientes a empresas de transporte parceiras. Valores, categorias de
            veículo e disponibilidade podem variar conforme a região e a demanda.
          </p>
          <p>
            Estes termos são um resumo inicial e serão substituídos pela versão jurídica completa
            quando publicada.
          </p>
        </>
      }
    />
  )
}
