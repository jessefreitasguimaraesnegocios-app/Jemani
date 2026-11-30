# Otimização do consumo do Supabase — Jemani

Auditoria feita no código e no histórico de migrations já aplicadas. A consulta ao vivo do banco nesta sessão foi recusada pelo Management API (`403`, conta sem privilégio nesse endpoint). Os números abaixo vêm do código que o app executa e da migration do aceite automático, não de um extrato novo do painel de logs.

O app desta auditoria foi publicado com o APK 1.0.140; o APK atual do repositório é **1.0.147**. A migration do cron entrou no projeto Jemani Company: o job `jemani-auto-accept` (id 3) está em `30 seconds` e só chama a função pesada quando há empresa ligada e corrida paga sem empresa.

As causas abaixo descrevem o cenário **antes** da otimização. A tabela “O que mudou” e o código atual (`SincronizarNuvem`, intervalos 60 s / 3 min / 10 min) são a referência do que está em produção.

## O que o painel mostra

| Recurso | Uso | Limite grátis | Leitura |
| --- | --- | --- | --- |
| Ingestão de logs | 0,80 GB | 1 GB | Perto do teto, com 12 usuários |
| Saída de dados | 0,96 GB | 5 GB | Alto para o tamanho do banco |
| Banco | 55 MB | 500 MB | Folgado |
| Usuários ativos | 12 | — | Não explica o volume de log |
| Consulta de registros | 4,06 GB | 100 GB | Folgado |

12 pessoas não geram 0,80 GB de log se cada uma só abre o app de vez em quando. O volume fecha com **painel deixado aberto** e com **trabalho no servidor que roda mesmo sem ninguém na tela**.

## Causas

### 1. Cada tela logada reconsultava a nuvem a cada 25 segundos

`SincronizarNuvem` já recebe corrida, oferta, mensagem, turno, agenda, histórico, notificação, extensão e avaliação pelo Realtime. Mesmo assim, a cada 25 segundos a aba visível pedia de novo:

- viagens, ofertas, mensagens, turnos, agendamentos, extensões, avaliações e notificações
- catálogo inteiro: categorias, regras de preço, configurações e empresas
- a RPC `empresas_marketplace` junto da lista de empresas

Uma aba visível por 8 horas faz cerca de **1.150 ciclos**. Com cerca de 15 chamadas por ciclo, são **cerca de 17 mil requisições** nessa aba. Duas abas abertas ao longo do dia, por vários dias do ciclo de cobrança, chegam na ordem de **0,5 a 0,8 GB** só de log de API (cada linha de log do gateway costuma ter 1 a 2 KB).

O catálogo quase não muda. Ele estava no mesmo relógio das corridas.

### 2. Cada uma dessas consultas confirmava o login no Auth

`obterSessaoAuthValida` chamava `auth.getUser()` em toda listagem de viagem, de oferta e de empresa. Num ciclo de 25 segundos isso eram **3 idas ao Auth**, e as chamadas paralelas não se juntavam. O log de Auth entra na mesma cota de ingestão.

O JWT continua sendo conferido no servidor. A diferença é que uma confirmação vale 75 segundos e o lote paralelo da mesma aba usa essa mesma confirmação. Login, troca de conta e saída limpam esse cache. Outra aba continua com a própria sessão.

### 3. O aceite automático no Postgres rodava a cada 10 segundos

A migration `20261121025557_aceites_automaticos.sql` agenda `jemani-auto-accept` com `10 seconds`. São **8.640 execuções por dia**, com ou sem corrida e com ou sem usuário na tela. Cada execução vira linha no log do Postgres. Se alguma empresa está com o aceite ligado, a função pesada roda mesmo quando não há corrida paga esperando empresa.

Isso não aparece como “usuário ativo”. É o que mais explica log alto com o app fechado.

A função em si foi mantida. Ela continua reservando o veículo, escolhendo o motorista fixo quando ele está livre e respeitando raio, cota e RLS. A agenda nova já está no banco.

### 4. Outros repetidores, menores

- Painel de distribuição automática: consulta a cada 20 segundos e de novo ao focar a janela.
- Automação de e-mail, com o painel aberto: RPC a cada 15 segundos.
- Regra de aceite automático: carregava ao abrir e de novo ao inscrever o canal, e também em todo foco da janela.
- Histórico da corrida pedia a viagem de novo mesmo quando o canal de `trips` já tinha entregue a linha.
- Várias listas usavam `select('*')` e limites altos (notificações 200, extensões e avaliações 300, histórico sem limite).
- Canais Realtime de notificação não filtravam o usuário e o cleanup usava só `unsubscribe`.

O heartbeat de 600 ms em `idAbaSessao.ts` grava no `localStorage`. Não chama o Supabase. O GPS do motorista já espera no mínimo 20 segundos (corrida) ou 90 segundos (turno parado) antes de gravar. Isso foi deixado como está.

O cron de e-mail (`jemani-offer-email-automation`, 1 vez por minuto) só chama a Edge Function se a automação estiver ligada. Não foi alterado, para não atrasar oferta por e-mail.

## O que mudou no app

O Realtime continua sendo o caminho rápido. O relógio passou a ser só rede de segurança.

