-- Lista exibida antes do login. Projeta somente o nome comercial.
create function public.parceiras_publicas_login()
returns table (nome_comercial text)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct btrim(c.nome_comercial) as nome_comercial
  from public.companies c
  where c.status = 'ativa'
    and c.habilitada_receber
    and nullif(btrim(c.nome_comercial), '') is not null
  order by nome_comercial;
$$;

revoke all on function public.parceiras_publicas_login() from public;
grant execute on function public.parceiras_publicas_login() to anon, authenticated;
