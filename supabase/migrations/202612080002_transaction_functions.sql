create trigger reservations_updated_at before update on public.reservations for each row execute function public.set_updated_at();
create trigger pre_orders_updated_at before update on public.pre_orders for each row execute function public.set_updated_at();

create or replace function public.place_pre_order(p_reservation_id uuid,p_items jsonb)
returns public.pre_orders language plpgsql security definer set search_path=public,pg_temp as $$
declare booking public.reservations%rowtype; ord public.pre_orders%rowtype; item jsonb; product public.menu_items%rowtype; qty int; total numeric(12,2):=0;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'Order items are required'; end if;
 select * into booking from public.reservations where id=p_reservation_id and customer_id=auth.uid() for update;
 if not found or booking.status not in ('PENDING_PAYMENT','PENDING_CONFIRMATION','CONFIRMED') then raise exception 'Reservation is not available for pre-orders'; end if;
 insert into public.pre_orders(cafe_id,reservation_id,customer_id,status) values(booking.cafe_id,booking.id,auth.uid(),'SUBMITTED') returning * into ord;
 for item in select * from jsonb_array_elements(p_items) loop
   qty := (item->>'quantity')::int;
   if qty<1 or qty>50 then raise exception 'Invalid item quantity'; end if;
   select * into product from public.menu_items where id=(item->>'menu_item_id')::uuid and cafe_id=booking.cafe_id for update;
   if not found or not product.is_available or (product.stock is not null and product.stock<qty) then raise exception 'Menu item unavailable or insufficient stock'; end if;
   if product.stock is not null then update public.menu_items set stock=stock-qty where id=product.id; end if;
   insert into public.pre_order_items(cafe_id,pre_order_id,menu_item_id,item_name,unit_price,quantity) values(booking.cafe_id,ord.id,product.id,product.name,product.price,qty);
   total := total + product.price*qty;
 end loop;
 update public.pre_orders set subtotal=total where id=ord.id returning * into ord;
 insert into public.notifications(cafe_id,user_id,title,body,event_type,related_reservation_id)
   select booking.cafe_id,m.user_id,'Pesanan baru','Ada pre-order baru yang perlu disiapkan.','PRE_ORDER_RECEIVED',booking.id from public.cafe_memberships m where m.cafe_id=booking.cafe_id and m.role in ('ADMIN','STAFF');
 return ord;
end $$;
revoke all on function public.place_pre_order(uuid,jsonb) from public;
grant execute on function public.place_pre_order(uuid,jsonb) to authenticated;

create or replace function public.create_payment_intent(p_reservation_id uuid,p_provider text default 'DISABLED')
returns public.payments language plpgsql security definer set search_path=public,pg_temp as $$
declare booking public.reservations%rowtype; c public.cafes%rowtype; amount_due numeric(12,2); paid_total numeric(12,2); order_total numeric(12,2); loyalty_discount numeric(12,2); existing public.payments%rowtype; new_payment public.payments%rowtype;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select * into booking from public.reservations where id=p_reservation_id and customer_id=auth.uid() for update;
 if not found or booking.status not in ('PENDING_PAYMENT','PENDING_CONFIRMATION','CONFIRMED') then raise exception 'Reservation is not payable'; end if;
 if booking.status='PENDING_PAYMENT' and booking.hold_expires_at<=now() then raise exception 'Reservation payment hold expired'; end if;
 select * into c from public.cafes where id=booking.cafe_id;
 select coalesce(sum(subtotal),0) into order_total from public.pre_orders where reservation_id=booking.id and status<>'CANCELLED';
 select coalesce(sum(p.amount - coalesce((select sum(r.requested_amount) from public.refunds r where r.payment_id=p.id and r.status='PROCESSED'),0)),0) into paid_total from public.payments p where p.reservation_id=booking.id and p.status in ('PAID','PARTIALLY_REFUNDED');
 select coalesce(sum(-lt.points_delta*lp.redemption_value),0) into loyalty_discount from public.loyalty_transactions lt join public.loyalty_programs lp on lp.cafe_id=lt.cafe_id where lt.reference_id=booking.id and lt.kind='REDEEMED';
 amount_due:=case c.deposit_type when 'FULL' then order_total when 'PERCENTAGE' then order_total+(order_total*c.deposit_value/100) else booking.deposit_amount+order_total end;
 amount_due:=greatest(amount_due-loyalty_discount,0);
 amount_due:=greatest(amount_due,c.minimum_payment)-paid_total;
 if amount_due<=0 then raise exception 'No payment is due'; end if;
 select * into existing from public.payments where reservation_id=booking.id and status='PENDING' order by created_at desc limit 1 for update;
 if found then
   update public.payments set amount=amount_due,provider=coalesce(nullif(p_provider,''),'DISABLED') where id=existing.id returning * into existing;
   update public.payments set status='EXPIRED' where reservation_id=booking.id and id<>existing.id and status='PENDING';
   return existing;
 end if;
 insert into public.payments(cafe_id,reservation_id,customer_id,amount,currency,provider,status) values(booking.cafe_id,booking.id,auth.uid(),amount_due,c.currency,coalesce(nullif(p_provider,''),'DISABLED'),'PENDING') returning * into new_payment;
 return new_payment;
