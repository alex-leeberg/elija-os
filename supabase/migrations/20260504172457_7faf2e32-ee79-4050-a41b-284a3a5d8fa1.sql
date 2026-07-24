REVOKE ALL ON FUNCTION public._wake_agent_event(uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._trg_health_anomaly() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._trg_logbook_anomaly() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._trg_family_event_anomaly() FROM PUBLIC, anon, authenticated;