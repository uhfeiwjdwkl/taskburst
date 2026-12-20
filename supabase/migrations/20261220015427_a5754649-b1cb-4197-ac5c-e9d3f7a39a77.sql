REVOKE ALL ON public.taskburst_push_devices,public.taskburst_reminders,public.taskburst_push_queue FROM anon,authenticated;
REVOKE ALL ON FUNCTION public.taskburst_replace_push_queue(uuid,jsonb) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.taskburst_replace_push_queue(uuid,jsonb) TO service_role;
CREATE OR REPLACE FUNCTION public.taskburst_replace_push_queue(p_device uuid,p_items jsonb) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE owner_id uuid; BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 SELECT user_id INTO owner_id FROM taskburst_push_devices WHERE id=p_device;
 IF owner_id IS NULL THEN RAISE EXCEPTION 'Device not found'; END IF;
 IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items)>2000 THEN RAISE EXCEPTION 'Invalid items'; END IF;
 DELETE FROM taskburst_push_queue q WHERE q.device_id=p_device AND q.sent_at IS NULL AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_items) x WHERE x->>'entity_key'=q.entity_key AND (x->>'alert_at')::timestamptz=q.alert_at);
 INSERT INTO taskburst_push_queue(device_id,user_id,entity_key,kind,title,alert_at,path)
 SELECT p_device,owner_id,left(x->>'entity_key',250),left(x->>'kind',40),left(x->>'title',200),(x->>'alert_at')::timestamptz,'/calendar' FROM jsonb_array_elements(p_items) x
 WHERE (x->>'alert_at')::timestamptz > now()-interval '5 minutes'
 ON CONFLICT(device_id,entity_key,alert_at) DO UPDATE SET title=excluded.title,kind=excluded.kind;
END $$;