end $$;
revoke all on function public.create_payment_intent(uuid,text) from public;
grant execute on function public.create_payment_intent(uuid,text) to authenticated;

create or replace function public.complete_local_mock_payment(p_payment_id uuid)
returns public.payments language plpgsql security definer set search_path=public,pg_temp as $$
declare payment public.payments%rowtype; booking public.reservations%rowtype; auto_confirm boolean;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select * into payment from public.payments where id=p_payment_id and customer_id=auth.uid();
 if not found then raise exception 'Mock payment unavailable'; end if;
 select * into booking from public.reservations where id=payment.reservation_id for update;
 if not found or booking.status<>'PENDING_PAYMENT' or booking.hold_expires_at<=now() then raise exception 'Reservation payment hold expired'; end if;
 select * into payment from public.payments where id=p_payment_id and customer_id=auth.uid() for update;
 if not found or payment.status<>'PENDING' or payment.provider<>'MOCK' then raise exception 'Mock payment unavailable'; end if;
 update public.payments set status='PAID',paid_at=now(),provider_reference='LOCAL-DEMO-'||payment.id::text where id=payment.id returning * into payment;
 select cafes.auto_confirm into auto_confirm from public.cafes where id=payment.cafe_id;
 update public.reservations set status=case when auto_confirm then 'CONFIRMED'::public.reservation_status else 'PENDING_CONFIRMATION'::public.reservation_status end,hold_expires_at=null where id=booking.id;
 insert into public.notifications(cafe_id,user_id,title,body,event_type,related_reservation_id) values(payment.cafe_id,payment.customer_id,'Pembayaran simulasi tercatat','Status ini hanya untuk pengembangan lokal.','PAYMENT_RECEIVED',booking.id);
 return payment;
end $$;
revoke all on function public.complete_local_mock_payment(uuid) from public;
grant execute on function public.complete_local_mock_payment(uuid) to authenticated;

create or replace function public.review_pre_order(p_order_id uuid,p_status public.order_status)
returns public.pre_orders language plpgsql security definer set search_path=public,pg_temp as $$
declare ord public.pre_orders%rowtype; allowed boolean:=false;
begin
 select * into ord from public.pre_orders where id=p_order_id for update;
 if not found or not public.is_cafe_member(ord.cafe_id) then raise exception 'Pre-order not found'; end if;
 if exists(select 1 from public.cafe_memberships m where m.cafe_id=ord.cafe_id and m.user_id=auth.uid() and m.role='STAFF' and not m.can_manage_orders) then raise exception 'Staff permission denied'; end if;
 allowed:=case ord.status when 'SUBMITTED' then p_status in ('PREPARING','CANCELLED') when 'PREPARING' then p_status in ('READY','CANCELLED') when 'READY' then p_status='SERVED' else false end;
 if not allowed then raise exception 'Invalid pre-order status transition'; end if;
 update public.pre_orders set status=p_status where id=ord.id returning * into ord;
 insert into public.notifications(cafe_id,user_id,title,body,event_type,related_reservation_id) values(ord.cafe_id,ord.customer_id,'Status pre-order diperbarui','Status pesanan kamu: '||p_status::text,'PRE_ORDER_STATUS',ord.reservation_id);
 return ord;
