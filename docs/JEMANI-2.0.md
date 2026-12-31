# Plano da Jemani 2.0

## Objetivo e escopo

A Jemani 2.0 será um marketplace de transporte executivo com uma experiência de reserva rápida e uma operação capaz de acompanhar cada corrida, do orçamento ao repasse. O primeiro lançamento proposto atende **traslados de aeroporto e viagens corporativas em Los Angeles**, em USD. A arquitetura também comporta reservas por hora e novos mercados.

- **Cliente** consulta preço e disponibilidade, reserva, paga e acompanha o embarque pelo navegador.
- **Empresa parceira** recebe ofertas, aceita ou recusa, aloca motorista e veículo, acompanha a agenda e consulta os repasses.
- **Motorista** usa um app para consultar corridas, navegar até o embarque, registrar o andamento e trabalhar com conexão intermitente.
- **Admin e operação** gerenciam cobertura, preços, parceiros, distribuição, atendimento e financeiro. Cada corrida tem responsáveis, prazos e histórico.
- **Parceiro externo** revisa e aceita uma proposta por convite com prazo. A operação acompanha essa corrida pelo painel.

O piloto concentra-se no transporte de ponto a ponto. A expansão inclui reservas por hora, mais aeroportos, contas corporativas com múltiplos viajantes e um app nativo de cliente conforme a demanda. Inglês é o idioma inicial do piloto. Português e espanhol usam o mesmo sistema de traduções.

A migração precisa contemplar dois fluxos que já existem na Jemani atual. O **link de reserva direta** vincula a corrida à empresa do link, com oferta exclusiva e cota do marketplace preservada. Os **cupons de uso único** funcionam em reservas comuns e diretas, com desconto calculado pelo servidor. A 2.0 mantém esses comportamentos para os parceiros que entrarem no piloto. [Reservas diretas e cupons no sistema atual](../README.md)

## Arquitetura proposta

| Camada | Escolha | Responsabilidade |
| --- | --- | --- |
| Site e painéis web | Next.js, React e TypeScript | Páginas públicas de serviços e cidades, cotação, reserva e áreas autenticadas |
| App do motorista | React Native e Expo, com builds próprios para Android e iOS | Corrida atual, agenda, navegação, push, GPS e sincronização offline |
| API | Node.js, Fastify e TypeScript | Comandos de reserva, pagamento, distribuição, alocação, operação da viagem e finanças |
| Banco e identidade | PostgreSQL e Supabase Auth | Sessões, perfis, organizações, permissões, estados e dados transacionais |
| Arquivos e atualizações | Supabase Storage e Realtime | Arquivos com acesso controlado e atualização de telas após mudanças no banco |
| Processamento assíncrono | Outbox no PostgreSQL, Supabase Queues e worker em TypeScript | Agendamento, retentativas, expiração de ofertas, notificações e conciliação |
| Integrações | Mapbox, Stripe Connect, Resend e push nativo | Endereços e rotas, cobrança e repasse, e-mail e alertas |
| Infraestrutura | GitHub, Vercel para a web e runtime Node para API e worker | CI, publicação e ambientes separados por finalidade |

A API começa como um serviço modular. Os módulos de identidade, reservas, distribuição, operação e financeiro têm interfaces explícitas e usam o mesmo banco. Web e mobile compartilham contratos de API, vocabulário de status, traduções e tokens visuais. Cada plataforma tem componentes de interface próprios.

```mermaid
flowchart LR
    Web["Web e painéis"] --> API["API de negócio"]
    Mobile["App do motorista"] --> API
    Web --> Auth["Supabase Auth"]
    Mobile --> Auth
    API --> DB["PostgreSQL"]
    API --> Maps["Mapbox"]
    API --> Stripe["Stripe Connect"]
    Stripe --> API
    DB --> Queue["Outbox e fila"]
    Queue --> Worker["Worker"]
    Worker --> DB
    Worker --> Email["Resend"]
    Worker --> Push["Push nativo"]
    Email --> API
    DB --> Updates["Realtime"]
    Updates --> Web
    Updates --> Mobile
```

### Dados e regras de escrita

