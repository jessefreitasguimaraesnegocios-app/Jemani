-- Veículos que cada motorista pode operar + despesas da empresa.

create table if not exists public.driver_vehicles (
  id uuid primary key,
  empresa_id uuid not null references public.companies (id) on delete cascade,
  motorista_id uuid not null references public.drivers (id) on delete cascade,
  veiculo_id uuid not null references public.vehicles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (motorista_id, veiculo_id)
);

create index if not exists driver_vehicles_empresa_idx
  on public.driver_vehicles (empresa_id);
create index if not exists driver_vehicles_motorista_idx
  on public.driver_vehicles (motorista_id);
create index if not exists driver_vehicles_veiculo_idx
  on public.driver_vehicles (veiculo_id);

create table if not exists public.company_expenses (
  id uuid primary key,
  empresa_id uuid not null references public.companies (id) on delete cascade,
  categoria text not null check (
    categoria in ('combustivel', 'manutencao', 'lavagem', 'seguro', 'pedagio', 'outros')
  ),
  descricao text not null default '',
  valor numeric(12, 2) not null check (valor >= 0),
  data date not null,
  veiculo_id uuid references public.vehicles (id) on delete set null,
  motorista_id uuid references public.drivers (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists company_expenses_empresa_data_idx
  on public.company_expenses (empresa_id, data desc);

alter table public.driver_vehicles enable row level security;
alter table public.company_expenses enable row level security;

drop policy if exists driver_vehicles_acesso on public.driver_vehicles;
create policy driver_vehicles_acesso on public.driver_vehicles
  for all to authenticated
  using (
    public.eh_admin()
    or empresa_id = public.minha_empresa_id()
    or (
      empresa_id = public.empresa_do_motorista()
      and motorista_id = public.meu_motorista_id()
    )
  )
  with check (
    public.eh_admin()
    or empresa_id = public.minha_empresa_id()
  );

drop policy if exists company_expenses_acesso on public.company_expenses;
create policy company_expenses_acesso on public.company_expenses
  for all to authenticated
  using (
    public.eh_admin()
    or empresa_id = public.minha_empresa_id()
  )
  with check (
    public.eh_admin()
    or empresa_id = public.minha_empresa_id()
  );

-- Migra motorista fixo já cadastrado para o vínculo de operação.
insert into public.driver_vehicles (id, empresa_id, motorista_id, veiculo_id, created_at)
select
  gen_random_uuid(),
  v.empresa_id,
  v.motorista_fixo_id,
  v.id,
  now()
from public.vehicles v
where v.motorista_fixo_id is not null
  and not exists (
    select 1
    from public.driver_vehicles x
    where x.motorista_id = v.motorista_fixo_id
      and x.veiculo_id = v.id
  );
