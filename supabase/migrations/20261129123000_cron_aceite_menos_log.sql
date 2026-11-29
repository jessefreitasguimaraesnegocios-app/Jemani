-- O aceite automático continua ligado. Em vez de chamar a função pesada a cada 10s,
-- o cron só entra nela quando existe empresa ligada e corrida paga sem empresa.
-- Nos outros ticks fica um SELECT curto, e o intervalo passa de 10s para 30s.

select cron.unschedule(jobid)
from cron.job
where jobname = 'jemani-auto-accept';

select cron.schedule(
  'jemani-auto-accept',
  '30 seconds',
  $cron$
  select case
    when exists (
      select 1 from public.company_auto_accept_settings where ligada
    ) and exists (
      select 1
      from public.trips
      where empresa_id is null
        and payment_status = 'paid'
        and status in ('paid', 'aguardando_empresa', 'oferta_enviada')
    )
    then public.processar_aceites_automaticos()
    else 0
  end
  $cron$
);