- **Identidade e empresas** guardam usuários, papéis, membros da empresa, áreas de atendimento, motoristas, veículos e vínculos entre eles. Um usuário com acesso a mais de uma empresa escolhe a organização em que está operando.
- **Cotação e reserva** guardam itinerário, horário local e fuso do embarque, instantes em UTC, passageiros, bagagens, categoria, preço, moeda e versão da regra usada. O servidor calcula os valores em unidades mínimas da moeda e informa a validade da cotação. A confirmação salva a composição do preço aceita pelo cliente, incluindo o desconto. Reservas diretas guardam também a empresa de origem.
- **Distribuição** guarda candidatos avaliados, motivo de elegibilidade ou exclusão, ofertas, prazos, recusas, aceite e alocação. A alocação registra o intervalo em que motorista e veículo ficam reservados.
- **Operação** guarda eventos da corrida, paradas, localização recente, alertas, avaliações e ocorrências. Cada evento registra horário, autor e origem, como ação do motorista, ajuste do admin ou integração.
- **Financeiro** guarda pagamentos, ajustes, reembolsos, comissões, repasses e referências do Stripe. A mensalidade da empresa tem registro separado da receita de corridas.

Os comandos de negócio passam pela API. O backend valida sessão, empresa e papel. Políticas de segurança por linha (RLS) limitam leituras e canais Realtime ao escopo autorizado. Transições críticas e reservas de recursos usam transações no PostgreSQL. O cliente recebe estados calculados pelo servidor e reconcilia sua visão após reconexão.

### Reserva, pagamento e distribuição

1. **Cotação.** O cliente informa itinerário, data e hora no fuso do embarque, passageiros e bagagem. O servidor calcula o total, lista categorias disponíveis e devolve a validade da cotação. O cliente pode consultar antes de se identificar e confirma pelo próprio fluxo web.
2. **Pagamento.** A API cria o Checkout com os valores da reserva. Quando houver cupom, o servidor valida o código e o vincula à reserva na mesma transação, garantindo uso único. O webhook verificado do Stripe confirma a cobrança. O retorno do checkout consulta o estado no servidor para mostrar pagamento pendente ou confirmado. “Pagamento confirmado” e “motorista confirmado” são marcos separados.
3. **Elegibilidade.** A distribuição avalia cidade, raio de atendimento, categoria, capacidade, frota ativa, disponibilidade, intervalo de operação e regras comerciais. O admin vê os motivos por empresa, como “fora do raio” ou “sem veículo livre”.
4. **Oferta.** No marketplace, o motor de distribuição aplica a prioridade, o rodízio e as cotas configuradas. Na reserva direta, destina a oferta exclusivamente à parceira do link e encaminha uma recusa ou expiração para a operação. Cada oferta tem canal, destinatário, prazo e motivo da escolha. A política do mercado define quando disparar a próxima oferta do marketplace, convidar parceiros externos ou encaminhar a corrida para a operação.
5. **Aceite e alocação.** Aceites simultâneos disputam a mesma reserva. A primeira transação válida assume a corrida, fecha as ofertas concorrentes e bloqueia a janela do veículo e do motorista quando alocados. Um aceite com motorista ainda indefinido cria uma pendência visível para a empresa. O aceite automático usa a mesma validação.
6. **Embarque e finalização.** O motorista acompanha as instruções, informa chegada, embarque e conclusão. A operação vê o último sinal do GPS e pode intervir quando houver atraso, perda de contato ou necessidade de troca de veículo.
7. **Conciliação.** O financeiro registra comissão, valor devido ao parceiro e repasse. A proposta para o piloto é liberar o repasse após conclusão e validação das condições comerciais. Corridas pagas sem parceiro, cancelamentos e reembolsos têm fluxos próprios, com responsável e prazo visíveis para a operação.

Os estados principais da reserva são **aguardando pagamento → buscando parceiro → aceita → atribuída → a caminho → chegou → em viagem → concluída**, com estados de cancelamento, expiração e revisão operacional. Pagamento, oferta e repasse mantêm seus próprios estados. Ajustes manuais pedem um motivo e entram na linha do tempo.

### Eventos, retentativas e alertas

- A transação que muda a corrida também registra o evento no outbox. Um processo publica os eventos na fila e marca o progresso. Duplicatas podem chegar ao consumidor, então cada operação usa um identificador estável e verifica o que já foi aplicado.
- O worker executa ofertas e notificações no prazo gravado, com retentativa para falhas temporárias. Falhas definitivas aparecem na central de operações. Ao reprocessar, o worker verifica o estado atual da corrida, a validade da oferta e o endereço atualizado do parceiro.
- O webhook do Resend atualiza entrega, atraso ou rejeição, correlacionando o evento com a mensagem enviada. A interface mostra separadamente o aceite pelo provedor, a entrega ao servidor do destinatário e o aceite da corrida. Convites têm token opaco, validade, vínculo com a oferta e uso único no aceite.
- Push e notificações internas compartilham o identificador do evento para evitar avisos duplicados. Links abrem a corrida ou a oferta correspondente. O app solicita localização durante os fluxos que precisam dela e mostra quando a última posição ficou desatualizada.
- O app do motorista mantém uma fila local de ações com identificadores próprios. Ao recuperar conexão, envia as ações e mostra qualquer conflito que precise da operação, como uma corrida transferida para outro motorista durante a perda de sinal.

