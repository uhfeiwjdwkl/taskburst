CREATE TABLE public.taskburst_push_devices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, device_id uuid NOT NULL, token text NOT NULL CHECK (length(token) BETWEEN 1 AND 4096), enabled boolean NOT NULL DEFAULT true, preferences jsonb NOT NULL DEFAULT '{}'::jsonb, origin text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,device_id)
);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.taskburst_push_devices TO authenticated;
GRANT ALL ON public.taskburst_push_devices TO service_role;
ALTER TABLE public.taskburst_push_devices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own notification devices" ON public.taskburst_push_devices FOR ALL TO authenticated USING (auth.uid()=user_id) WITH CHECK (auth.uid()=user_id);
CREATE INDEX taskburst_push_devices_user_idx ON public.taskburst_push_devices(user_id);
CREATE TRIGGER taskburst_push_devices_updated BEFORE UPDATE ON public.taskburst_push_devices FOR EACH ROW EXECUTE FUNCTION public.kommenszlapf_set_updated_at();
CREATE TABLE public.taskburst_reminders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, title text NOT NULL CHECK(length(title) BETWEEN 1 AND 200), description text NOT NULL DEFAULT '' CHECK(length(description)<=5000), alert_times timestamptz[] NOT NULL CHECK(cardinality(alert_times) BETWEEN 1 AND 30), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.taskburst_reminders TO authenticated;
GRANT ALL ON public.taskburst_reminders TO service_role;
ALTER TABLE public.taskburst_reminders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own reminders" ON public.taskburst_reminders FOR ALL TO authenticated USING (auth.uid()=user_id) WITH CHECK(auth.uid()=user_id);
CREATE INDEX taskburst_reminders_user_idx ON public.taskburst_reminders(user_id);
CREATE TRIGGER taskburst_reminders_updated BEFORE UPDATE ON public.taskburst_reminders FOR EACH ROW EXECUTE FUNCTION public.kommenszlapf_set_updated_at();
CREATE TABLE public.taskburst_push_queue (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), device_id uuid NOT NULL REFERENCES public.taskburst_push_devices(id) ON DELETE CASCADE, user_id uuid NOT NULL, entity_key text NOT NULL, kind text NOT NULL, title text NOT NULL, alert_at timestamptz NOT NULL, path text NOT NULL DEFAULT '/calendar', sent_at timestamptz, attempts integer NOT NULL DEFAULT 0, next_attempt_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(device_id,entity_key,alert_at)
);
GRANT SELECT ON public.taskburst_push_queue TO authenticated;
GRANT ALL ON public.taskburst_push_queue TO service_role;
ALTER TABLE public.taskburst_push_queue ENABLE ROW LEVEL SECURITY;
CREATE POLICY "View own pending alerts" ON public.taskburst_push_queue FOR SELECT TO authenticated USING(auth.uid()=user_id);
CREATE INDEX taskburst_push_queue_due_idx ON public.taskburst_push_queue(alert_at,next_attempt_at) WHERE sent_at IS NULL;
CREATE INDEX taskburst_push_queue_user_idx ON public.taskburst_push_queue(user_id);
CREATE TRIGGER taskburst_push_queue_updated BEFORE UPDATE ON public.taskburst_push_queue FOR EACH ROW EXECUTE FUNCTION public.kommenszlapf_set_updated_at();
CREATE FUNCTION public.taskburst_replace_push_queue(p_device uuid,p_items jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE owner_id uuid; BEGIN
 SELECT user_id INTO owner_id FROM taskburst_push_devices WHERE id=p_device;
 IF owner_id IS NULL OR auth.uid() IS DISTINCT FROM owner_id THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items)>2000 THEN RAISE EXCEPTION 'Invalid items'; END IF;
 DELETE FROM taskburst_push_queue q WHERE q.device_id=p_device AND q.sent_at IS NULL AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_items) x WHERE x->>'entity_key'=q.entity_key AND (x->>'alert_at')::timestamptz=q.alert_at);
 INSERT INTO taskburst_push_queue(device_id,user_id,entity_key,kind,title,alert_at,path)
 SELECT p_device,owner_id,left(x->>'entity_key',250),left(x->>'kind',40),left(x->>'title',200),(x->>'alert_at')::timestamptz,'/calendar' FROM jsonb_array_elements(p_items) x
 WHERE (x->>'alert_at')::timestamptz > now()-interval '5 minutes'
 ON CONFLICT(device_id,entity_key,alert_at) DO UPDATE SET title=excluded.title,kind=excluded.kind;
END $$;
REVOKE ALL ON FUNCTION public.taskburst_replace_push_queue(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.taskburst_replace_push_queue(uuid,jsonb) TO authenticated;