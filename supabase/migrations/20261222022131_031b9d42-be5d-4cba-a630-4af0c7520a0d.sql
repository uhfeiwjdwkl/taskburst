-- lovable-cron-fallback-reviewed: User chose five-minute timed delivery, up to 288 checks daily; arm on enqueue and unschedule after drain, no delay-until provider is connected.
CREATE OR REPLACE FUNCTION public.taskburst_arm_dispatch(p_url text,p_key text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF p_url NOT LIKE 'https://%.supabase.co/functions/v1/taskburst-push-dispatch' THEN RAISE EXCEPTION 'Invalid callback'; END IF;
 IF EXISTS(SELECT 1 FROM taskburst_push_queue WHERE sent_at IS NULL AND attempts<5) AND NOT EXISTS(SELECT 1 FROM cron.job WHERE jobname='taskburst-push-dispatch') THEN
 PERFORM cron.schedule('taskburst-push-dispatch','2-59/5 * * * *',format('SELECT net.http_post(url := %L,headers := %L::jsonb,body := ''{"action":"dispatch"}''::jsonb);',p_url,jsonb_build_object('Content-Type','application/json','apikey',p_key)::text));
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.taskburst_arm_dispatch(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.taskburst_arm_dispatch(text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.taskburst_disarm_dispatch() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE job bigint;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF NOT EXISTS(SELECT 1 FROM taskburst_push_queue WHERE sent_at IS NULL AND attempts<5) THEN
 FOR job IN SELECT jobid FROM cron.job WHERE jobname='taskburst-push-dispatch' LOOP PERFORM cron.unschedule(job); END LOOP;
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.taskburst_disarm_dispatch() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.taskburst_disarm_dispatch() TO service_role;