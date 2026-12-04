# Jemani

Marketplace de transporte executivo nos **Estados Unidos** e no **mundo** — endereços e aeroportos em qualquer cidade (com hub operacional forte em Los Angeles).

A plataforma capta clientes, distribui solicitações para empresas parceiras e registra a comissão.

## Estado atual — 01/12/2026

- **APK:** gerar com `npm run android:apk` → `public/downloads/jemani-android.apk` (versão no `versao-android.json`). Atual: **1.0.166**.
- **Produção web:** projeto Vercel **`jemani`** → [jemani.vercel.app](https://jemani.vercel.app) (único projeto ligado ao repo).
- **Login:** visual preto e dourado com carrossel das empresas parceiras ativas e habilitadas. O acesso por e-mail, o cadastro e os links legais ficam na mesma tela. Apple e Google exibem aviso de disponibilidade futura.
- **Cliente (nav):** 5 botões — Início, Agendamento, Reservar, Alertas, Perfil. Histórico fica **dentro do Agendamento** (ativas e viagens anteriores separadas).
- **Reserva do cliente:** **3 passos** (origem/destino → data/hora → frota → pagamento na viagem). Horário em Manhã/Tarde/Noite → hora → minutos. Showroom com adicional destacado ao lado do selo Top 1.
- **Empresa:** vínculo de veículos aos motoristas; Financeiro com despesas, KPIs (sparkline) e gráfico de rosca.
- **Kanban (admin e empresa):** concluídas/encerradas saem do quadro à meia-noite (fuso LA); ativas e futuras permanecem.
- **Sessão por aba (web):** cada aba do navegador mantém JWT e `sessaoId` próprios (`sessionStorage` + `storageKey` único). Login/logout numa aba não altera outra; F5 mantém a conta da aba. No APK nativo segue uma sessão (Preferences). Detalhes: [`docs/SEGURANCA.md`](docs/SEGURANCA.md).
- **Segurança reserva:** preço no servidor (`criar_viagem` + trigger). “Simular pagamento” ainda ligado na web/APK de teste via `/api/pagamento-simulado` (desligar só quando for produção real).
- **Desempenho:** rotas e layouts sob demanda (`React.lazy`); Mapbox e Supabase em chunks separados; auth, sync Supabase, GPS do motorista e notificações no shell. Sync de segurança a cada 60 s (catálogo 10 min).
- **Descoberta pública (sem HTML da SPA):** `/robots.txt`, `/llms.txt`, `/ai-catalog.json`, `/.well-known/ai-catalog.json`.
- **Padrão do app:** tema **escuro** e idioma **EN**.
- **Fonte de verdade:** Supabase (corridas, ofertas, GPS, frota, turnos, mensagens, notificações, comissões, vínculos motorista–veículo, despesas da empresa).
- **Push nativo (APK):** FCM via Capacitor; tokens em `device_push_tokens`; envio só no INSERT de `notifications`. Setup: [`docs/PUSH-NATIVO.md`](docs/PUSH-NATIVO.md).
- **E-mails de oferta:** guia de DNS, Resend, Supabase e automação em [`docs/EMAILS-OFERTAS.md`](docs/EMAILS-OFERTAS.md).
- **Migration pendente na nuvem (se ainda não aplicada):** `supabase/migrations/20261201020000_vinculos_motorista_e_despesas.sql` (`driver_vehicles`, `company_expenses`) — passo a passo em [`docs/MIGRATION-DESPESAS.md`](docs/MIGRATION-DESPESAS.md).

Histórico completo: [`CHANGELOG.md`](CHANGELOG.md).

### Pagamentos (Stripe — teste)

- Checkout Session na plataforma; Connect no perfil da empresa; Transfer ao aceitar.
- **Simular pagamento** (QA): `POST /api/pagamento-simulado` na Vercel marca `payment_status=paid` e abre ofertas; Edge Supabase permanece como fallback.
- Guia: [`docs/STRIPE_TESTE.md`](docs/STRIPE_TESTE.md) · Produção: [`docs/STRIPE_PRODUCAO.md`](docs/STRIPE_PRODUCAO.md).

### Segurança

- [`docs/SEGURANCA.md`](docs/SEGURANCA.md) · Deploy SQL/Edge: [`docs/SEGURANCA-DEPLOY.md`](docs/SEGURANCA-DEPLOY.md).

## 1. Instalar

```bash
npm install
```

## 2. Executar (modo DEMO)

```bash
npm run dev
```

Abra `http://localhost:5173`.

## 3. Contas DEMO

Senha de todas: `demo1234`

| Perfil | E-mail |
|--------|--------|
| Cliente | `cliente@jemani.app` |
| Empresa (LA Premier Cars) | `empresa@lapremier.app` |
| Motorista | `motorista@jemani.app` |
| Admin | `admin@jemani.app` |

Outras empresas: `empresa@pacificexec.app`, `empresa@westcoastmobility.app`

## 4. Fluxo de teste

1. Entre como **cliente**
2. Reserve: LAX Airport → Beverly Hills · amanhã · 15:00 · 4 passageiros · frota (3 passos)
3. Confirme e pague com **Simular pagamento** (QA) ou **Pagar com Stripe (teste)** (`4242 4242 4242 4242`)
4. Entre como **empresa** (`empresa@lapremier.app`)
5. Aceite a solicitação e atribua motorista/veículo (na ficha do motorista, autorize os veículos da frota)
6. Acompanhe status como cliente / motorista (no hourly, informe desembarque na reserva; depois o cliente adiciona paradas e o motorista marca “Cheguei”)
7. Finalize e confira comissão no **admin**; despesas e KPIs em Empresa → Financeiro

### Várias contas no mesmo navegador

Abra **abas novas** (não só “duplicar”) e faça login com contas diferentes (ex.: cliente, empresa, admin). Cada aba deve:

1. Continuar na mesma conta após **F5**
2. Mostrar só os dados daquela conta
3. Ao **Sair**, desconectar apenas aquela aba

## 5. Supabase / Deploy

Veja `.env.example`. Migrations em `supabase/migrations/`.

- **Vercel:** projeto **`jemani`** (team Apps' projects) → `https://jemani.vercel.app`
- Repositório: [github.com/jessefreitasguimaraesnegocios-app/Jemani](https://github.com/jessefreitasguimaraesnegocios-app/Jemani)
- Arquivos estáticos em `public/` (APK, `robots.txt`, `llms.txt`, catálogos) têm prioridade sobre o rewrite SPA em `vercel.json`

## Cobertura de reservas

Busca de endereços via Mapbox **sem limite de cidade** (EUA e exterior). Aeroportos com terminal/meio-fio incluem LAX e hubs dos EUA (JFK, ORD, MIA…) e do mundo (LHR, CDG, GRU, NRT…); demais aeroportos do mapa entram como ponto principal.

# Aplicativos móveis (Capacitor)

O projeto web pode ser empacotado para Android e iOS com Capacitor.

## Android APK de teste

Com Android Studio, Android SDK, Java 21 e Node 22 instalados, execute:

```bash
npm run android:apk
```

O comando cria um APK debug e o copia para `public/downloads/jemani-android.apk`, que é o arquivo servido pelo botão de download na página inicial. Também atualiza `public/downloads/versao-android.json` (`versionCode`). O APK atual é para instalação/teste manual; ainda não é uma versão assinada para publicação na Google Play.

## iOS

O projeto Capacitor iOS está em `ios/`. Para atualizar os assets web:

```bash
npm run ios:sync
```

A compilação e assinatura do `.ipa` exigem macOS, Xcode e as credenciais de distribuição da Apple. Depois, publique pela App Store ou TestFlight e substitua o aviso “em breve” na página pelo link oficial.


### Reservas diretas por empresa

Em **Empresa → Dashboard** e **Empresa → Perfil**, o botão **Copiar link de reservas** fornece um endereço em `/reservar/:slug`. O cliente usa a conta do Jemani e acompanha a viagem em **Agendamentos**. A oferta de uma reserva direta é exclusiva da empresa do link e não consome cota do marketplace.

Após abrir um link válido, a empresa fica selecionada ao navegar pelo app. Na web o vínculo dura até fechar a aba. No Android dura enquanto a sessão do aplicativo estiver aberta.

As migrations [reservas diretas](supabase/migrations/20261203061341_reservas_diretas.sql) e [pagamento da reserva](supabase/migrations/20261203061347_pagamento_reserva.sql) foram aplicadas em 03/12/2026 no projeto **Jemani Company**. Os arquivos locais usam as versões registradas no histórico remoto. A versão web, as APIs e as Edge Functions foram publicadas em 03/12/2026.

Use o [teste transacional com perfis fictícios](supabase/tests/reservas_diretas.sql) em uma base de teste.

O APK Android 1.0.158 inclui a rota de reservas diretas. O arquivo `/.well-known/assetlinks.json` associa `jemani.vercel.app` ao pacote `com.jemani.executivemobility` e ao certificado usado no APK distribuído. No iOS, habilite Associated Domains no perfil e no target App, inclua `applinks:jemani.vercel.app` e publique `/.well-known/apple-app-site-association` com o Team ID de distribuição, o bundle ID e o caminho `/reservar/*`. Sirva ambos como JSON via HTTPS e teste tanto com o aplicativo fechado quanto aberto.

### Cupons de desconto

Em **Admin → Cupons de desconto**, escolha a quantidade de códigos e o desconto percentual. Os novos códigos seguem o formato `JM-H4T5F-10`, com o percentual no final. O painel permite copiar o lote, consultar quais códigos foram usados e excluir cupons da lista. Um cupom excluído fica indisponível para novas reservas.

Na revisão de uma reserva comum ou direta, o cliente pode inserir ou colar um código. O campo preenche os hífens dos novos códigos e também aceita o formato anterior. O Supabase calcula o desconto e vincula o cupom a uma única reserva ao criá-la. Antes do pagamento, o cliente vê o valor original, o desconto e o total que será cobrado pelo Stripe.
