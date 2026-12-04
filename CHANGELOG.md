# Changelog

Registro das mudanças do Jemani.

## [2026-12-04]

- Cupons novos usam códigos curtos com o percentual no final. O campo da reserva insere os hífens, e o Admin pode excluir cupons da lista e impedir novos usos. Migration `20261204052535` aplicada ao Supabase. APK **1.0.166**.
- **Admin → Cupons de desconto** gera códigos de uso único em lote com o percentual escolhido e mostra o status de cada código.
- Reservas comuns e diretas aceitam cupom e exibem o valor original, o desconto e o total antes do pagamento. O Supabase valida o cupom e registra o total usado pelo Stripe. Migration `20261204050257` aplicada ao Supabase. APK **1.0.164**.

## [2026-12-03]

- Menu de **Aceite automático** restaurado em **Novas solicitações** para empresas liberadas. O raio de atendimento permanece no cadastro e na edição pelo Admin. APK **1.0.163**.

- A empresa da reserva direta acompanha a sessão quando o cliente navega entre telas. O menu de aceite automático saiu de Novas solicitações e o raio ficou restrito ao cadastro e à edição no Admin. Migration `20261204000440` aplicada ao Supabase. APK **1.0.162**.

- Novo login com carrossel de parceiras consultado pelo Supabase. A migration `20261203160254` expõe somente nomes comerciais das empresas elegíveis. APK **1.0.160**.

- Botão **Copiar link de reservas** disponível também no Dashboard da empresa. APK **1.0.159**.

- Reservas diretas por link no perfil da empresa, com destino persistido, oferta exclusiva e aceite conforme a configuração da parceira.
- Confirmação transacional de pagamento e registro idempotente de repasse. O banco restringe a leitura de reservas diretas e registros relacionados aos perfis autorizados.
- Migrations `20261203061341` e `20261203061347` aplicadas ao Supabase do Jemani Company. Versão web, APIs e Edge Functions publicadas. A versão Android 1.0.158 inclui reservas diretas e a configuração de Android App Links. A abertura no aparelho segue pendente de validação.

## [2026-12-01]

### Adicionado

- Empresa → Motoristas: vínculo de **veículos autorizados** na ficha do motorista (tabela `driver_vehicles` + sync).
- Empresa → Financeiro: despesas por categoria, KPIs com sparkline, gráfico de rosca, lista de repasses. Migration `company_expenses`.
- API Vercel `/api/pagamento-simulado` para marcar corrida paga e abrir ofertas (service role), sem depender só da Edge Function.

### Alterado

- Showroom da reserva: adicional do veículo grande na mesma linha do selo Top 1; spec do meio virou **Bagageiro**. APK **1.0.149**.
- Simular pagamento: confirma na nuvem, reidrata a viagem e libera status pago / aguardando empresa. Critério de liberação alinhado ao app (`ALLOW_DEV_PAYMENT` desliga só com `false`). APK **1.0.151**.
- Empresa (Fila / badges): status `oferta_enviada` e `paid` aparecem como **Disponível**; “Oferta enviada por e-mail” fica só no admin.
- Admin → Empresas: um único **Raio de atendimento** no formulário (Salvar empresa); removido o bloco duplicado em Gestão de status.
- Empresa → Veículos: removido o bloco **Raio de atendimento** (fica só no admin / formulário da empresa).
- Admin → Financeiro: painel no padrão da empresa (KPIs + sparkline, donut comissão/despesas, período Mês/Trimestre/Ano/Tudo, despesas ops e lista de repasses).

### Corrigido

- Empresa → menu **Novas solicitações**: badge só conta ofertas que passam no mesmo filtro da lista (raio, categorias, veículo livre).
- Clique em **Simular pagamento** deixava a reserva em “aguardando pagamento” quando a Edge exigia secret `=== true` e falhava no servidor.
- Cliente não recebia alerta **Pagamento confirmado** após Simular pagamento / Stripe (quando a nuvem já tinha criado ofertas).
- Empresa → Financeiro: despesas sumiam no reload (partialize/merge zeravam no modo nuvem); agora persistem localmente, sobem para `company_expenses` quando a tabela existe, e KPIs/repasses usam também corridas finalizadas.

## [2026-11-30]

### Removido

- Código morto: `ClienteHistoricoViagensPage`, `VidroLiquido`, deps `gsap`/`date-fns`, assets antigos do cartão/`hero.png`, `tmp_mig1.json` e i18n órfã do histórico na nav. APK **1.0.148**.

### Adicionado

