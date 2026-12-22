-- Trigger/event-trigger functions are invoked by PostgreSQL, not directly through the Data API.
-- Remove default public RPC execute grants from the functions Supabase flagged.

REVOKE EXECUTE ON FUNCTION public.assert_jbcs_journal_entry_balanced_on_post() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.assert_jbcs_posted_journal_balanced() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.prevent_jbcs_posted_journal_line_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.validate_jbcs_journal_line_workspace() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;