## Visual e experiência

### Identidade

- A **paleta base** combina marfim `#F6F3EC`, grafite `#1B1C1A`, bronze `#775832` e superfície clara `#FFFFFF`. Os estados operacionais usam cor, ícone e texto.
- A **tipografia** usa Cormorant Garamond nos títulos da marca e DM Sans nos formulários, tabelas e apps. Valores e horários usam algarismos tabulares para facilitar comparação.
- A **direção fotográfica** mostra a frota real, cenas de aeroporto e detalhes de embarque. Conteúdo público de parceiros usa marcas e depoimentos cujo uso foi autorizado.
- Os **componentes** incluem botões por prioridade, campos, seletores de data e horário, cartões de veículo, tabelas, filtros, indicadores de situação e linha do tempo. Prever carregamento, listas vazias, erros, operação sem conexão e falta de permissão.
- A **acessibilidade** inclui contraste, navegação por teclado, foco visível, rótulos para leitores de tela, áreas de toque confortáveis e suporte a movimento reduzido. Validar com zoom e telas pequenas.

### Interfaces por perfil

| Área | Estrutura visual | Ação em destaque |
| --- | --- | --- |
| Site público | Foto da frota, formulário de cotação no primeiro bloco, serviços resumidos e conteúdo por mercado | **Ver preço e disponibilidade** |
| Cliente | Itinerário em etapas curtas, total persistente e cartão da próxima viagem com informações de embarque | **Confirmar reserva** |
| Empresa | Lista de ofertas com prazo e valor líquido, visão de agenda e painel de frota | **Aceitar corrida** |
| Motorista | Uma corrida principal por tela, alto contraste, mapa, instruções de embarque e estado offline visível | A ação do momento, como **Cheguei ao embarque** |
| Admin | Fila por urgência, filtros salvos, lista compacta e detalhe com histórico de eventos e financeiro | A ação exigida pela pendência, como **Reatribuir** ou **Reprocessar oferta** |

## Etapas de implementação

| Etapa | Entrega | Critério de aceite |
| --- | --- | --- |
| **0 · Preparação** | Mapear dados e permissões da Jemani atual. Definir cobertura inicial, regras de cotação, política de cancelamento, prazo de oferta, repasse e responsabilidade operacional. Criar ambientes de desenvolvimento, homologação e produção. | Equipe aprova a jornada, o mapa de dados e as regras do piloto. Homologação usa dados de teste e credenciais independentes. |
| **1 · Site e cotação** | Landing, páginas iniciais de LA e aeroporto, sistema visual, autocomplete, hora local, cálculo de preço e categorias elegíveis. | Um visitante consegue obter uma cotação com valor total em celular e desktop. O servidor rejeita cotação vencida, categoria indisponível e itinerário fora da cobertura. |
| **2 · Reserva e pagamento** | Identidade do cliente, reserva comum e direta, cupons, Stripe Checkout, confirmação por webhook, recibo, cancelamento e trilha financeira em modo teste. | Atualizar ou voltar na tela preserva uma única cobrança. O mesmo webhook repetido preserva um único pagamento e uma única transição. Duas reservas concorrentes disputam o mesmo cupom e só uma obtém o desconto. Cancelamento e reembolso aparecem na jornada e no financeiro. |
| **3 · Distribuição e painéis** | Motor de elegibilidade, ofertas no app, aceite manual e automático, convites por e-mail, agenda, alocação e central de operações. | Uma corrida do marketplace percorre oferta expirada e próxima empresa. Apenas uma empresa consegue aceitar. A oferta direta respeita o parceiro do link e preserva sua cota do marketplace. O admin vê motivos, prazos, falhas e a ação de recuperação. |
| **4 · App do motorista** | Login, corrida atual, agenda, navegação, localização, push, eventos da viagem e fila offline. | Android e iOS completam uma corrida de ponta a ponta em aparelhos reais. Testar bloqueio de tela, permissão parcial, perda de sinal e reconexão. A central indica a idade da última localização. |
| **5 · Migração e piloto** | Carga ensaiada, treinamento, operação acompanhada em LA, revisão de segurança e financeiro, ativação controlada do Stripe em produção. | Uma reserva real percorre pagamento, despacho, embarque, conclusão e repasse. A operação consegue tratar corrida sem parceiro, falha de e-mail e troca de veículo usando o painel. |
| **6 · Expansão** | Reservas por hora, novas áreas de atendimento, fluxos corporativos e avaliação do app nativo do cliente. | Cada mercado tem cobertura, frota, horários, regras comerciais e atendimento definidos antes de receber reservas. |