end $$;
revoke all on function public.review_pre_order(uuid,public.order_status) from public;
grant execute on function public.review_pre_order(uuid,public.order_status) to authenticated;

create or replace function public.transition_reservation(p_cafe_id uuid,p_reservation_id uuid,p_status public.reservation_status)
returns public.reservations language plpgsql security definer set search_path=public,pg_temp as $$
declare booking public.reservations%rowtype; allowed boolean:=false; paid_amount numeric(12,2); required_amount numeric(12,2); order_total numeric(12,2); loyalty_discount numeric(12,2); program public.loyalty_programs%rowtype; account_id uuid; points int;
begin
 if auth.uid() is null or not public.is_cafe_member(p_cafe_id) then raise exception 'Cafe membership required'; end if;
 if exists(select 1 from public.cafe_memberships m where m.cafe_id=p_cafe_id and m.user_id=auth.uid() and m.role='STAFF' and not m.can_manage_reservations) then raise exception 'Staff permission denied'; end if;
 select * into booking from public.reservations where id=p_reservation_id and cafe_id=p_cafe_id for update;
 if not found then raise exception 'Reservation not found'; end if;
 allowed:=case booking.status when 'PENDING_CONFIRMATION' then p_status in ('CONFIRMED','REJECTED','CANCELLED') when 'PENDING_PAYMENT' then p_status='CANCELLED' when 'CONFIRMED' then p_status in ('SEATED','CANCELLED') when 'SEATED' then p_status='COMPLETED' else false end;
 if not allowed then raise exception 'Invalid reservation status transition'; end if;
 if p_status='CONFIRMED' and booking.deposit_amount>0 then
   select coalesce(sum(subtotal),0) into order_total from public.pre_orders where reservation_id=booking.id and status<>'CANCELLED';
   select coalesce(sum(p.amount - coalesce((select sum(f.requested_amount) from public.refunds f where f.payment_id=p.id and f.status='PROCESSED'),0)),0) into paid_amount from public.payments p where p.reservation_id=booking.id and p.status in ('PAID','PARTIALLY_REFUNDED');
   select coalesce(sum(-lt.points_delta*lp.redemption_value),0) into loyalty_discount from public.loyalty_transactions lt join public.loyalty_programs lp on lp.cafe_id=lt.cafe_id where lt.reference_id=booking.id and lt.kind='REDEEMED';
   select greatest(case c.deposit_type when 'FULL' then order_total when 'PERCENTAGE' then order_total+(order_total*c.deposit_value/100) else booking.deposit_amount+order_total end-loyalty_discount,c.minimum_payment) into required_amount from public.cafes c where c.id=booking.cafe_id;
   if paid_amount<required_amount then raise exception 'Payment must be completed before confirmation'; end if;
 end if;
 update public.reservations set status=p_status,hold_expires_at=null where id=booking.id returning * into booking;
 insert into public.notifications(cafe_id,user_id,title,body,event_type,related_reservation_id) values(booking.cafe_id,booking.customer_id,'Status reservasi diperbarui','Reservasimu kini berstatus '||p_status::text,'RESERVATION_STATUS',booking.id);
 if p_status='COMPLETED' then
   select * into program from public.loyalty_programs where cafe_id=p_cafe_id and is_active;
   if found then
     select greatest(coalesce(sum(p.amount - coalesce((select sum(f.requested_amount) from public.refunds f where f.payment_id=p.id and f.status='PROCESSED'),0)),0),0) into paid_amount from public.payments p where p.reservation_id=booking.id and p.status in ('PAID','PARTIALLY_REFUNDED');
     if paid_amount>=program.minimum_spend then
       points:=floor(paid_amount*program.points_per_currency)::int;
       if points>0 then
         insert into public.loyalty_accounts(cafe_id,customer_id,balance) values(p_cafe_id,booking.customer_id,0) on conflict(cafe_id,customer_id) do nothing;
         update public.loyalty_accounts set balance=balance+points where cafe_id=p_cafe_id and customer_id=booking.customer_id returning id into account_id;
         insert into public.loyalty_transactions(cafe_id,account_id,points_delta,kind,reference_id,note) values(p_cafe_id,account_id,points,'EARNED',booking.id,'Poin reservasi selesai');
       end if;
     end if;
   end if;
 end if;
 return booking;
