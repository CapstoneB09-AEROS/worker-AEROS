begin;

alter table public.sensor_readings
  add column if not exists co_level smallint not null default 0 check (co_level between 0 and 2),
  add column if not exists co2_level smallint not null default 0 check (co2_level between 0 and 2),
  add column if not exists buzzer_state text check (buzzer_state in ('on','off')),
  add column if not exists event_id uuid;
alter table public.alert_logs add constraint uq_alert_logs_id_device unique (id, device_id);
alter table public.sensor_readings add constraint fk_sensor_readings_alert
  foreign key (event_id, device_id) references public.alert_logs (id, device_id) on delete set null (event_id);
create index if not exists idx_sensor_readings_event on public.sensor_readings (event_id);
create index if not exists idx_sensor_readings_device_time on public.sensor_readings (device_id, measured_at desc);

update public.sensor_readings
  set co2_level = case status when 'bahaya' then 2 when 'waspada' then 1 else 0 end;

create or replace view public.v_alert_gas as
select r.event_id as alert_id, g.gas,
       max(g.tingkat) as tingkat_maks,
       max(g.ppm) as puncak_ppm,
       min(r.measured_at) filter (where g.tingkat > 0) as mulai_at
from public.sensor_readings r
cross join lateral (values ('CO',  r.co_level,  coalesce(r.co_peak_ppm,  r.co_ppm)),
                           ('CO2', r.co2_level, coalesce(r.co2_peak_ppm, r.co2_ppm))) as g(gas, tingkat, ppm)
where r.event_id is not null and g.tingkat > 0
group by r.event_id, g.gas;

create or replace view public.v_alerts as
select a.id, a.device_id, a.created_at, a.resolved_at,
       case max(g.tingkat_maks) when 2 then 'bahaya' when 1 then 'waspada' end as tingkat,   -- kosong bila belum ada bacaan bertingkat
       array_agg(g.gas order by g.gas) filter (where g.gas is not null) as gas
from public.alert_logs a
left join public.v_alert_gas g on g.alert_id = a.id
group by a.id;

commit;