## Migração e publicação

1. Inventariar perfis, empresas, motoristas, veículos, categorias, preços, viagens, comissões e referências de pagamento. Mapear estados e manter uma relação entre identificadores antigos e novos. Preservar links diretos ativos e migrar os cupons com seus estados de disponibilidade, uso ou exclusão.
2. Importar uma cópia apropriada em homologação, validar contagens, vínculos e saldos, e repetir a importação para conferir que os mesmos registros são reconhecidos. Registrar o destino de históricos, convites ativos e corridas agendadas.
3. No piloto, cada corrida tem um sistema responsável pelas próximas escritas. Ativar a Jemani 2.0 para parceiros e reservas selecionados. Acompanhar em paralelo indicadores de fila, pagamentos, entrega de e-mail e localização.
4. Antes de ampliar, reconciliar corrida por corrida com o Stripe e com o histórico de ofertas. Validar restauração de backup, acesso dos perfis e instruções de atendimento. Publicar web, API, worker e apps pelos fluxos de release de cada camada.
5. Se o piloto precisar ser pausado, encaminhar novas reservas ao fluxo anterior, manter a equipe acompanhando as corridas já iniciadas e reconciliar as movimentações registradas no período.

## Segurança, testes e indicadores

- A **segurança** inclui acesso mínimo por papel e organização, trilha de ações administrativas, autenticação reforçada para administradores, verificação dos webhooks, limite de requisições em endpoints públicos e segredos restritos ao servidor. Definir prazo de retenção e escopo de acesso para localização, documentos e logs.
- Os **testes de domínio e integração** cobrem preço, arredondamento, mudança de fuso e horário de verão, autorização entre empresas, sobreposição de agendas, aceite concorrente, webhook duplicado, reembolso, recuperação após falha e fila atrasada.
- Os **testes ponta a ponta** percorrem cotação, pagamento, distribuição, atribuição, embarque, finalização e conciliação. Cobrir cenário sem parceiro, recusa, falha de GPS e retomada após perda de conexão em Android e iOS.
- Para **observabilidade**, correlacionar reserva, oferta, pagamento, e-mail e repasse pelos identificadores internos. Alertar para fila acumulada, erros de integração, viagens sem alocação perto do embarque e repasses pendentes.
- Medir no **piloto** a conversão da cotação em reserva, o tempo do pagamento ao aceite, o tempo até alocação, a pontualidade, as corridas sem parceiro, os reembolsos, as entregas e rejeições de e-mail e as divergências de repasse. Definir a linha de base antes de estabelecer metas de expansão.

### Decisões comerciais para fechar no início

| Decisão | Premissa inicial para o plano |
| --- | --- |
| Cobertura e público | Los Angeles, aeroporto e viagens corporativas em USD |
| Modelo de pagamento | Cobrar na reserva e informar que a confirmação de motorista vem após o aceite |
| Política de oferta | Janela configurável. A operação assume os casos sem parceiro dentro do prazo comercial |
| Cancelamento, reembolso e repasse | Aprovar prazos, exceções e responsáveis antes de cobrar em produção |
| Distribuição para parceiros externos | Definir a elegibilidade e o momento de entrada desse canal no piloto |
| Aplicativos | Motorista primeiro. A reserva de cliente começa pela web |

## Referências

- [Mapa do sistema atual e execução local](../README.md), [histórico de mudanças](../CHANGELOG.md) e [rotas por perfil](../src/App.tsx).
- [E-mails de ofertas](./EMAILS-OFERTAS.md), [push nativo](./PUSH-NATIVO.md) e [checklist Stripe em produção](./STRIPE_PRODUCAO.md).
- [Segurança da Jemani](./SEGURANCA.md) e [sincronização e consumo do Supabase](../SUPABASE_OPTIMIZATION.md).
- [Next.js](https://nextjs.org/docs/app/getting-started/server-and-client-components), [Expo Location](https://docs.expo.dev/versions/latest/sdk/location/#background-location), [Supabase Queues](https://supabase.com/docs/guides/queues), [Stripe Connect](https://docs.stripe.com/connect/separate-charges-and-transfers) e [eventos do Resend](https://resend.com/docs/webhooks/event-types).