- Login: Apple / Google (placeholder) + Continuar com e-mail; rodapé com Política de privacidade e Termos de uso (`/privacidade`, `/termos`).
- Confirmação ao **Recusar** (empresa) e ao **Cancelar viagem** (cliente).
- Kanban admin/empresa: concluídas e encerradas saem do quadro à meia-noite (fuso LA).

### Alterado

- Empresa: ordem Aceitar → Detalhes → Recusar nas novas solicitações.
- Cliente: nav com **5 botões**; histórico integrado no Agendamento (ativas vs anteriores). `/app/historico` redireciona para `/app/viagens`.
- Booking do cliente: resumo mais claro (quando, rota, serviço, equipe).
- Reserva: escolha de horário encurtada (período → hora → minutos), sem grade do dia inteiro.
- Rótulo admin de oferta: **E-mail enviado** (antes “Aceito pelo Resend”).
- APK **1.0.147**.

## [2026-11-23]

### Corrigido

- **Sessões simultâneas por aba (web):** JWT do Supabase e `sessaoId` do store deixam de compartilhar `localStorage` entre abas. Cada aba usa `sessionStorage` + `storageKey` único (`jemani-auth-<idAba>`); logout com `scope: 'local'`. Duplicar aba gera id novo e migra a sessão. App nativo (APK) permanece com Preferences (uma WebView). APK **1.0.130**.
- Aceite automático da empresa: select “All eligible trips” não volta mais para o limite diário. APK **1.0.128**.
- Modal de finalizar corrida (motorista): centralizado e botões Continuar / Confirmar maiores. APK **1.0.129**.
- Reserva do cliente: passageiros/malas em botões; malas `0/1/2+`; ícones; scroll no topo a cada etapa; joia do progresso à direita. APK **1.0.127**.

## [2026-11-19]

### Adicionado

- Push nativo Capacitor (`@capacitor/push-notifications`): registro de token em `device_push_tokens`, Edge `enviar-push` (FCM HTTP v1) no INSERT de `notifications` (trigger pg_net + Vault), deep link no tap. Docs: `docs/PUSH-NATIVO.md`. Edge usa o `record` do webhook (evita 404 pré-commit). APK **1.0.109**.
- RPC `criar_viagem` + trigger `proteger_preco_viagem`: preço da reserva calculado no Postgres (não confia no valor do app). Migration `20261119160000_criar_viagem_preco_servidor.sql` (aplicar no SQL Editor se ainda não rodou). APK **1.0.106**.

### Alterado

- Cliente com nuvem ativa cria viagem via RPC; demo local mantém cálculo no store.
- Vercel `jemani`: `VITE_DEMO_MODE=false` em Production. **Simular pagamento permanece ligado** (`VITE_ALLOW_DEV_PAYMENT=true`) até pedido explícito de desligar.

## [2026-11-17]

### Adicionado

- Arquivos públicos de descoberta: `/robots.txt`, `/llms.txt`, `/ai-catalog.json` e `/.well-known/ai-catalog.json` (só landing, entrar, cadastrar e APK). Headers `text/plain` / `application/json` no `vercel.json` para não cair no HTML da SPA.

### Alterado

- Desempenho: páginas e layouts sob demanda (`React.lazy`); Mapbox e Supabase em chunks separados — carga inicial do admin sem mapbox/cliente/motorista. Auth, sync nuvem, GPS (motorista) e notificações permanecem no shell. APK **1.0.105**.
- Vercel: removido o projeto duplicado **`main`** (`main-livid-ten.vercel.app`); produção fica só no projeto **`jemani`** → `jemani.vercel.app` (env vars e domínio canônicos).

## [2026-11-14]

### Alterado

- Admin Financeiro: filtro **Parceiros externos** (dropdown + chip) para controle exclusivo de repasse e comissão.
- Admin Dashboard: **Comissão plataforma** e **Valor empresas** passam a somar das viagens pagas (`valor_plataforma` / `valor_empresa`).
- Aceite de parceiro externo recalcula o % da empresa no repasse e atualiza o pagamento. APK **1.0.104**.

## [2026-11-10]

### Adicionado

- Home do cliente: cartão Jemani (frente/verso) como fundo do hero **Book a trip**, com giro 3D a cada 6s em loop. APK **1.0.89**.

### Alterado

