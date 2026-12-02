# Migration: vínculos motorista + despesas da empresa

Arquivo: `supabase/migrations/20261201020000_vinculos_motorista_e_despesas.sql`

Cria:
- `public.driver_vehicles` — veículos que o motorista pode operar
- `public.company_expenses` — despesas do Financeiro da empresa

## Como aplicar (Supabase Dashboard)

1. Abra o projeto no [Supabase Dashboard](https://supabase.com/dashboard) → **SQL Editor**.
2. Cole o conteúdo de `supabase/migrations/20261201020000_vinculos_motorista_e_despesas.sql`.
3. Execute (**Run**).
4. Confira em **Table Editor** se `company_expenses` e `driver_vehicles` existem.

CLI (se tiver `supabase` linkado):

```bash
npx supabase db push
```

## Sem a migration

O app ainda salva despesas **neste aparelho** e mostra aviso amarelo no formulário. KPIs e lista funcionam localmente. Assim que a tabela existir, os próximos saves sobem para a nuvem e o sync reidrata em outros dispositivos.
