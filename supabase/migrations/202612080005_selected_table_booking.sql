create or replace function public.reserve_tables_selected(
  p_cafe_id uuid,
  p_room_id uuid,
  p_starts_at timestamptz,
  p_guest_count int,
  p_private boolean,
  p_name text,
  p_phone text,
  p_notes text,
  p_table_ids uuid[]
)
returns public.reservations
language plpgsql
security definer
set search_path=public,extensions,pg_temp
as $$
declare
  cafe public.cafes%rowtype;
  selected_count int;
  selected_capacity int;
  booking public.reservations%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_table_ids is null then raise exception 'Choose your table'; end if;
  select * into cafe from public.cafes where id=p_cafe_id and is_active and is_public;
  if not found then raise exception 'Cafe unavailable'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_cafe_id::text || ':' || p_room_id::text,0));

  if p_private then
    if cardinality(p_table_ids)<>0 then raise exception 'Private rooms do not use individual table selection'; end if;
  else
    if cardinality(p_table_ids)<1 or cardinality(p_table_ids)>12 then raise exception 'Choose between 1 and 12 tables'; end if;
    if cardinality(p_table_ids)<>(select count(distinct selected_ids.table_id) from unnest(p_table_ids) as selected_ids(table_id)) then
      raise exception 'A table can only be selected once';
    end if;
    select count(distinct t.id),coalesce(sum(t.capacity),0)::int
      into selected_count,selected_capacity
    from public.cafe_tables t
    where t.id=any(p_table_ids) and t.cafe_id=p_cafe_id and t.room_id=p_room_id and t.status='ACTIVE'
      and not exists(
        select 1 from public.reservation_tables a
        join public.reservations r on r.id=a.reservation_id
        where a.table_id=t.id and r.status not in ('CANCELLED','REJECTED','EXPIRED')
          and (r.status<>'PENDING_PAYMENT' or r.hold_expires_at>now())
          and tstzrange(r.starts_at-make_interval(mins=>cafe.buffer_minutes),r.ends_at+make_interval(mins=>cafe.buffer_minutes),'[)')
            && tstzrange(p_starts_at,p_starts_at+make_interval(mins=>cafe.reservation_duration_minutes),'[)')
      );
    if selected_count<>cardinality(p_table_ids) then raise exception 'A selected table is no longer available'; end if;
    if selected_capacity<p_guest_count then raise exception 'Selected tables do not have enough seats'; end if;
    if cardinality(p_table_ids)>1 and not exists(
      select 1 from public.table_combination_group_members m
      where m.cafe_id=p_cafe_id and m.table_id=any(p_table_ids)
      group by m.group_id
      having count(distinct m.table_id)=cardinality(p_table_ids)
    ) then raise exception 'These tables are not configured to be combined'; end if;
  end if;

  booking:=public.reserve_tables(p_cafe_id,p_room_id,p_starts_at,p_guest_count,p_private,p_name,p_phone,p_notes);
  if not p_private then
    delete from public.reservation_tables where reservation_id=booking.id;
    insert into public.reservation_tables(cafe_id,reservation_id,table_id)
      select p_cafe_id,booking.id,selected_ids.table_id
      from unnest(p_table_ids) as selected_ids(table_id);
  end if;
  return booking;
end;
$$;

revoke all on function public.reserve_tables_selected(uuid,uuid,timestamptz,int,boolean,text,text,text,uuid[]) from public,anon;
grant execute on function public.reserve_tables_selected(uuid,uuid,timestamptz,int,boolean,text,text,text,uuid[]) to authenticated;

create or replace function public.get_room_table_combinations(p_cafe_id uuid,p_room_id uuid)
returns table(name text,table_ids uuid[],table_labels text[])
language sql
stable
security definer
set search_path=public,pg_temp
as $$
  select combination.name,
    array_agg(table_row.id order by table_row.label),
    array_agg(table_row.label order by table_row.label)
  from public.table_combination_groups combination
  join public.table_combination_group_members member on member.group_id=combination.id and member.cafe_id=combination.cafe_id
  join public.cafe_tables table_row on table_row.id=member.table_id and table_row.cafe_id=member.cafe_id
  join public.cafes cafe on cafe.id=combination.cafe_id
  join public.rooms room on room.id=combination.room_id and room.cafe_id=combination.cafe_id
  where combination.cafe_id=p_cafe_id and combination.room_id=p_room_id
    and cafe.is_active and cafe.is_public and room.is_active
  group by combination.id,combination.name
  order by combination.name;
$$;
revoke all on function public.get_room_table_combinations(uuid,uuid) from public;
grant execute on function public.get_room_table_combinations(uuid,uuid) to anon,authenticated;