- Padrão do app: **tema escuro** e idioma **EN** (sem preferência salva no aparelho). APK **1.0.90**.
- Reserva: carrossel mostra **todos os carros** cadastrados pelas empresas (não só 1 por categoria). SQL `docs/FROTA-CLIENTE-FIX.sql` para marketplace/frota no cliente. APK **1.0.91**.
- Home do cliente: cartão Jemani em tela cheia (frente/verso novo), texto fora do cartão e CTA no rodapé. APK **1.0.92**.
- Kanban da **empresa**: remove a coluna Parceiros externos (fica só no admin). APK **1.0.93**.
- Reserva do cliente: junta **Quando** + **Detalhes** (4 passos em vez de 5). APK **1.0.94**.
- Carrossel da frota na reserva: clique nos veículos e rolagem automática voltaram a funcionar. APK **1.0.95**.
- Reserva do cliente: remove o passo Resumo; revisão + pagamento na tela da viagem (**3 passos**). APK **1.0.96**.
- Admin e Empresa: Sair na última aba lateral; Perfil do admin na sidebar; Configuração da empresa com idioma/tema (sem menu dos 3 tracinhos). APK **1.0.97**.
- Reserva passo 3: exige escolher o veículo e Continuar antes de ir ao pagamento. APK **1.0.98**.
- Indicador de etapas da reserva com trilho dourado discreto e marcadores em losango. APK **1.0.99**.
- Etapas concluídas da reserva ganham check verde ao lado do nome. APK **1.0.100**.
- Reserva passo 2: seletor grande de data (chips) e grade de horários no lugar do date/select nativo. APK **1.0.101**.
- Home do cliente: card premium do próximo agendamento (status, data, horário, destino e CTA). APK **1.0.102**.
- Reserva: ao escolher um horário, as outras opções somem; clicar de novo no mesmo abre a lista. APK **1.0.103**.

## [2026-11-09]

### Adicionado

- **Aceite por e-mail (parceiro externo):** Admin → Novas solicitações → Enviar e-mail envia a proposta automaticamente (Resend) com botão **Revisar corrida** (`/convite/:token`). Sem `RESEND_API_KEY`, abre o Gmail já preenchido (sem colar). A empresa clica **Reservar**; a Jemani é notificada e a corrida vai para **Parceiros externos**. APK **1.0.87**.
- SQL de convite já aplicado no remoto Jemani.
- Novo **ícone do app/APK** (preto + ouro, pin com carro) em web (`/icons`, favicon) e Android (`mipmap` / adaptive icon). APK **1.0.83**.

### Corrigido

- Menu ☰: painel de tema/idioma não corta mais fora da tela; só **Claro/Escuro** (sem System); idiomas em **PT / EN / ES**. APK **1.0.88**.
- Carrossel do step 3 (frota): setas sobrepostas, cartões maiores e rolagem estável no PC.
- Histórico no **tema escuro**: selo “Avaliar com estrelas / Rate with stars” com contraste legível.
- Carrossel da frota no **PC**: não pausa mais no hover (bug que travava só no desktop); arrastar com mouse, roda e setas. APK **1.0.85**.
- Planilha de corridas no **tema escuro**: painel, meses e textos deixam de ficar branco sobre bege.
- Autocomplete de endereço: lista não corta mais no card; sugestões em tempo real com selos (recente / popular / POI / aeroporto / perto).
- i18n da reserva: Continuar, Voltar, Confirmar, labels de embarque/destino e placeholders seguem o idioma.

### Adicionado

- Endereço: histórico recente, detecção de localização do usuário (GPS + proximity Mapbox) e POIs (hotéis, aeroportos, pontos).
- Admin Configurações: ao ligar **som** ou **vibração**, toca/vibra imediatamente (igual cliente/motorista).

## [2026-11-08]

### Adicionado

- **Optical Glass (claro + escuro)**: Liquid Glass (iOS 26) + glassmorphism + frost + refração SVG (`FiltrosVidroSvg` / `#jemani-lente`) + specular highlights; componentes `VidroLiquido` e tokens em `src/styles/liquid-glass.css`.
- Chrome com vidro (botões, nav, menus, modais, cards); leitura densa permanece estável; blur reduzido no mobile; fallbacks `prefers-reduced-transparency` / motion / forced-colors.
- **Sync completo Supabase**: motoristas (Auth + `drivers` via edge `criar-motorista`), extensões hourly (`trip_extensions` + edge `confirmar-extensao`), avaliações (`reviews`), notificações cross-user (RPC `enviar_notificacao`).
- Realtime em `notifications`, `reviews`, `drivers` e poll de turnos/agendamentos/extensões/avaliações no `SincronizarNuvem`.
- Coluna `drivers.eh_categoria_shield`; `notifications.referencia_id` como text.
- Validação de sessão Auth no servidor (`sessaoAuth`: `getUser` + refresh) antes de listar/criar empresa e chamar Edge Functions.
- Helper compartilhado `distribuirOfertasAposPagamento` nas edges de pagamento (simulado / Stripe webhook / verificar sessão).
- Empresa: badge `1!` / `2!` / `3!` em **Novas solicitações** (igual ao admin).