end $$;
revoke all on function public.transition_reservation(uuid,uuid,public.reservation_status) from public;
grant execute on function public.transition_reservation(uuid,uuid,public.reservation_status) to authenticated;

create or replace function public.get_room_availability(p_cafe_id uuid,p_room_id uuid,p_starts_at timestamptz)
returns table(resource_id uuid,label text,capacity int,resource_type text,is_available boolean)
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare c public.cafes%rowtype; r public.rooms%rowtype; finish_at timestamptz;
begin
 select * into c from public.cafes where id=p_cafe_id and is_active and is_public;
 if not found then return; end if;
 select * into r from public.rooms where id=p_room_id and cafe_id=p_cafe_id and is_active;
 if not found then return; end if;
 finish_at:=p_starts_at+make_interval(mins=>c.reservation_duration_minutes);
 if r.room_type='PRIVATE' then
   return query select r.id,r.name,r.capacity,'PRIVATE_ROOM'::text,not exists(select 1 from public.reservations x where x.cafe_id=p_cafe_id and x.room_id=p_room_id and x.allocation='PRIVATE_ROOM' and x.status not in ('CANCELLED','REJECTED','EXPIRED') and (x.status<>'PENDING_PAYMENT' or x.hold_expires_at>now()) and tstzrange(x.starts_at-make_interval(mins=>c.buffer_minutes),x.ends_at+make_interval(mins=>c.buffer_minutes),'[)')&&tstzrange(p_starts_at,finish_at,'[)'));
 else
   return query select t.id,t.label,t.capacity,'TABLE'::text,t.status='ACTIVE' and not exists(select 1 from public.reservation_tables rt join public.reservations x on x.id=rt.reservation_id where rt.table_id=t.id and x.status not in ('CANCELLED','REJECTED','EXPIRED') and (x.status<>'PENDING_PAYMENT' or x.hold_expires_at>now()) and tstzrange(x.starts_at-make_interval(mins=>c.buffer_minutes),x.ends_at+make_interval(mins=>c.buffer_minutes),'[)')&&tstzrange(p_starts_at,finish_at,'[)')) from public.cafe_tables t where t.cafe_id=p_cafe_id and t.room_id=p_room_id order by t.label;
 end if;
end $$;
revoke all on function public.get_room_availability(uuid,uuid,timestamptz) from public;
grant execute on function public.get_room_availability(uuid,uuid,timestamptz) to anon,authenticated;

