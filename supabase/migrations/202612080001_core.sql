create extension if not exists pgcrypto with schema extensions;
create extension if not exists btree_gist with schema extensions;

create type public.membership_role as enum ('ADMIN', 'STAFF');
create type public.reservation_status as enum ('PENDING_PAYMENT','PENDING_CONFIRMATION','CONFIRMED','SEATED','COMPLETED','CANCELLED','REJECTED','EXPIRED');
create type public.allocation_type as enum ('TABLES','PRIVATE_ROOM');
create type public.payment_status as enum ('PENDING','PAID','FAILED','EXPIRED','PARTIALLY_REFUNDED','REFUNDED');
create type public.refund_status as enum ('REQUESTED','APPROVED','REJECTED','PROCESSING','PROCESSED');
create type public.order_status as enum ('DRAFT','SUBMITTED','PREPARING','READY','SERVED','CANCELLED');
create type public.change_request_status as enum ('PENDING','APPROVED','REJECTED');

create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '', phone text, avatar_url text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.cafes (
  id uuid primary key default gen_random_uuid(), slug text not null unique,
  name text not null, description text not null default '', address text not null default '', city text not null default '',
  latitude double precision, longitude double precision, phone text, email text, website text,
  logo_url text, cover_url text, primary_color text not null default '#5b4b3a', secondary_color text not null default '#d9b98c',
  timezone text not null default 'Asia/Jakarta', currency text not null default 'IDR',
  is_active boolean not null default true, is_public boolean not null default true,
  reservation_duration_minutes int not null default 120 check (reservation_duration_minutes between 30 and 480),
  buffer_minutes int not null default 15 check (buffer_minutes between 0 and 180),
  auto_confirm boolean not null default false, approval_required boolean not null default true,
  deposit_type text not null default 'NONE' check (deposit_type in ('NONE','FIXED','PER_GUEST','PERCENTAGE','FULL')),
  deposit_value numeric(12,2) not null default 0 check (deposit_value >= 0),
  minimum_payment numeric(12,2) not null default 0 check (minimum_payment >= 0),
  cancellation_policy text not null default 'Hubungi kafe untuk perubahan atau pembatalan.',
  payment_methods text[] not null default array['MANUAL_TRANSFER'],
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(id, slug)
);
create table public.cafe_memberships (
  id uuid primary key default gen_random_uuid(), cafe_id uuid not null references public.cafes(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade, role public.membership_role not null,
  can_manage_reservations boolean not null default true, can_manage_orders boolean not null default true,
  invited_by uuid references public.profiles(id), created_at timestamptz not null default now(),
  unique(cafe_id,user_id), unique(cafe_id,user_id,role)
);
create index memberships_user_idx on public.cafe_memberships(user_id);
create table public.cafe_floors (
  id uuid primary key default gen_random_uuid(), cafe_id uuid not null references public.cafes(id) on delete cascade,
  name text not null, floor_number int not null default 0, description text not null default '',
  accessibility text not null default 'Stairs only', created_at timestamptz not null default now(),
  unique(cafe_id,id), unique(cafe_id,floor_number)
);
create table public.rooms (
  id uuid primary key default gen_random_uuid(), cafe_id uuid not null references public.cafes(id) on delete cascade,
  floor_id uuid not null, name text not null, room_type text not null check (room_type in ('INDOOR','OUTDOOR','PRIVATE','SMOKING','NON_SMOKING','OTHER')),
  description text not null default '', capacity int not null check (capacity > 0), smoking_policy text not null default 'NON_SMOKING',
  rules text[] not null default '{}', amenities text[] not null default '{}', is_active boolean not null default true,
  created_at timestamptz not null default now(), unique(cafe_id,id),
  foreign key(cafe_id,floor_id) references public.cafe_floors(cafe_id,id) on delete cascade
);
create table public.cafe_tables (
  id uuid primary key default gen_random_uuid(), cafe_id uuid not null, room_id uuid not null,
  label text not null, capacity int not null check (capacity > 0), status text not null default 'ACTIVE' check (status in ('ACTIVE','MAINTENANCE','INACTIVE')),
  created_at timestamptz not null default now(), unique(cafe_id,id), unique(cafe_id,room_id,label),
  foreign key(cafe_id,room_id) references public.rooms(cafe_id,id) on delete cascade
);
create table public.table_combination_groups (
  id uuid primary key default gen_random_uuid(), cafe_id uuid not null, room_id uuid not null, name text not null default 'Combination',
  created_at timestamptz not null default now(), unique(cafe_id,id),
  foreign key(cafe_id,room_id) references public.rooms(cafe_id,id) on delete cascade
);
create table public.table_combination_group_members (
  cafe_id uuid not null, group_id uuid not null, table_id uuid not null,
  primary key(group_id,table_id), foreign key(cafe_id,group_id) references public.table_combination_groups(cafe_id,id) on delete cascade,
  foreign key(cafe_id,table_id) references public.cafe_tables(cafe_id,id) on delete cascade
);
create table public.cafe_opening_hours (
  id uuid primary key default gen_random_uuid(), cafe_id uuid not null references public.cafes(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6), opens time, closes time, is_closed boolean not null default false,
  unique(cafe_id,weekday), check (is_closed or (opens is not null and closes is not null and opens < closes))
);
create table public.cafe_closures (
  id uuid primary key default gen_random_uuid(), cafe_id uuid not null references public.cafes(id) on delete cascade,
  closed_on date not null, reason text not null default '', unique(cafe_id,closed_on)
);
create table public.menu_categories (
  id uuid primary key default gen_random_uuid(), cafe_id uuid not null references public.cafes(id) on delete cascade,
  name text not null, sort_order int not null default 0, is_active boolean not null default true,
  unique(cafe_id,id), unique(cafe_id,name)
);
create table public.menu_items (
  id uuid primary key default gen_random_uuid(), cafe_id uuid not null, category_id uuid not null, name text not null,
  description text not null default '', image_url text, price numeric(12,2) not null check (price >= 0),
  stock int check (stock is null or stock >= 0), is_available boolean not null default true,
  created_at timestamptz not null default now(), unique(cafe_id,id),
  foreign key(cafe_id,category_id) references public.menu_categories(cafe_id,id) on delete cascade
);

create table public.reservations (
  id uuid primary key default gen_random_uuid(), cafe_id uuid not null references public.cafes(id), customer_id uuid not null references public.profiles(id),
  room_id uuid not null, allocation public.allocation_type not null default 'TABLES',
  guest_count int not null check (guest_count between 1 and 100), starts_at timestamptz not null, ends_at timestamptz not null,
  status public.reservation_status not null default 'PENDING_PAYMENT', hold_expires_at timestamptz,
  customer_name text not null, customer_phone text not null, notes text not null default '', deposit_amount numeric(12,2) not null default 0 check (deposit_amount >= 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (ends_at > starts_at), unique(cafe_id,id),
  foreign key(cafe_id,room_id) references public.rooms(cafe_id,id)
);
create index reservations_cafe_start_idx on public.reservations(cafe_id,starts_at);
create index reservations_customer_idx on public.reservations(customer_id,starts_at desc);
create index reservations_status_idx on public.reservations(cafe_id,status);
create table public.reservation_tables (
  cafe_id uuid not null, reservation_id uuid not null, table_id uuid not null,
  primary key(reservation_id,table_id),
  foreign key(cafe_id,reservation_id) references public.reservations(cafe_id,id) on delete cascade,
  foreign key(cafe_id,table_id) references public.cafe_tables(cafe_id,id)
);
create index reservation_tables_table_idx on public.reservation_tables(table_id);
create table public.reservation_change_requests (
  id uuid primary key default gen_random_uuid(), cafe_id uuid not null, reservation_id uuid not null, requested_by uuid not null references public.profiles(id),
  request_type text not null check(request_type in ('MODIFY','CANCEL')), reason text not null default '',
  previous_details jsonb not null default '{}', proposed_details jsonb not null default '{}', status public.change_request_status not null default 'PENDING',
  reviewed_by uuid references public.profiles(id), reviewed_at timestamptz, created_at timestamptz not null default now(),
  foreign key(cafe_id,reservation_id) references public.reservations(cafe_id,id) on delete cascade
);
create table public.pre_orders (
  id uuid primary key default gen_random_uuid(), cafe_id uuid not null, reservation_id uuid not null, customer_id uuid not null references public.profiles(id),
  status public.order_status not null default 'DRAFT', subtotal numeric(12,2) not null default 0 check(subtotal >= 0), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(cafe_id,id), foreign key(cafe_id,reservation_id) references public.reservations(cafe_id,id) on delete cascade
);
create table public.pre_order_items (
  id uuid primary key default gen_random_uuid(), cafe_id uuid not null, pre_order_id uuid not null, menu_item_id uuid,
  item_name text not null, unit_price numeric(12,2) not null check(unit_price >= 0), quantity int not null check(quantity between 1 and 50),
  foreign key(cafe_id,pre_order_id) references public.pre_orders(cafe_id,id) on delete cascade,
  foreign key(cafe_id,menu_item_id) references public.menu_items(cafe_id,id)
);
create table public.payments (
  id uuid primary key default gen_random_uuid(), cafe_id uuid not null, reservation_id uuid not null, customer_id uuid not null references public.profiles(id),
  amount numeric(12,2) not null check(amount > 0), currency text not null default 'IDR', provider text not null default 'MANUAL', provider_reference text,
  status public.payment_status not null default 'PENDING', paid_at timestamptz, created_at timestamptz not null default now(),
  foreign key(cafe_id,reservation_id) references public.reservations(cafe_id,id)
);
create table public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(), provider text not null, event_id text not null, payment_id uuid references public.payments(id), payload jsonb not null default '{}', processed_at timestamptz,
  unique(provider,event_id)
);
create table public.refunds (
  id uuid primary key default gen_random_uuid(), cafe_id uuid not null, payment_id uuid not null references public.payments(id), reservation_id uuid not null,
  requested_amount numeric(12,2) not null check(requested_amount > 0), reason text not null, status public.refund_status not null default 'REQUESTED',
  requested_by uuid not null references public.profiles(id), processed_by uuid references public.profiles(id), transaction_reference text,
  created_at timestamptz not null default now(), processed_at timestamptz, foreign key(cafe_id,reservation_id) references public.reservations(cafe_id,id)
);
create table public.loyalty_programs (
  cafe_id uuid primary key references public.cafes(id) on delete cascade, is_active boolean not null default false,
  points_per_currency numeric(8,4) not null default 0 check(points_per_currency >= 0), minimum_spend numeric(12,2) not null default 0,
  redemption_value numeric(12,2) not null default 1000 check(redemption_value > 0), max_redemption numeric(12,2) not null default 0
);
create table public.loyalty_accounts (
  id uuid primary key default gen_random_uuid(), cafe_id uuid not null references public.cafes(id) on delete cascade, customer_id uuid not null references public.profiles(id) on delete cascade,
  balance int not null default 0 check(balance >= 0), unique(cafe_id,customer_id), unique(cafe_id,id)
);
create table public.loyalty_transactions (
  id uuid primary key default gen_random_uuid(), cafe_id uuid not null, account_id uuid not null, points_delta int not null check(points_delta <> 0),
  kind text not null check(kind in ('EARNED','REDEEMED','ADJUSTMENT','REVERSAL')), reference_id uuid, note text not null default '', created_at timestamptz not null default now(),
  foreign key(cafe_id,account_id) references public.loyalty_accounts(cafe_id,id)
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(), cafe_id uuid references public.cafes(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null, body text not null, event_type text not null, related_reservation_id uuid references public.reservations(id) on delete set null,
  read_at timestamptz, created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications(user_id,created_at desc);
create table public.mailbox_messages (
  id uuid primary key default gen_random_uuid(), cafe_id uuid not null references public.cafes(id) on delete cascade, sender_id uuid not null references public.profiles(id),
  recipient_id uuid not null references public.profiles(id), subject text not null, body text not null, read_at timestamptz, created_at timestamptz not null default now()
);

create or replace function public.is_cafe_member(target_cafe uuid, allowed_roles public.membership_role[] default array['ADMIN','STAFF']::public.membership_role[])
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists(select 1 from public.cafe_memberships m where m.cafe_id=target_cafe and m.user_id=auth.uid() and m.role=any(allowed_roles))
$$;
revoke all on function public.is_cafe_member(uuid,public.membership_role[]) from public;
grant execute on function public.is_cafe_member(uuid,public.membership_role[]) to authenticated;
grant execute on function public.is_cafe_member(uuid,public.membership_role[]) to anon;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin insert into public.profiles(id,full_name) values(new.id,coalesce(new.raw_user_meta_data->>'full_name','')) on conflict(id) do nothing; return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.reserve_tables(p_cafe_id uuid,p_room_id uuid,p_starts_at timestamptz,p_guest_count int,p_private boolean default false,p_name text default '',p_phone text default '',p_notes text default '')
returns public.reservations language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare c public.cafes%rowtype; r public.rooms%rowtype; chosen uuid[]; chosen_capacity int; duration interval; new_res public.reservations%rowtype; local_start timestamp;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_guest_count < 1 or p_guest_count > 100 then raise exception 'Invalid guest count'; end if;
  select * into c from public.cafes where id=p_cafe_id and is_active and is_public;
  if not found then raise exception 'Cafe unavailable'; end if;
  select * into r from public.rooms where id=p_room_id and cafe_id=p_cafe_id and is_active;
  if not found then raise exception 'Room unavailable'; end if;
  if (p_private and r.room_type <> 'PRIVATE') or (not p_private and r.room_type='PRIVATE') then raise exception 'Reservation type does not match room'; end if;
  if p_guest_count > r.capacity then raise exception 'Guest count exceeds room capacity'; end if;
  if p_starts_at <= now() then raise exception 'Reservation must be in the future'; end if;
  duration := make_interval(mins => c.reservation_duration_minutes + c.buffer_minutes);
  local_start := p_starts_at at time zone c.timezone;
  if exists(select 1 from public.cafe_closures where cafe_id=p_cafe_id and closed_on=local_start::date) then raise exception 'Cafe is closed on this date'; end if;
  if not exists(select 1 from public.cafe_opening_hours h where h.cafe_id=p_cafe_id and h.weekday=extract(dow from local_start)::int and not h.is_closed and local_start::time >= h.opens and (local_start + make_interval(mins=>c.reservation_duration_minutes))::time <= h.closes) then raise exception 'Cafe is closed at the requested time'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_cafe_id::text || ':' || p_room_id::text,0));
  update public.reservations set status='EXPIRED',updated_at=now() where cafe_id=p_cafe_id and status='PENDING_PAYMENT' and hold_expires_at<=now();
  update public.payments set status='EXPIRED' where cafe_id=p_cafe_id and status='PENDING' and reservation_id in (select id from public.reservations where cafe_id=p_cafe_id and status='EXPIRED');
  if p_private then
    if exists(select 1 from public.reservations x where x.cafe_id=p_cafe_id and x.room_id=p_room_id and x.allocation='PRIVATE_ROOM' and x.status not in ('CANCELLED','REJECTED','EXPIRED') and (x.status <> 'PENDING_PAYMENT' or x.hold_expires_at > now()) and tstzrange(x.starts_at - make_interval(mins=>c.buffer_minutes),x.ends_at + make_interval(mins=>c.buffer_minutes),'[)') && tstzrange(p_starts_at,p_starts_at + make_interval(mins=>c.reservation_duration_minutes),'[)')) then raise exception 'Private room is unavailable'; end if;
    chosen := '{}'::uuid[]; chosen_capacity := r.capacity;
  else
    if exists(select 1 from public.reservations x where x.cafe_id=p_cafe_id and x.room_id=p_room_id and x.allocation='PRIVATE_ROOM' and x.status not in ('CANCELLED','REJECTED','EXPIRED') and (x.status <> 'PENDING_PAYMENT' or x.hold_expires_at > now()) and tstzrange(x.starts_at - make_interval(mins=>c.buffer_minutes),x.ends_at + make_interval(mins=>c.buffer_minutes),'[)') && tstzrange(p_starts_at,p_starts_at + make_interval(mins=>c.reservation_duration_minutes),'[)')) then raise exception 'Room is reserved privately'; end if;
    with recursive candidates as (
      select t.id,t.capacity from public.cafe_tables t where t.cafe_id=p_cafe_id and t.room_id=p_room_id and t.status='ACTIVE'
      and not exists(select 1 from public.reservation_tables rt join public.reservations x on x.id=rt.reservation_id where rt.table_id=t.id and x.status not in ('CANCELLED','REJECTED','EXPIRED') and (x.status <> 'PENDING_PAYMENT' or x.hold_expires_at > now()) and tstzrange(x.starts_at - make_interval(mins=>c.buffer_minutes),x.ends_at + make_interval(mins=>c.buffer_minutes),'[)') && tstzrange(p_starts_at,p_starts_at + make_interval(mins=>c.reservation_duration_minutes),'[)'))
    ), compatible_groups as (
      select m.group_id,array_agg(ca.id order by ca.id) ids,array_agg(ca.capacity order by ca.id) caps
      from public.table_combination_group_members m join candidates ca on ca.id=m.table_id
      where m.cafe_id=p_cafe_id group by m.group_id having count(*) between 2 and 12
    ), combinations(group_id,ids,caps,pos,selected_ids,total_capacity) as (
      select g.group_id,g.ids,g.caps,0,'{}'::uuid[],0 from compatible_groups g
      union all
      select x.group_id,x.ids,x.caps,x.pos+1,
        case when choice.take then x.selected_ids || x.ids[x.pos+1] else x.selected_ids end,
        x.total_capacity + case when choice.take then x.caps[x.pos+1] else 0 end
      from combinations x cross join (values(false),(true)) choice(take) where x.pos<cardinality(x.ids)
    ), options as (
      select array[t.id] ids,t.capacity cap,1 n from candidates t where t.capacity>=p_guest_count
      union all
      select selected_ids,total_capacity,cardinality(selected_ids) from combinations
      where pos=cardinality(ids) and cardinality(selected_ids)>1 and total_capacity>=p_guest_count
    )
    select '{}'::uuid[],0 into chosen,chosen_capacity;
    select ids,cap into chosen,chosen_capacity from options order by n,cap,array_to_string(ids,',') limit 1;
    if chosen is null then raise exception 'No available table combination for guest count'; end if;
  end if;
  insert into public.reservations(cafe_id,customer_id,room_id,allocation,guest_count,starts_at,ends_at,status,hold_expires_at,customer_name,customer_phone,notes,deposit_amount)
    values(p_cafe_id,auth.uid(),p_room_id,case when p_private then 'PRIVATE_ROOM'::public.allocation_type else 'TABLES'::public.allocation_type end,p_guest_count,p_starts_at,p_starts_at + make_interval(mins=>c.reservation_duration_minutes),case when c.deposit_type<>'NONE' then 'PENDING_PAYMENT'::public.reservation_status when c.auto_confirm then 'CONFIRMED'::public.reservation_status else 'PENDING_CONFIRMATION'::public.reservation_status end,case when c.deposit_type='NONE' then null else now()+interval '15 minutes' end,p_name,p_phone,p_notes,case c.deposit_type when 'FIXED' then c.deposit_value when 'PER_GUEST' then c.deposit_value*p_guest_count when 'PERCENTAGE' then 0 else c.deposit_value end) returning * into new_res;
  if not p_private then insert into public.reservation_tables(cafe_id,reservation_id,table_id) select p_cafe_id,new_res.id,unnest(chosen); end if;
  insert into public.notifications(cafe_id,user_id,title,body,event_type,related_reservation_id)
    select p_cafe_id,m.user_id,'Reservasi baru','Ada reservasi baru untuk ditinjau.','RESERVATION_CREATED',new_res.id from public.cafe_memberships m where m.cafe_id=p_cafe_id and m.role in ('ADMIN','STAFF');
  insert into public.notifications(cafe_id,user_id,title,body,event_type,related_reservation_id) values(p_cafe_id,auth.uid(),'Reservasi berhasil dibuat','Permintaan reservasi kamu tersimpan.','RESERVATION_CREATED',new_res.id);
  return new_res;
end $$;
revoke all on function public.reserve_tables(uuid,uuid,timestamptz,int,boolean,text,text,text) from public;
grant execute on function public.reserve_tables(uuid,uuid,timestamptz,int,boolean,text,text,text) to authenticated;

create or replace function public.redeem_loyalty(p_cafe_id uuid,p_points int) returns int language plpgsql security definer set search_path=public,pg_temp as $$
declare account public.loyalty_accounts%rowtype;
begin
 if auth.uid() is null or p_points <= 0 then raise exception 'Invalid redemption'; end if;
 select * into account from public.loyalty_accounts where cafe_id=p_cafe_id and customer_id=auth.uid() for update;
 if not found or account.balance < p_points then raise exception 'Insufficient loyalty balance'; end if;
 update public.loyalty_accounts set balance=balance-p_points where id=account.id returning balance into account.balance;
 insert into public.loyalty_transactions(cafe_id,account_id,points_delta,kind) values(p_cafe_id,account.id,-p_points,'REDEEMED');
 return account.balance;
end $$;
revoke all on function public.redeem_loyalty(uuid,int) from public;
grant execute on function public.redeem_loyalty(uuid,int) to authenticated;

do $$ declare t text; begin
  foreach t in array array['profiles','cafes','cafe_memberships','cafe_floors','rooms','cafe_tables','table_combination_groups','table_combination_group_members','cafe_opening_hours','cafe_closures','menu_categories','menu_items','reservations','reservation_tables','reservation_change_requests','pre_orders','pre_order_items','payments','payment_webhook_events','refunds','loyalty_programs','loyalty_accounts','loyalty_transactions','notifications','mailbox_messages'] loop
    execute format('alter table public.%I enable row level security',t);
  end loop;
end $$;

create policy profile_read_own on public.profiles for select to authenticated using(id=auth.uid());
create policy profile_update_own on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy cafes_public_read on public.cafes for select to anon,authenticated using(is_active and is_public or public.is_cafe_member(id));
create policy cafes_admin_update on public.cafes for update to authenticated using(public.is_cafe_member(id,array['ADMIN']::public.membership_role[])) with check(public.is_cafe_member(id,array['ADMIN']::public.membership_role[]));
create policy memberships_read_self_or_admin on public.cafe_memberships for select to authenticated using(user_id=auth.uid() or public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[]));
create policy memberships_admin_manage on public.cafe_memberships for all to authenticated using(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[])) with check(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[]));
create policy floors_public_read on public.cafe_floors for select to anon,authenticated using(exists(select 1 from public.cafes c where c.id=cafe_id and c.is_public and c.is_active) or public.is_cafe_member(cafe_id));
create policy floors_admin_manage on public.cafe_floors for all to authenticated using(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[])) with check(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[]));
create policy rooms_public_read on public.rooms for select to anon,authenticated using((is_active and exists(select 1 from public.cafes c where c.id=cafe_id and c.is_public and c.is_active)) or public.is_cafe_member(cafe_id));
create policy rooms_admin_manage on public.rooms for all to authenticated using(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[])) with check(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[]));
create policy tables_member_read on public.cafe_tables for select to authenticated using(public.is_cafe_member(cafe_id));
create policy tables_admin_manage on public.cafe_tables for all to authenticated using(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[])) with check(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[]));
create policy combinations_admin_manage on public.table_combination_groups for all to authenticated using(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[])) with check(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[]));
create policy combination_members_admin_manage on public.table_combination_group_members for all to authenticated using(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[])) with check(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[]));
create policy opening_hours_public_read on public.cafe_opening_hours for select to anon,authenticated using(exists(select 1 from public.cafes c where c.id=cafe_id and c.is_public and c.is_active) or public.is_cafe_member(cafe_id));
create policy opening_hours_admin_manage on public.cafe_opening_hours for all to authenticated using(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[])) with check(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[]));
create policy closures_public_read on public.cafe_closures for select to anon,authenticated using(exists(select 1 from public.cafes c where c.id=cafe_id and c.is_public and c.is_active) or public.is_cafe_member(cafe_id));
create policy closures_admin_manage on public.cafe_closures for all to authenticated using(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[])) with check(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[]));
create policy categories_public_read on public.menu_categories for select to anon,authenticated using((is_active and exists(select 1 from public.cafes c where c.id=cafe_id and c.is_public and c.is_active)) or public.is_cafe_member(cafe_id));
create policy categories_admin_manage on public.menu_categories for all to authenticated using(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[])) with check(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[]));
create policy items_public_read on public.menu_items for select to anon,authenticated using((is_available and exists(select 1 from public.cafes c where c.id=cafe_id and c.is_public and c.is_active)) or public.is_cafe_member(cafe_id));
create policy items_admin_manage on public.menu_items for all to authenticated using(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[])) with check(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[]));
create policy reservations_customer_or_member_read on public.reservations for select to authenticated using(customer_id=auth.uid() or public.is_cafe_member(cafe_id));
create policy reservations_customer_insert on public.reservations for insert to authenticated with check(customer_id=auth.uid());
create policy reservations_customer_update on public.reservations for update to authenticated using(customer_id=auth.uid() and status in ('PENDING_PAYMENT','PENDING_CONFIRMATION')) with check(customer_id=auth.uid());
create policy reservations_staff_update on public.reservations for update to authenticated using(public.is_cafe_member(cafe_id)) with check(public.is_cafe_member(cafe_id));
create policy allocations_member_or_customer_read on public.reservation_tables for select to authenticated using(public.is_cafe_member(cafe_id) or exists(select 1 from public.reservations r where r.id=reservation_id and r.customer_id=auth.uid()));
create policy changes_customer_or_member_read on public.reservation_change_requests for select to authenticated using(requested_by=auth.uid() or public.is_cafe_member(cafe_id));
create policy changes_customer_insert on public.reservation_change_requests for insert to authenticated with check(requested_by=auth.uid() and exists(select 1 from public.reservations r where r.id=reservation_id and r.customer_id=auth.uid() and r.cafe_id=cafe_id));
create policy changes_member_update on public.reservation_change_requests for update to authenticated using(public.is_cafe_member(cafe_id)) with check(public.is_cafe_member(cafe_id));
create policy orders_customer_or_member_read on public.pre_orders for select to authenticated using(customer_id=auth.uid() or public.is_cafe_member(cafe_id));
create policy orders_customer_insert on public.pre_orders for insert to authenticated with check(customer_id=auth.uid());
create policy orders_staff_update on public.pre_orders for update to authenticated using(public.is_cafe_member(cafe_id)) with check(public.is_cafe_member(cafe_id));
create policy order_items_customer_or_member_read on public.pre_order_items for select to authenticated using(public.is_cafe_member(cafe_id) or exists(select 1 from public.pre_orders o where o.id=pre_order_id and o.customer_id=auth.uid()));
create policy payments_customer_or_member_read on public.payments for select to authenticated using(customer_id=auth.uid() or public.is_cafe_member(cafe_id));
create policy refunds_customer_or_member_read on public.refunds for select to authenticated using(requested_by=auth.uid() or public.is_cafe_member(cafe_id));
create policy refunds_customer_insert on public.refunds for insert to authenticated with check(requested_by=auth.uid() and exists(select 1 from public.payments p where p.id=payment_id and p.customer_id=auth.uid()));
create policy refunds_admin_update on public.refunds for update to authenticated using(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[])) with check(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[]));
create policy loyalty_program_public_read on public.loyalty_programs for select to anon,authenticated using(true);
create policy loyalty_program_admin_manage on public.loyalty_programs for all to authenticated using(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[])) with check(public.is_cafe_member(cafe_id,array['ADMIN']::public.membership_role[]));
create policy loyalty_accounts_owner_or_member_read on public.loyalty_accounts for select to authenticated using(customer_id=auth.uid() or public.is_cafe_member(cafe_id));
create policy loyalty_transactions_owner_or_member_read on public.loyalty_transactions for select to authenticated using(exists(select 1 from public.loyalty_accounts a where a.id=account_id and (a.customer_id=auth.uid() or public.is_cafe_member(cafe_id))));
create policy notifications_owner_read_update on public.notifications for select to authenticated using(user_id=auth.uid());
create policy notifications_owner_update on public.notifications for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy mailbox_participant_read on public.mailbox_messages for select to authenticated using(sender_id=auth.uid() or recipient_id=auth.uid());
create policy mailbox_sender_insert on public.mailbox_messages for insert to authenticated with check(sender_id=auth.uid());

grant select on public.cafes,public.cafe_floors,public.rooms,public.cafe_opening_hours,public.cafe_closures,public.menu_categories,public.menu_items,public.loyalty_programs to anon,authenticated;
grant select,insert,update,delete on public.cafe_memberships to authenticated;
grant select,insert,update on public.profiles,public.cafe_tables,public.table_combination_groups,public.table_combination_group_members,public.reservations,public.reservation_tables,public.reservation_change_requests,public.pre_orders,public.pre_order_items,public.payments,public.refunds,public.loyalty_accounts,public.loyalty_transactions,public.notifications,public.mailbox_messages to authenticated;
grant insert,update,delete on public.cafe_floors,public.rooms,public.cafe_opening_hours,public.cafe_closures,public.menu_categories,public.menu_items,public.loyalty_programs to authenticated;
grant usage on schema public to anon,authenticated;
