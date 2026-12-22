begin;

update public.sensor_readings
  set co2_level = case status when 'bahaya' then 2 when 'waspada' then 1 else 0 end
  where co_level = 0 and co2_level = 0 and status <> 'normal';

alter table public.sensor_readings drop column status;
alter table public.sensor_readings add column status text generated always as
  (case greatest(co_level, co2_level) when 2 then 'bahaya' when 1 then 'waspada' else 'normal' end) stored;

alter table public.alert_logs drop constraint if exists alert_logs_reading_id_fkey;
alter table public.alert_logs drop column if exists reading_id;
alter table public.alert_logs drop column if exists acknowledged_at;

drop table if exists public.actuator_logs;
alter table public.device_state drop column if exists ack_driver, drop column if exists ack_at;

commit;