### Alterado

- Tema escuro deixa de anular o glass no chrome (vidro fumado + rampas de luminância no `body`).
- `salvarMotorista` / `criarAvaliacao` / `solicitarExtensaoHourly` / `confirmarExtensaoHourlyPaga` persistem na nuvem com rollback se falhar.
- Notificações para outros papéis sobem ao Postgres (não ficam só no aparelho de quem gerou).
- Corrige admin com **Parceiras (0)** e **Sessão inválida**: JWT expirado no cache não passa mais por RLS/edge; hydrate nuvem deixa de reidratar seed de empresas.
- Corrige listagem admin: coluna `companies.stripe_account_id` ausente no Postgres quebrava o `select` (Parceiras 0); fallback de colunas + marketplace.
- Corrige corridas que não chegavam no admin/empresas: sync não apaga mais viagens/ofertas locais quando o `list` falha (JWT/RLS/rede); gravação de viagem usa sessão Auth validada; após Stripe/simulado a distribuição grava ofertas na nuvem; API Vercel `stripe-verificar-sessao` marca pago e cria `trip_assignments`.
- Pagamento: simulado/Stripe não fingem “pago” só no aparelho — exigem Edge (service role); sync não zera corridas ativas se a nuvem voltar vazia; checkout Vercel prefere `preco_total` do banco.
- Corrige reserva que falhava ao salvar no Supabase (cliente_id ≠ auth.uid() / sessão); **Simular pagamento** volta a aparecer sempre na viagem pendente (Stripe não esconde mais).
- Corrige insert de one-way com `paradas_liberadas` null (coluna NOT NULL).
- APK **1.0.81**.

## [2026-11-07]

### Adicionado

- **Sessão persistente no APK**: login fica salvo (Capacitor Preferences + perfil local) até o usuário tocar em Sair.
- **Simular pagamento** no detalhe da reserva, no card do agendamento e na extensão Hourly: aprova a corrida sem checkout e **abre ofertas às empresas** na nuvem. Correção no celular: não esconder a viagem enquanto a conta Auth carrega; CTA full-width. Temporário para testes — em produção desligar com `VITE_ALLOW_DEV_PAYMENT=false`.
- E-mail de oferta (admin → Gmail): mensagem HTML com botão **Revisar corrida** (sem URL crua); cole com Ctrl+V no corpo do Gmail.
- **Preferências por conta** (idioma e tema): gravadas em `localStorage` por `sessaoId` (`preferenciasConta` / `usarPreferenciasConta`). Trocar no login do cliente não altera admin, motorista nem empresa no mesmo aparelho.
- Menu hamburger **MenuContaTopo**: cliente/empresa com tema, idioma e sair; admin só perfil + sair.
- Aba **Histórico** no painel do cliente (rota dedicada; Agendamento deixa de misturar histórico).
- Sync **nuvem-first** entre aparelhos (`usarNuvemComoFonte`, Auth + replace do store a partir do Supabase).
- **Planilha mensal de corridas** (admin, empresa, ficha do motorista na empresa e Histórico do motorista): escolha de mês/ano, resumo e exportação CSV.
- Aba **Novas solicitações** no admin (abaixo do Dashboard): fila de corridas pagas com ranking por proximidade e envio de e-mail; alerta pulsante (**!** / contagem) quando há pendências. A área saiu de Empresas.
- Histórico do **motorista** com as mesmas métricas do painel da empresa (horas, km, turno, mecânica, lava-jato) + lista de corridas/agendamentos + planilha mensal.
- **Desembarque** obrigatório na reserva Hourly Chauffeur (onde deixar o passageiro); paradas extras continuam sendo adicionadas depois na viagem.
- Admin Categorias: formulário com os 4 campos do cadastro; aba Veículos com **catálogo acima da frota**.
- Exclusão de empresa no admin com confirmação digitada (`excluir {nome}`); planilha modal abre alinhada ao topo.

### Alterado