drop function public.redeem_loyalty(uuid,int);
create function public.redeem_loyalty(p_cafe_id uuid,p_points int,p_reservation_id uuid) returns int language plpgsql security definer set search_path=public,pg_temp as $$
declare account public.loyalty_accounts%rowtype; booking public.reservations%rowtype; program public.loyalty_programs%rowtype; already_redeemed int;
begin
 if auth.uid() is null or p_points<=0 then raise exception 'Invalid redemption'; end if;
 select * into booking from public.reservations where id=p_reservation_id and cafe_id=p_cafe_id and customer_id=auth.uid() and status in ('PENDING_PAYMENT','PENDING_CONFIRMATION') for update;
 if not found then raise exception 'Reservation not eligible for redemption'; end if;
 select * into program from public.loyalty_programs where cafe_id=p_cafe_id and is_active;
 if not found then raise exception 'Loyalty program is inactive'; end if;
 select coalesce(sum(-points_delta),0) into already_redeemed from public.loyalty_transactions where reference_id=p_reservation_id and kind='REDEEMED';
 if already_redeemed+p_points>floor(program.max_redemption/program.redemption_value) then raise exception 'Redemption exceeds cafe policy'; end if;
 select * into account from public.loyalty_accounts where cafe_id=p_cafe_id and customer_id=auth.uid() for update;
 if not found or account.balance<p_points then raise exception 'Insufficient loyalty balance'; end if;
 update public.loyalty_accounts set balance=balance-p_points where id=account.id returning balance into account.balance;
 insert into public.loyalty_transactions(cafe_id,account_id,points_delta,kind,reference_id,note) values(p_cafe_id,account.id,-p_points,'REDEEMED',p_reservation_id,'Poin digunakan untuk reservasi');
 return account.balance;
end $$;
revoke all on function public.redeem_loyalty(uuid,int,uuid) from public;
grant execute on function public.redeem_loyalty(uuid,int,uuid) to authenticated;

create or replace function public.request_refund(p_payment_id uuid,p_amount numeric,p_reason text)
returns public.refunds language plpgsql security definer set search_path=public,pg_temp as $$
declare payment public.payments%rowtype; refundable numeric(12,2); result public.refunds%rowtype;
begin
 if auth.uid() is null or p_amount<=0 or length(trim(p_reason))<3 then raise exception 'Invalid refund request'; end if;
 select * into payment from public.payments where id=p_payment_id and customer_id=auth.uid() for update;
 if not found or payment.status not in ('PAID','PARTIALLY_REFUNDED') then raise exception 'Payment is not refundable'; end if;
 select payment.amount-coalesce(sum(requested_amount),0) into refundable from public.refunds where payment_id=payment.id and status in ('REQUESTED','APPROVED','PROCESSING','PROCESSED');
 if p_amount>refundable then raise exception 'Refund exceeds refundable balance'; end if;
 insert into public.refunds(cafe_id,payment_id,reservation_id,requested_amount,reason,requested_by) values(payment.cafe_id,payment.id,payment.reservation_id,p_amount,trim(p_reason),auth.uid()) returning * into result;
 insert into public.notifications(cafe_id,user_id,title,body,event_type,related_reservation_id) select payment.cafe_id,m.user_id,'Permintaan refund baru','Ada permintaan refund yang perlu ditinjau.','REFUND_REQUESTED',payment.reservation_id from public.cafe_memberships m where m.cafe_id=payment.cafe_id and m.role='ADMIN';
 return result;
end $$;
revoke all on function public.request_refund(uuid,numeric,text) from public;
grant execute on function public.request_refund(uuid,numeric,text) to authenticated;

create or replace function public.review_refund(p_refund_id uuid,p_status public.refund_status,p_reference text default null)
returns public.refunds language plpgsql security definer set search_path=public,pg_temp as $$
declare refund public.refunds%rowtype; allowed boolean:=false; refunded_total numeric(12,2); payment_amount numeric(12,2);
begin
 select * into refund from public.refunds where id=p_refund_id for update;
 if not found or auth.uid() is null or not public.is_cafe_member(refund.cafe_id,array['ADMIN']::public.membership_role[]) then raise exception 'Refund not found'; end if;
 allowed:=case refund.status when 'REQUESTED' then p_status in ('APPROVED','REJECTED') when 'APPROVED' then p_status='PROCESSING' when 'PROCESSING' then p_status='PROCESSED' else false end;
 if not allowed then raise exception 'Invalid refund status transition'; end if;
 if p_status='PROCESSED' and nullif(trim(coalesce(p_reference,'')),'') is null then raise exception 'A verified refund reference is required'; end if;
 update public.refunds set status=p_status,processed_by=auth.uid(),processed_at=case when p_status='PROCESSED' then now() else processed_at end,transaction_reference=coalesce(nullif(p_reference,''),transaction_reference) where id=refund.id returning * into refund;
 if p_status='PROCESSED' then
   select amount into payment_amount from public.payments where id=refund.payment_id for update;
   select coalesce(sum(requested_amount),0) into refunded_total from public.refunds where payment_id=refund.payment_id and status='PROCESSED';
   update public.payments set status=case when refunded_total>=payment_amount then 'REFUNDED'::public.payment_status else 'PARTIALLY_REFUNDED'::public.payment_status end where id=refund.payment_id;
 end if;
 insert into public.notifications(cafe_id,user_id,title,body,event_type,related_reservation_id) values(refund.cafe_id,refund.requested_by,'Status refund diperbarui','Permintaan refund kini berstatus '||p_status::text,'REFUND_STATUS',refund.reservation_id);
 return refund;
