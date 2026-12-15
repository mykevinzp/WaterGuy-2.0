-- 0009: let a person clear the alerts they have already read.
-- Only the caller's own read notifications are removed; unread ones stay.

create or replace function public.clear_read_notifications() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.profiles := public._me(); n int;
begin
  delete from public.notifications where user_id = p.id and read_at is not null;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.clear_read_notifications() from public, anon;
grant execute on function public.clear_read_notifications() to authenticated;
