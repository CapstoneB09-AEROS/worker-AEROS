ALTER TABLE public.device_state
  ADD COLUMN IF NOT EXISTS last_co_ppm integer,
  ADD COLUMN IF NOT EXISTS last_co2_ppm integer;