end $$;
revoke all on function public.review_refund(uuid,public.refund_status,text) from public;
grant execute on function public.review_refund(uuid,public.refund_status,text) to authenticated;

create or replace function public.process_reservation_change(p_request_id uuid,p_approve boolean)
returns public.reservation_change_requests language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare req public.reservation_change_requests%rowtype; booking public.reservations%rowtype; c public.cafes%rowtype; room public.rooms%rowtype; new_start timestamptz; new_end timestamptz; new_guests int; new_room uuid; new_private boolean; new_tables uuid[]; new_capacity int; new_deposit numeric(12,2);
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select * into req from public.reservation_change_requests where id=p_request_id for update;
 if not found or not public.is_cafe_member(req.cafe_id) then raise exception 'Change request not found'; end if;
 if exists(select 1 from public.cafe_memberships m where m.cafe_id=req.cafe_id and m.user_id=auth.uid() and m.role='STAFF' and not m.can_manage_reservations) then raise exception 'Staff permission denied'; end if;
 if req.status<>'PENDING' then raise exception 'Change request already reviewed'; end if;
 select * into booking from public.reservations where id=req.reservation_id and cafe_id=req.cafe_id for update;
 if not found then raise exception 'Reservation not found'; end if;
 if not p_approve then
   update public.reservation_change_requests set status='REJECTED',reviewed_by=auth.uid(),reviewed_at=now() where id=req.id returning * into req;
 else
   if req.request_type='CANCEL' then
     if booking.status in ('COMPLETED','CANCELLED','REJECTED','EXPIRED') then raise exception 'Reservation cannot be cancelled'; end if;
     update public.reservations set status='CANCELLED',hold_expires_at=null where id=booking.id;
   else
     if booking.status not in ('PENDING_CONFIRMATION','CONFIRMED') then raise exception 'Reservation cannot be changed in its current state'; end if;
     new_start:=coalesce(nullif(req.proposed_details->>'starts_at','')::timestamptz,booking.starts_at);
     new_guests:=coalesce(nullif(req.proposed_details->>'guest_count','')::int,booking.guest_count);
     new_room:=coalesce(nullif(req.proposed_details->>'room_id','')::uuid,booking.room_id);
     if new_start<=now() or new_guests<1 then raise exception 'Invalid proposed reservation time or guest count'; end if;
     select * into c from public.cafes where id=booking.cafe_id;
     select * into room from public.rooms where id=new_room and cafe_id=booking.cafe_id and is_active;
     if not found or new_guests>room.capacity then raise exception 'Requested room or guest capacity is unavailable'; end if;
     perform pg_advisory_xact_lock(hashtextextended(booking.cafe_id::text||':'||least(booking.room_id,new_room)::text,0));
     perform pg_advisory_xact_lock(hashtextextended(booking.cafe_id::text||':'||greatest(booking.room_id,new_room)::text,0));
     new_end:=new_start+make_interval(mins=>c.reservation_duration_minutes);
     if exists(select 1 from public.cafe_closures where cafe_id=booking.cafe_id and closed_on=(new_start at time zone c.timezone)::date) or not exists(select 1 from public.cafe_opening_hours h where h.cafe_id=booking.cafe_id and h.weekday=extract(dow from (new_start at time zone c.timezone))::int and not h.is_closed and (new_start at time zone c.timezone)::time>=h.opens and (new_end at time zone c.timezone)::time<=h.closes) then raise exception 'Cafe is closed at the requested time'; end if;
     new_private:=room.room_type='PRIVATE';
     if new_private then
       if exists(select 1 from public.reservations x where x.id<>booking.id and x.room_id=new_room and x.allocation='PRIVATE_ROOM' and x.status not in ('CANCELLED','REJECTED','EXPIRED') and (x.status<>'PENDING_PAYMENT' or x.hold_expires_at>now()) and tstzrange(x.starts_at-make_interval(mins=>c.buffer_minutes),x.ends_at+make_interval(mins=>c.buffer_minutes),'[)')&&tstzrange(new_start,new_end,'[)')) then raise exception 'Private room is unavailable'; end if;
       new_tables:='{}'::uuid[];new_capacity:=room.capacity;
     else
       if exists(select 1 from public.reservations x where x.id<>booking.id and x.room_id=new_room and x.allocation='PRIVATE_ROOM' and x.status not in ('CANCELLED','REJECTED','EXPIRED') and (x.status<>'PENDING_PAYMENT' or x.hold_expires_at>now()) and tstzrange(x.starts_at-make_interval(mins=>c.buffer_minutes),x.ends_at+make_interval(mins=>c.buffer_minutes),'[)')&&tstzrange(new_start,new_end,'[)')) then raise exception 'Room is reserved privately'; end if;
       with recursive candidates as (
         select t.id,t.capacity from public.cafe_tables t where t.cafe_id=booking.cafe_id and t.room_id=new_room and t.status='ACTIVE'
         and not exists(select 1 from public.reservation_tables rt join public.reservations x on x.id=rt.reservation_id where rt.table_id=t.id and x.id<>booking.id and x.status not in ('CANCELLED','REJECTED','EXPIRED') and (x.status<>'PENDING_PAYMENT' or x.hold_expires_at>now()) and tstzrange(x.starts_at-make_interval(mins=>c.buffer_minutes),x.ends_at+make_interval(mins=>c.buffer_minutes),'[)')&&tstzrange(new_start,new_end,'[)'))
       ), groups as (select m.group_id,array_agg(ca.id order by ca.id) ids,array_agg(ca.capacity order by ca.id) caps from public.table_combination_group_members m join candidates ca on ca.id=m.table_id where m.cafe_id=booking.cafe_id group by m.group_id having count(*) between 2 and 12), combos(group_id,ids,caps,pos,picked,cap) as (
         select g.group_id,g.ids,g.caps,0,'{}'::uuid[],0 from groups g union all select x.group_id,x.ids,x.caps,x.pos+1,case when take then x.picked||x.ids[x.pos+1] else x.picked end,x.cap+case when take then x.caps[x.pos+1] else 0 end from combos x cross join (values(false),(true)) b(take) where x.pos<cardinality(x.ids)
       ), options as (select array[t.id] ids,t.capacity cap,1 n from candidates t where t.capacity>=new_guests union all select picked,cap,cardinality(picked) from combos where pos=cardinality(ids) and cardinality(picked)>1 and cap>=new_guests)
       select ids,cap into new_tables,new_capacity from options order by n,cap limit 1;
       if new_tables is null then raise exception 'No available table combination for requested change'; end if;
     end if;
     new_deposit:=case c.deposit_type when 'FIXED' then c.deposit_value when 'PER_GUEST' then c.deposit_value*new_guests when 'PERCENTAGE' then 0 else c.deposit_value end;
     update public.reservations set room_id=new_room,allocation=case when new_private then 'PRIVATE_ROOM'::public.allocation_type else 'TABLES'::public.allocation_type end,starts_at=new_start,ends_at=new_end,guest_count=new_guests,deposit_amount=new_deposit,status=case when new_deposit>booking.deposit_amount and booking.status='CONFIRMED' then 'PENDING_PAYMENT'::public.reservation_status else booking.status end,hold_expires_at=case when new_deposit>booking.deposit_amount and booking.status='CONFIRMED' then now()+interval '15 minutes' else booking.hold_expires_at end,updated_at=now() where id=booking.id;
     delete from public.reservation_tables where reservation_id=booking.id;
     if not new_private then insert into public.reservation_tables(cafe_id,reservation_id,table_id) select booking.cafe_id,booking.id,unnest(new_tables); end if;
   end if;
   update public.reservation_change_requests set status='APPROVED',reviewed_by=auth.uid(),reviewed_at=now() where id=req.id returning * into req;
 end if;
 insert into public.notifications(cafe_id,user_id,title,body,event_type,related_reservation_id) values(req.cafe_id,booking.customer_id,'Permintaan perubahan ditinjau',case when p_approve then 'Permintaan reservasi kamu disetujui.' else 'Permintaan reservasi kamu belum disetujui.' end,'RESERVATION_CHANGE',booking.id);
 return req;
