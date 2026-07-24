ALTER PUBLICATION supabase_realtime ADD TABLE public.planned_day_items;
ALTER TABLE public.planned_day_items REPLICA IDENTITY FULL;