| O quê | Antes | Agora |
| --- | --- | --- |
| Corridas, ofertas e notificações | 25 s, junto com o resto | 60 s |
| Mensagens de empresa e motorista | 25 s | 60 s, com o Realtime na frente |
| Turnos, agenda, extensões e avaliações | 25 s | 3 min, com o Realtime na frente |
| Catálogo, empresas e frota/perfis | 25 s | 10 min, e também ao voltar para a aba |
| Confirmação `getUser` | toda consulta | 1 a cada 75 s, compartilhada no lote |
| Distribuição automática (admin) | 20 s + foco | 60 s, só com a aba visível |
| Progresso do e-mail (painel aberto) | 15 s | 60 s |
| Aceite automático na tela | carga dupla + todo foco | uma carga, foco no máximo 1 vez por minuto |
| Notificações Realtime | canal único, sem filtro | canal por usuário, filtro `usuario_id` |
| Encerramento dos canais | `unsubscribe` | `removeChannel` |
| Histórico | sempre buscava a viagem | não busca de novo se a viagem chegou nos últimos 4 s |

Listas passaram a pedir só as colunas usadas, com teto no que a tela precisa: 80 notificações, 80 extensões, 80 avaliações, 200 mensagens, 200 turnos, 200 agendamentos e 400 históricos mais recentes. O restante continua no banco. Linha nova segue chegando pelo Realtime.

A RPC `empresas_marketplace` deixa de rodar quando o select de `companies` já trouxe mais de uma empresa. Cliente e empresa com uma linha, ou falha no select, continuam usando a RPC.

## Migration aplicada

Arquivo: `supabase/migrations/20261129123000_cron_aceite_menos_log.sql`

Aplicada no projeto Jemani Company. Conferido em `cron.job`: job 3, nome `jemani-auto-accept`, agenda `30 seconds`. A versão `20261129123000` ficou registrada no histórico do Supabase. Não houve `db push`.

- tira o agendamento de 10 segundos
- agenda de novo em **30 segundos**
- só chama `processar_aceites_automaticos()` se existe empresa com aceite ligado **e** corrida paga ainda sem empresa

Com o painel ocioso, o tick vira um `SELECT` curto. Com corrida na fila, o aceite segue automático, com atraso máximo de cerca de 30 segundos em vez de 10. Não desliga cota, raio, veículo nem motorista fixo.

Aplicar só com a sua autorização, e só esse arquivo. O histórico local e o remoto não batem; `supabase db push` reaplicaria migrations antigas.

## O que não foi mexido

- Políticas de RLS
- Login separado por aba
- Distribuição de corridas e queda entre empresas
- Aceite automático (a função)
- Notificações e o Realtime delas
- Painel administrativo
- Logs de erro (`console.warn` de falha) e o histórico de status da corrida
- GPS, pagamento Stripe e a automação de e-mail

## Arquivos

- `src/services/sessaoAuth.ts`
- `src/services/nuvemCorrida.ts`
- `src/components/SincronizarNuvem.tsx`
- `src/services/nuvemOperacao.ts`
- `src/services/nuvemNotificacoes.ts`
- `src/services/nuvemExtensoes.ts`
- `src/services/nuvemAvaliacoes.ts`
- `src/services/nuvemCatalogo.ts`
- `src/components/AceiteAutomaticoEmpresa.tsx`
- `src/pages/admin/AdminControleDistribuicao.tsx`
- `src/pages/admin/AutomacaoEmailsSolicitacoes.tsx`
- `src/services/__tests__/nuvemCorridaSync.test.ts`
- `supabase/migrations/20261129123000_cron_aceite_menos_log.sql`

## Testes

- `npx tsc -b` — saiu sem erro
- `npx vitest run` nos testes de sincronização, GPS e recursos — 48 testes passaram

Não houve clique no app logado: a mudança é cadência de requisição. O APK 1.0.140 foi gerado depois da autorização.

## Estimativa

Conta para **uma aba visível**. O Realtime continua; o que cai é a repetição.

| Origem | Antes | Depois, no app | Depois, se a migration do cron for aplicada |
| --- | --- | --- | --- |
| Requisições da sincronização | ~2.160 por hora | ~400 por hora (cerca de 80% a menos) | igual |
| `auth.getUser` | ~430 por hora | ~48 por hora | igual |
| Execuções do aceite no banco | 8.640 por dia, função pesada se houver empresa ligada | — | 2.880 por dia, e a função pesada só quando há corrida na fila |

Se a maior parte dos 0,80 GB veio das abas abertas, a ingestão de log desse uso tende a cair para algo em torno de **0,15 a 0,30 GB** no mesmo ritmo de painel aberto. Se uma fatia grande for o cron de 10 segundos, o app sozinho não zera isso: o SQL acima é o que corta essa fatia, em geral para menos de um terço, e menos ainda nos dias sem corrida na fila.

A saída de dados (0,96 GB) deve cair na mesma direção, porque o catálogo e as listas completas deixam de sair a cada 25 segundos e as respostas trazem menos colunas. Uma faixa honesta, no mesmo uso, é **cerca de metade ou menos**. O banco (55 MB) e os 12 usuários ativos não mudam com isso.

A cota de consulta de registros (4,06 GB de 100 GB) não é o problema agora.

## Para caber mais gente no plano grátis

O teto atual é log, não disco e não quantidade de usuários. Com o app novo publicado e o cron ajustado, o mesmo plano aguenta bem mais do que 12 pessoas **desde que o painel não fique o dia inteiro reconsultando o banco**. O que ainda pesa, quando houver corrida de verdade, é o GPS a cada 20 segundos e o Realtime da viagem — isso é o acompanhamento ao vivo e deve continuar.

App, APK 1.0.140 e o cron de 30 segundos já estão no ar. O próximo ganho de log aparece no ciclo de cobrança do Supabase, conforme as abas deixarem de consultar a cada 25 segundos.