end $$;
revoke all on function public.process_reservation_change(uuid,boolean) from public;
grant execute on function public.process_reservation_change(uuid,boolean) to authenticated;

create or replace function public.onboard_cafe(p_name text,p_slug text,p_description text,p_address text,p_city text,p_phone text)
returns public.cafes language plpgsql security definer set search_path=public,pg_temp as $$
declare created public.cafes%rowtype;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if length(trim(p_name))<2 or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(p_slug)>70 then raise exception 'Invalid cafe name or slug'; end if;
 insert into public.cafes(name,slug,description,address,city,phone,is_active,is_public,timezone) values(trim(p_name),p_slug,coalesce(p_description,''),coalesce(p_address,''),coalesce(p_city,''),nullif(trim(p_phone),''),true,true,'Asia/Jakarta') returning * into created;
 insert into public.cafe_memberships(cafe_id,user_id,role) values(created.id,auth.uid(),'ADMIN');
 return created;
end $$;
revoke all on function public.onboard_cafe(text,text,text,text,text,text) from public;
grant execute on function public.onboard_cafe(text,text,text,text,text,text) to authenticated;

create or replace function public.configure_table_combination(p_cafe_id uuid,p_room_id uuid,p_name text,p_table_ids uuid[])
returns public.table_combination_groups language plpgsql security definer set search_path=public,pg_temp as $$
declare group_row public.table_combination_groups%rowtype; table_count int;
begin
 if auth.uid() is null or not public.is_cafe_member(p_cafe_id,array['ADMIN']::public.membership_role[]) then raise exception 'Cafe Admin required'; end if;
 if cardinality(p_table_ids)<2 or cardinality(p_table_ids)>12 or cardinality(p_table_ids)<>(select count(distinct x) from unnest(p_table_ids) x) then raise exception 'Select 2 to 12 unique tables'; end if;
 select count(*) into table_count from public.cafe_tables where cafe_id=p_cafe_id and room_id=p_room_id and id=any(p_table_ids);
 if table_count<>cardinality(p_table_ids) then raise exception 'Tables must belong to this room'; end if;
 insert into public.table_combination_groups(cafe_id,room_id,name) values(p_cafe_id,p_room_id,trim(p_name)) returning * into group_row;
 insert into public.table_combination_group_members(cafe_id,group_id,table_id) select p_cafe_id,group_row.id,unnest(p_table_ids);
 return group_row;
end $$;
revoke all on function public.configure_table_combination(uuid,uuid,text,uuid[]) from public;
grant execute on function public.configure_table_combination(uuid,uuid,text,uuid[]) to authenticated;

drop policy if exists reservations_customer_insert on public.reservations;
drop policy if exists reservations_customer_update on public.reservations;
drop policy if exists reservations_staff_update on public.reservations;
revoke insert,update,delete on public.reservations from authenticated;
grant select on public.reservations to authenticated;

do $$ declare t text; begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
  foreach t in array array['reservations','pre_orders','notifications'] loop
   if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
    execute format('alter publication supabase_realtime add table public.%I',t);
   end if;
  end loop;
 end if;
end $$;