- Idioma/tema saem do `configuracoes` global do Zustand; `SincronizarIdioma` aplica o tema da conta logada.
- Admin Preços/Financeiro/Comissões/Config e demais telas admin cobertas por `t()` (i18n).
- Header do cliente: linha sob o nome some ao rolar (`LayoutCliente` com estado scrolled).
- Carrossel/frota do cliente: fallback de categoria para listar carros da empresa.
- Empresas no admin ficou só cadastro/status/frota (sem fila de ofertas).
- Histórico do motorista lista só as **5 corridas mais recentes**; o restante fica na planilha mensal.
- Histórico da ficha da empresa no admin removido em favor da planilha mensal.
- APK **1.0.70**.

## [2026-10-26]

### Adicionado

- **Paradas hourly sob demanda**: cliente envia endereços no roteiro (`ParadasHourlyCliente`); motorista vê lista com “Cheguei” (`ListaParadasMotorista`); limite por bloco e raio km em Admin → Configurações (`hourly_paradas_por_bloco`, `hourly_raio_paradas_km`).
- Extensão hourly libera mais vagas de endereço após pagamento Stripe.
- Migration `20261026120000_hourly_paradas.sql` (`trips.paradas`, `paradas_liberadas`, platform_settings).
- Migration `20261026190000_auditoria_correcoes.sql` (RPC `empresas_para_distribuicao` sem expor CNPJ/razão social).
- Comissões gravadas/lidas em `public.commissions` (`nuvemComissoes`).
- Histórico do cliente: minimizar por grupo + paginação 10 + Ver mais.
- Hourly no motorista com Minimizar; fila de corridas quando há mais de uma atribuída.
- Painel de voo também na viagem do cliente; notificação do cliente abre a viagem.

### Alterado / corrigido

- Pagamento e extensão hourly **somente Stripe teste**; botão “Simular pagamento (DEV)” removido.
- GPS não avança `motorista_atribuido` → `a_caminho` no primeiro tick (só botão do motorista).
- Cancelamento: notifica motorista/empresa, bloqueia após embarque, marca reembolso local.
- Aceite de oferta aceita status `paid`; recusa sincroniza oferta na nuvem.
- Empresa não avança mais o status operacional do motorista (fica com o motorista/GPS).
- Admin: reset demo só com `VITE_DEMO_MODE`; sync não empurra categorias seed → nuvem.
- UX hourly: cartões/home sem “origem → As directed”; telefone da reserva usado no contato do motorista.
- Finalizar corrida mostra empresa/veículo; destino hourly rotulado como serviço.
- APK **1.0.38**.

### Observação

Aplicar no SQL Editor do projeto Jemani (`qdiocaeoevxhdsrtcahn`), se ainda não rodou:

1. `supabase/migrations/20261026120000_hourly_paradas.sql`
2. `supabase/migrations/20261026190000_auditoria_correcoes.sql`

### Próximos passos

6. **Stripe em produção**, só quando for pedido.
7. **RLS** em `company_users` / `pickup_locations` com políticas antes de ligar.
8. **Auth real** de motorista/empresa na nuvem + claim atômico de aceite no servidor.

## [2026-10-23]

### Adicionado

- **Hourly Chauffeur**: reserva por tempo (sem destino fixo), pacotes de duração, preço por hora/franquia de milhas e regras de extensão/cancelamento em Admin → Preços (`preco_por_hora = 0` mantém hourly desabilitado).
- Migration `20261023220000_hourly_chauffeur.sql`: colunas hourly em `price_rules`/`trips`, tabelas `trip_extensions` e `trip_hourly_alerts`, RPC `confirmar_extensao_hourly` e Realtime nas extensões.
- Avisos de fim de janela (20/15/10/5 min) no app (`VigilanciaHourly`) e resumo hourly na corrida.
- Reservas e aeroportos **mundiais** (Mapbox sem bbox de LA; hubs EUA + mundo; POI de aeroporto no mapa).
- Motorista: alerta de chat da empresa (som + badge) com **!** pulsando no menu.

### Alterado

- APK **1.0.30** (superseded por **1.0.38** em 26/10).

### Observação

Aplicar a migration `hourly_chauffeur` no SQL Editor do projeto Jemani (`qdiocaeoevxhdsrtcahn`) se ainda não estiver no banco remoto. Depois configure preço por hora em Admin → Preços para liberar a modalidade.

## [2026-10-21] (noite)

### Corrigido

