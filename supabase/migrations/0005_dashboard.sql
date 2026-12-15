-- Dashboard totals for a customer (bags bought, amount spent) or supplier (bags sold, amount received).
-- Counts delivered orders only. Support-completed orders are excluded, the same as the supplier "Today" strip.
create or replace function public.dashboard_summary() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  p public.profiles;
  v_today date := (now() at time zone 'Africa/Lagos')::date;
  v_total jsonb;
  v_days jsonb;
begin
  p := public._me();
  if p.role not in ('customer', 'supplier') then raise exception 'Customer and supplier accounts only'; end if;

  select jsonb_build_object(
           'orders', count(*),
           'bags', coalesce(sum(o.bags), 0),
           'amount', coalesce(sum(o.price_ngn), 0))
    into v_total
    from public.orders o
   where o.status = 'DELIVERED' and not o.support_completed
     and ((p.role = 'customer' and o.customer_id = p.id) or (p.role = 'supplier' and o.supplier_id = p.id));

  select coalesce(jsonb_agg(jsonb_build_object('day', to_char(d.day, 'YYYY-MM-DD'),
                                               'bags', d.bags, 'amount', d.amount) order by d.day), '[]'::jsonb)
    into v_days
    from (
      select g.day::date as day,
             coalesce(sum(o.bags), 0) as bags,
             coalesce(sum(o.price_ngn), 0) as amount
        from generate_series(v_today - 6, v_today, interval '1 day') as g(day)
        left join public.orders o
          on o.status = 'DELIVERED' and not o.support_completed
         and (o.ended_at at time zone 'Africa/Lagos')::date = g.day::date
         and ((p.role = 'customer' and o.customer_id = p.id) or (p.role = 'supplier' and o.supplier_id = p.id))
       group by g.day
    ) d;

  return jsonb_build_object('role', p.role, 'total', v_total, 'days', v_days);
end $$;
