-- A empresa pode atualizar os campos permitidos pela RLS. O raio pertence ao Admin.
create function jemani_private.proteger_raio_atendimento_empresa()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (auth.uid() is not null or current_user in ('anon', 'authenticated', 'service_role'))
     and not exists (
       select 1
       from public.profiles p
       where p.id = auth.uid()
         and p.tipo = 'admin'
         and p.ativo
     ) then
    raise exception 'Apenas administradores podem alterar o raio de atendimento.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function jemani_private.proteger_raio_atendimento_empresa() from public;

create trigger proteger_raio_atendimento_empresa
before update on public.companies
for each row
when (old.raio_atendimento_km is distinct from new.raio_atendimento_km)
execute function jemani_private.proteger_raio_atendimento_empresa();