- Corridas pagas voltam a cair nas **Solicitações** das empresas: elegibilidade de frota não zera mais a lista quando a empresa ainda não tem veículos no store; oferta manual do admin grava na nuvem; pagamento já marcado como pago ainda dispara distribuição.
- RPC `empresas_para_distribuicao` (migration `20261022012042`) para o cliente ranquear parceiras reais do Supabase (aplicar no projeto remoto).
- Admin/cliente, ao sincronizar, redistribuem corridas pagas sem oferta.
- **Travamento “Aguardando empresa” sem aparecer na LA Premier:** ofertas usavam ID demo da seed e eram filtradas na nuvem; migration `20261022015241` redistribui corridas pagas às empresas reais, preenche `categorias_ids` vazias e afrouxa a RPC (sem exigir lat/lng).

## [2026-10-21]

### Adicionado

- **Acompanhamento de voo no motorista**: barra de progresso (origem → destino, avião na trilha), minimizar/abrir no estilo das observações, card compacto que empurra o conteúdo para baixo sem encolher o mapa; a página da corrida rola.
- **Reserva com aeroporto**: dados do voo na etapa 2; opção **Não vou embarcar** (sem número de voo); AviationStack enriquece progresso quando a chave está configurada.
- **Alertas do cliente**: ícone de carta fechada (dourada) quando não lida e aberta (cinza) quando lida; som curto ao abrir a carta (respeita “Som de notificação” no perfil).
- **Notificações na nuvem**: tabela `notifications` com pull, push, marcar como lida e Realtime — site e APK passam a compartilhar os alertas do mesmo usuário.
- Admin: abas Empresas/Veículos, catálogo de fotos da frota e exclusão de empresa.
- Cliente na reserva: frota das empresas com fotos; veículos sincronizados no Supabase.
- Admin pode excluir usuários (RPC que limpa FKs).

### Alterado

- Dashboards admin e empresa: “hoje” e “próximas” no fuso da plataforma (`America/Los_Angeles`), não UTC; subtítulo da empresa deixa de mostrar amanhã; “novas solicitações” alinhadas à lista real; volume admin só conta viagens pagas.
- Motorista: prioriza corrida em andamento na tela atual.
- Agendamentos do cliente: instante da viagem no fuso LA (próxima viagem correta no Brasil).
- Polling de corridas 25s com Realtime prioritário; sync de sessão Auth reforçada ao abrir a nuvem.
- APK publicado **1.0.23** (`cea441c`) em `public/downloads/jemani-android.apk` + `versao-android.json`.

### Observação

Site e APK usam o **mesmo Supabase** para corridas, ofertas, GPS, veículos, turnos, mensagens, histórico e agora notificações. Preferências locais (som/vibração) e alguns totais só de demo ainda ficam no aparelho. Stripe continua em teste via Edge Functions.

### Próximos passos

Ainda não feitos. Retomar nesta ordem:

6. **Stripe em produção**, só quando for pedido: chaves live, conta Connect real e tirar o modo teste. Até lá permanece em teste.
7. **Segurança do banco:** `company_users` e `pickup_locations` ainda estão sem RLS. Não ligar o RLS sem as políticas de acesso. Investigar os `42501` de `trips` e `trip_assignments` sem abrir a política para qualquer usuário.
8. **Cadastro de motorista/empresa na nuvem de ponta a ponta** e sync de avaliações/comissões registradas, se ainda houver divergência entre aparelhos nesses pontos.

## [2026-10-15]

### Adicionado

- Aplicativo Android (Capacitor, `com.jemani.executivemobility`) e download do APK em `public/downloads/jemani-android.apk`. Na página inicial, o botão dourado **Download** baixa esse arquivo. **Planejar minha viagem** ficou no link ao lado e abre o cadastro.
- No iPhone, a página explica como instalar pela tela de início do Safari. Ainda não há arquivo `.ipa` nem publicação na App Store.
- Os carros da frota passam sozinhos em carrossel. As setas pausam o movimento por alguns segundos.
- A corrida só é oferecida a empresa que tem veículo ativo daquela categoria.
- O status da viagem acompanha o GPS (a caminho, chegou, embarcou, em andamento).
- Som e vibração de verdade para cliente e motorista: corrida aceita, motorista atribuído, mudança de status e mensagem que chega do outro aparelho. O cliente liga e desliga no perfil; o motorista, no menu. O primeiro toque na tela libera o áudio. O APK pede permissão de vibração.
- Regra do editor para regenerar o APK sempre que o app empacotado mudar.

### Alterado

