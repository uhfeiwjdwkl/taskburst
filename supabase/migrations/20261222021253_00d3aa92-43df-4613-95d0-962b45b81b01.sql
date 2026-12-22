ALTER TABLE public.taskburst_reminders ADD COLUMN entity_key text CHECK (length(entity_key) <= 250);
CREATE INDEX taskburst_reminders_entity_idx ON public.taskburst_reminders(user_id,entity_key);
CREATE OR REPLACE FUNCTION public.taskburst_queue_reminder(p_reminder uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 DELETE FROM taskburst_push_queue WHERE entity_key='reminder:'||p_reminder::text AND sent_at IS NULL;
 INSERT INTO taskburst_push_queue(device_id,user_id,entity_key,kind,title,alert_at,path)
 SELECT d.id,r.user_id,'reminder:'||r.id::text,'reminder',r.title,t.alert_at,'/calendar'
 FROM taskburst_reminders r JOIN taskburst_push_devices d ON d.user_id=r.user_id
 CROSS JOIN LATERAL unnest(r.alert_times) AS t(alert_at)
 WHERE r.id=p_reminder AND d.enabled AND (d.preferences->>'enabled')::boolean IS TRUE AND COALESCE((d.preferences->'kinds'->>'reminder')::boolean,true) AND t.alert_at>now()
 ON CONFLICT(device_id,entity_key,alert_at) DO UPDATE SET title=excluded.title;
END $$;
REVOKE ALL ON FUNCTION public.taskburst_queue_reminder(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.taskburst_queue_reminder(uuid) TO service_role;