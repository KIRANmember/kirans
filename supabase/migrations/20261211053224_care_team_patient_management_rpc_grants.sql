-- Restrict the Care Team directory RPC to signed-in users.
revoke all on function public.list_my_care_patients() from public;
revoke all on function public.list_my_care_patients() from anon;
grant execute on function public.list_my_care_patients() to authenticated;