- Cabeçalho no celular fica abaixo dos ícones de wifi, bateria e hora. A folga vale na página inicial, no cliente, no motorista e nos painéis de empresa e admin. No computador a altura continua 82px.
- Reserva: a quantidade de passageiros ficou acima da bagagem e o passo extra de passageiros saiu.
- Marcador do carro no mapa mais legível. O modal de finalizar a viagem usa painel escuro, com contraste melhor.
- A senha de acesso não fica mais gravada no navegador.
- Recursão `42P17` ao gravar viagem foi corrigida no banco (`viagem_ja_existe` e `pode_atualizar_oferta`) e aplicada no projeto Jemani.
- Stripe de teste no celular: o telefone fala com o computador na mesma rede (porta 8787), em vez de `127.0.0.1` do próprio aparelho. O retorno que o Stripe recusava (`http://192.168...` ou `https://localhost` do APK) passa a ser `https://jemani.vercel.app`. No telefone o checkout abre numa aba nova e a viagem confirma quando o pagamento passa. No computador, em `localhost`, o fluxo continua o mesmo.
- APK atualizado (9,7 MB) e publicado na `main` (`634895b`).

### Observação

Stripe de teste usa as Edge Functions do Supabase (sempre ligadas). Não precisa de `npm run stripe:local` no dia a dia. Checklist de produção real: `docs/STRIPE_PRODUCAO.md`.

Os erros `42501` em `trips` e `trip_assignments` (a política recusa gravar a linha) continuam no log do Supabase. Não foram alterados nesta etapa.

### Próximos passos

Ainda não feitos. Retomar nesta ordem:

6. **Stripe em produção**, só quando for pedido: chaves live, conta Connect real e tirar o modo teste. Até lá permanece em teste.
7. **Segurança do banco:** `company_users` e `pickup_locations` ainda estão sem RLS. Não ligar o RLS sem as políticas de acesso. Investigar os `42501` de `trips` e `trip_assignments` sem abrir a política para qualquer usuário.
8. **Deploy:** conferir se a Vercel publicou a `main` (`634895b`) e se o APK novo está no ar. Publicar a Edge Function `stripe-criar-checkout` se o telefone ainda usar um app antigo.

## [2026-10-12]

### Adicionado

- Empresa → **Viagens** (`/empresa/ao-vivo`): mapa ao vivo com os carros da empresa e quadro kanban dos status, no mesmo espírito do admin. O Histórico em `/empresa/viagens` permanece.
- Na tela ao vivo, abas **Motoristas** (quem está online, veículo e início do turno; o clique leva o mapa até o carro) e **Chat** com cada motorista. O mesmo chat existe na área do motorista.
- Empresa → Motoristas: clique no nome abre o **histórico** do motorista. Contagem de corridas em hoje, esta semana, este mês e tudo. Horas em corrida, quilômetros, horas inativas e horas no turno. Lista com código, rota, data, status, km, duração, valor, passageiros e veículo.
- Empresa → Veículos: clique no veículo abre **Mecânica** e **Lava-jato**, com dia, horário e observação. A empresa vê quem agendou.
- Área do motorista: aba **Carro** para escolher o veículo e agendar mecânica ou lava-jato. No histórico do motorista, a empresa vê a quantidade e a lista desses agendamentos no período.
- Chat, turno (online, veículo, início e fim), GPS do motorista sem corrida e agendamentos de mecânica/lava-jato sincronizam pelo Supabase (`mensagens_empresa`, `turnos_motorista`, `agendamentos_veiculo`) e aparecem no outro aparelho.
- A empresa recebe o aviso **Serviço agendado** quando o motorista marca mecânica ou lava-jato.
- Empresa → Agenda lista mecânica e lava-jato junto com as corridas, com carro, motorista e observação.
- A viagem grava `finalizado_em`. O histórico de status vai para `trip_status_history`.

### Alterado

- Cadastro de motorista e cadastro de veículo ficam fechados. Só o botão aparece; o formulário abre ao clicar. **Cancelar** fecha sem salvar.
- Turno do motorista guarda o fim ao encerrar, para calcular horas no turno e horas inativas. Turnos anteriores permanecem no histórico.
- Mapa ao vivo usa o GPS do celular quando o motorista está online, com ou sem corrida. Sem GPS, o carro segue animado no trajeto.
- Corrida finalizada sem saída e chegada, com distância entre 0,2 e 180 km, mostra duração estimada a 32 km/h. Trajeto fora dessa faixa continua com **—**. Horas inativas e horas no turno dependem de o motorista iniciar e encerrar o turno.

### Observação

Stripe segue em modo teste. `company_users` e `pickup_locations` continuam sem RLS; não ligar sem as políticas de acesso.

