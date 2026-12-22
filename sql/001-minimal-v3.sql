-- Hak akses worker (service_role)
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;

ALTER TABLE public.sensor_readings
  ADD COLUMN IF NOT EXISTS co_peak_ppm integer,
  ADD COLUMN IF NOT EXISTS co2_peak_ppm integer,
  ADD COLUMN IF NOT EXISTS co_peak_second integer,
  ADD COLUMN IF NOT EXISTS co2_peak_second integer;

ALTER TABLE public.actuator_logs
  ADD COLUMN IF NOT EXISTS received_at timestamptz;