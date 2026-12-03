-- Run against a disposable, migrated Supabase database as postgres.
begin;
create function pg_temp.uid(n int) returns uuid language sql immutable as $$
 select ('eeeeeeee-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid
$$;
create function pg_temp.login(n int) returns void language plpgsql as $$
begin
 perform set_config('request.jwt.claim.sub',coalesce(pg_temp.uid(n)::text,''),true);
 perform set_config('request.jwt.claims',json_build_object('sub',pg_temp.uid(n),'role','authenticated')::text,true);
end $$;
create function pg_temp.check_test(cond boolean, reason text) returns void language plpgsql as $$
begin if cond is distinct from true then raise exception 'Test failed: %',reason;end if;end $$;
insert into auth.users(id,email) select pg_temp.uid(n),n||'@example.invalid' from generate_series(1,8)n;
insert into public.profiles(id,email,nome,tipo)
select pg_temp.uid(n),n||'@example.invalid','Fixture '||n,
 (case when n in (1,2) then 'cliente' when n in (3,4,8) then 'empresa' when n=7 then 'admin' else 'motorista' end)::public.tipo_usuario
from generate_series(1,8)n on conflict(id) do update set tipo=excluded.tipo;
insert into public.vehicle_categories(id,nome,slug) values(pg_temp.uid(10),'Categoria teste','privada-teste');
insert into public.price_rules(nome,preco_base,preco_por_km,preco_minimo) values('Preço teste',50,2,50);
insert into public.companies(id,usuario_id,nome_comercial,razao_social,cnpj,telefone,email,cidade,status,habilitada_receber,latitude,longitude)
select pg_temp.uid(n+10),pg_temp.uid(n),'Empresa '||n,'Empresa '||n,'fixture-'||n,'0',n||'@example.invalid','LA','ativa',true,34,-118 from generate_series(3,4)n;
insert into public.company_users(company_id,user_id) values(pg_temp.uid(13),pg_temp.uid(8));
insert into public.drivers(id,empresa_id,usuario_id,nome,telefone,cnh)
select pg_temp.uid(n+10),pg_temp.uid(13),pg_temp.uid(n),'Motorista '||n,'0','fixture-'||n from generate_series(5,6)n;
insert into public.vehicles(id,empresa_id,categoria_id,marca,modelo,ano,capacidade,motorista_fixo_id)
select pg_temp.uid(n+20),pg_temp.uid(n+10),pg_temp.uid(10),'Carro','Teste',2025,4,case when n=3 then pg_temp.uid(15) end from generate_series(3,4)n;
create function pg_temp.nova(empresa int, numero int) returns uuid language sql as $$
 select id from public.criar_viagem_direta(p_slug=>'empresa-'||empresa||'-'||replace(pg_temp.uid(empresa+10)::text,'-',''),
 p_categoria_id=>pg_temp.uid(10),p_modalidade=>'one_way',p_origem=>'A',p_destino=>'B',
 p_data_viagem=>current_date+numero,p_horario=>'12:00',p_passageiros=>2,p_origem_lat=>34,p_origem_lng=>-118,
 p_destino_lat=>34.1,p_destino_lng=>-118.1,p_id=>pg_temp.uid(numero));
$$;
set local role authenticated;
select pg_temp.login(1);
select pg_temp.nova(3,31),pg_temp.nova(4,32),pg_temp.nova(3,33);
select pg_temp.check_test(count(*)=3,'owner bookings') from public.trips where id in(pg_temp.uid(31),pg_temp.uid(32),pg_temp.uid(33));
select pg_temp.login(null);
reset role;
select public.confirmar_pagamento_reserva(pg_temp.uid(n),'pagamento_simulado') from generate_series(31,33)n;
select public.confirmar_pagamento_reserva(pg_temp.uid(31),'pagamento_simulado');
select pg_temp.check_test(count(*)=1,'single delivery') from public.trip_assignments where viagem_id=pg_temp.uid(31) and empresa_id=pg_temp.uid(13);
select pg_temp.check_test(count(*)=1,'single payment') from public.payments where booking_id=pg_temp.uid(31) and confirma_reserva;
select pg_temp.check_test(count(*)=1,'single payment notice') from public.notifications where usuario_id=pg_temp.uid(1) and referencia_id=pg_temp.uid(31)::text;
set local role authenticated;
select pg_temp.login(4);
select pg_temp.check_test(count(*)=0,'other company trip') from public.trips where id=pg_temp.uid(31);
select pg_temp.check_test(count(*)=0,'other company assignments') from public.trip_assignments where viagem_id=pg_temp.uid(31);
select pg_temp.check_test(count(*)=0,'other company RPC') from public.viagem_campos_identidade(pg_temp.uid(31));
select pg_temp.check_test(count(*)=0,'other company notification') from public.notifications where referencia_id=pg_temp.uid(31)::text;
select pg_temp.check_test(count(*)=1,'independent booking B') from public.trips where id=pg_temp.uid(32);
select public.recusar_viagem_direta(pg_temp.uid(32),pg_temp.uid(14));
select pg_temp.login(2);
select pg_temp.check_test(count(*)=0,'other customer') from public.trips where id=pg_temp.uid(31);
select pg_temp.login(8);
select pg_temp.check_test(count(*)=1,'company member') from public.trips where id=pg_temp.uid(31);
select public.aceitar_viagem_direta(pg_temp.uid(31),pg_temp.uid(13));
select pg_temp.login(5);
select pg_temp.check_test(count(*)=1,'assigned driver') from public.trips where id=pg_temp.uid(31);
select pg_temp.login(6);
select pg_temp.check_test(count(*)=0,'unassigned driver') from public.trips where id=pg_temp.uid(31);
select pg_temp.login(7);
select pg_temp.check_test(count(*)=1,'admin') from public.trips where id=pg_temp.uid(31);
select pg_temp.login(null);
reset role;
insert into public.company_auto_accept_settings(empresa_id,liberada,ligada,ativada_em,valor_minimo_usd,limite_distribuicao)
 values(pg_temp.uid(13),true,true,now()-interval '1 day',0,1)
 on conflict(empresa_id) do update set liberada=true,ligada=true,ativada_em=excluded.ativada_em,valor_minimo_usd=0;
select public.processar_aceites_automaticos();
select pg_temp.check_test(empresa_id=pg_temp.uid(13),'direct autoaccept') from public.trips where id=pg_temp.uid(33);
select pg_temp.check_test(count(*)=0,'no rotation') from public.trip_ride_falls where viagem_id in(pg_temp.uid(31),pg_temp.uid(32),pg_temp.uid(33));
select public.confirmar_pagamento_reserva(pg_temp.uid(32),'pagamento_simulado');
select pg_temp.check_test(status='expired' and payment_status='paid','refusal survives retry') from public.trips where id=pg_temp.uid(32);
set local role authenticated;
select pg_temp.login(1);
select public.criar_viagem(p_categoria_id=>pg_temp.uid(10),p_modalidade=>'one_way',
 p_origem=>'A',p_destino=>'B',p_data_viagem=>current_date+40,p_horario=>'11:00',
 p_passageiros=>1,p_origem_lat=>34,p_origem_lng=>-118,p_destino_lat=>34.1,p_destino_lng=>-118.1,p_id=>pg_temp.uid(40));
select pg_temp.check_test(canal_reserva='marketplace' and empresa_destino_id is null,'generic booking stays marketplace')
 from public.trips where id=pg_temp.uid(40);
select pg_temp.login(null);
reset role;
update public.companies set status='inativa' where id=pg_temp.uid(14);
set local role anon;
select pg_temp.check_test(count(*)=0,'inactive link') from public.empresa_reserva_direta('empresa-4-'||replace(pg_temp.uid(14)::text,'-',''));
select pg_temp.check_test(count(*)=0,'invalid link') from public.empresa_reserva_direta('invalid');
reset role;
rollback;
