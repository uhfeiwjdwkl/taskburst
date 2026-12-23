ALTER TABLE public.taskburst_reminders ADD COLUMN urgency text NOT NULL DEFAULT 'normal';
CREATE TABLE public.taskburst_notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, entity_key text NOT NULL, reminder_id uuid REFERENCES public.taskburst_reminders(id) ON DELETE SET NULL, title text NOT NULL, description text NOT NULL DEFAULT '', urgency text NOT NULL DEFAULT 'normal', alert_at timestamptz NOT NULL, read_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,entity_key,alert_at));
GRANT SELECT, UPDATE ON public.taskburst_notifications TO authenticated;
GRANT ALL ON public.taskburst_notifications TO service_role;
ALTER TABLE public.taskburst_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View own notifications" ON public.taskburst_notifications FOR SELECT TO authenticated USING (auth.uid()=user_id);
CREATE POLICY "Read own notifications" ON public.taskburst_notifications FOR UPDATE TO authenticated USING (auth.uid()=user_id) WITH CHECK(auth.uid()=user_id);
REVOKE UPDATE ON public.taskburst_notifications FROM authenticated;
GRANT UPDATE(read_at) ON public.taskburst_notifications TO authenticated;
CREATE INDEX taskburst_notifications_user_alert_idx ON public.taskburst_notifications(user_id,alert_at DESC);
CREATE INDEX taskburst_notifications_reminder_idx ON public.taskburst_notifications(reminder_id);
CREATE TRIGGER taskburst_notifications_updated BEFORE UPDATE ON public.taskburst_notifications FOR EACH ROW EXECUTE FUNCTION public.kommenszlapf_set_updated_at();
CREATE OR REPLACE FUNCTION public.taskburst_queue_reminder(p_reminder uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 DELETE FROM taskburst_push_queue WHERE entity_key='reminder:'||p_reminder::text AND sent_at IS NULL;
 INSERT INTO taskburst_push_queue(device_id,user_id,entity_key,kind,title,alert_at,path)
 SELECT d.id,r.user_id,'reminder:'||r.id::text,'reminder',r.title,t.alert_at,'/?notification=reminder%3A'||r.id::text
 FROM taskburst_reminders r JOIN taskburst_push_devices d ON d.user_id=r.user_id CROSS JOIN LATERAL unnest(r.alert_times) AS t(alert_at)
 WHERE r.id=p_reminder AND d.enabled AND (d.preferences->>'enabled')::boolean IS TRUE AND COALESCE((d.preferences->'kinds'->>'reminder')::boolean,true) AND t.alert_at>now()
 ON CONFLICT(device_id,entity_key,alert_at) DO UPDATE SET title=excluded.title,path=excluded.path;
END $function$;