REVOKE ALL ON public.taskburst_notifications FROM anon, authenticated;
ALTER POLICY "View own notifications" ON public.taskburst_notifications USING ((SELECT auth.uid())=user_id);
ALTER POLICY "Read own notifications" ON public.taskburst_notifications USING ((SELECT auth.uid())=user_id) WITH CHECK ((SELECT auth.uid())=user_id);