### Próximos passos

Ainda não feitos. Retomar nesta ordem:

6. **Stripe em produção**, só quando for pedido: chaves live, conta Connect real e tirar o modo teste. Até lá permanece em teste.
7. **Segurança do banco:** `company_users` e `pickup_locations` ainda estão sem RLS. Não ligar o RLS sem as políticas de acesso.
8. **Deploy:** conferir se a Vercel publicou a `main` depois desta etapa.

## [2026-10-01]

### Adicionado

- **Área do cliente mobile-first (iPhone)**: shell com nav inferior em vidro escuro (safe-area), Lenis no scroll, início e lista de viagens com cartões/botões touch.
- **Showroom da reserva** com fotos de estúdio da frota (sem o palco 3D): Ford Expedition, Volvo XC90, Mercedes-Benz Classe S, Lucid Air, Cadillac Escalade, Sprinter, shuttle e charter. Stripe permanece em modo teste.
- **Stripe Connect (teste)**: Checkout Session para o cliente pagar a plataforma; Edge Functions `stripe-criar-checkout`, `stripe-verificar-sessao`, `stripe-webhook`, `stripe-connect-onboarding`, `stripe-transferir-empresa`; botão **Pagar com Stripe (teste)** na viagem; onboarding Connect no perfil da empresa; transfer ao aceitar corrida; docs em `docs/STRIPE_TESTE.md`.
- Admin → Comissões: percentual **por empresa** (salvar individual), padrão da plataforma e botão **Aplicar a todas as empresas**; histórico agrupado por parceira. Coluna `comissao_percentual` em `companies`. Ao aceitar a corrida, o repasse usa o % da empresa.
- Empresa → Motoristas: cadastro cria conta com **e-mail e senha** (perfil `motorista` + login em `/entrar`); lista mostra o e-mail vinculado.
- Repositório público no GitHub: [Jemani](https://github.com/jessefreitasguimaraesnegocios-app/Jemani).

### Alterado

- Admin → Configurações: removidos comissão e bloco Plataforma (nome/taxa/região); foco em idioma (PT/EN/ES), aparência, som de notificação, vibração e push.
- **i18n global**: troca de idioma em Configurações altera o app inteiro (PT-BR / EN / ES) — menus, status, páginas principais, datas/valores e `document.documentElement.lang`. Aparência claro/escuro/sistema aplica `data-tema` no HTML.
- **Tema escuro** redesenhado no estilo Uber: fundo preto, superfícies `#121212`, texto branco/cinza de alto contraste, sidebar preta com item ativo invertido, inputs/botões e cartões alinhados.
- Admin → Financeiro redesenhado: filtros por empresa (select + chips), tipo/status de pagamento, categoria e busca; visões **Por empresa**, **Por tipo** e **Todos os lançamentos**; resumos acompanham o filtro.
- Ajustes de contraste no tema escuro (hero, sidebar, Shield, textos da landing/área do cliente).

## [2026-09-24]

### Adicionado

- Admin → Empresas → **+ Adicionar empresa**: formulário grava no Supabase (usuário, perfil, `companies` ativa/habilitada e `company_users`). EIN ou e-mail repetidos são recusados.
- Histórico de corridas **por cliente** (Admin → Clientes → detalhe) com resumo e grupos: em andamento, realizadas, canceladas.
- Histórico de corridas **por empresa** (Admin → Empresas → Ver histórico completo e painel Empresa → Histórico).
- Admin → Viagens em quadro tipo **kanban** (Pagamento, Fila, Com empresa, Em rota, Concluídas, Encerradas), pílulas por status, busca e painel de detalhe ao clicar/abrir.
- Categoria **JEMANI SHIELD**: motorista segurança de elite (defesa pessoal, combate e porte de arma), adicional +$280, 1–3 passageiros. Inclui veículo G-Class e motorista Victor Lang na LA Premier. Categoria no Supabase (`vehicle_categories`).
- Campo **Motorista da categoria Shield** no cadastro e na lista (selo + Marcar/Tirar Shield). Corrida Shield só aceita motorista Shield. Coluna `eh_categoria_shield` em `drivers`.

### Alterado

- JEMANI SHIELD posicionada no **topo** da reserva e de Admin → Categorias, com selo **Top 1 · Proteção de elite** e visual destacado.
- Menu da empresa: **Minhas viagens** passou a **Histórico**.

### Observação

O modo DEMO continua como fonte da interface. Cadastro de empresa, categoria Shield e flag do motorista também existem no projeto remoto do Supabase.
