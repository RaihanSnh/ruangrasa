create or replace function public.process_midtrans_event(
  p_payment_id uuid,
  p_event_id text,
  p_payload jsonb,
  p_status public.payment_status
) returns public.payments
language plpgsql security definer set search_path=public,pg_temp as $$
declare payment public.payments%rowtype; booking public.reservations%rowtype; cafe public.cafes%rowtype; inserted_count int;
begin
  if auth.role() <> 'service_role' then raise exception 'Service role required'; end if;
  if p_status not in ('PAID','FAILED','EXPIRED') then raise exception 'Unsupported webhook state'; end if;
  select * into payment from public.payments where id=p_payment_id for update;
  if not found or payment.provider<>'MIDTRANS' then raise exception 'Payment not found for Midtrans'; end if;
  if nullif(p_payload->>'gross_amount','') is null or round((p_payload->>'gross_amount')::numeric,2)<>round(payment.amount,2) then raise exception 'Payment amount mismatch'; end if;
  insert into public.payment_webhook_events(provider,event_id,payment_id,payload,processed_at)
  values('MIDTRANS',p_event_id,payment.id,p_payload,now()) on conflict(provider,event_id) do nothing;
  get diagnostics inserted_count = row_count;
  if inserted_count=0 then return payment; end if;
  if payment.status in ('PAID','REFUNDED','PARTIALLY_REFUNDED','EXPIRED') then return payment; end if;
  select * into booking from public.reservations where id=payment.reservation_id for update;
  if p_status='PAID' and booking.status='PENDING_PAYMENT' and booking.hold_expires_at<=now() then
    update public.payments set status='EXPIRED' where id=payment.id returning * into payment;
    update public.reservations set status='EXPIRED',hold_expires_at=null where id=booking.id;
  else
    update public.payments set status=p_status,paid_at=case when p_status='PAID' then now() else paid_at end where id=payment.id returning * into payment;
    if p_status='PAID' and booking.status='PENDING_PAYMENT' then
      select * into cafe from public.cafes where id=booking.cafe_id;
      update public.reservations set status=case when cafe.auto_confirm then 'CONFIRMED'::public.reservation_status else 'PENDING_CONFIRMATION'::public.reservation_status end,hold_expires_at=null where id=booking.id;
      insert into public.notifications(cafe_id,user_id,title,body,event_type,related_reservation_id)
      values(booking.cafe_id,booking.customer_id,'Pembayaran diterima','Pembayaran reservasi sudah diverifikasi.','PAYMENT_RECEIVED',booking.id);
      insert into public.notifications(cafe_id,user_id,title,body,event_type,related_reservation_id)
      select booking.cafe_id,m.user_id,'Pembayaran reservasi diterima','Pembayaran pelanggan sudah diverifikasi.','PAYMENT_RECEIVED',booking.id from public.cafe_memberships m where m.cafe_id=booking.cafe_id and m.role in ('ADMIN','STAFF');
    elsif p_status='EXPIRED' and booking.status='PENDING_PAYMENT' then
      update public.reservations set status='EXPIRED',hold_expires_at=null where id=booking.id;
    end if;
  end if;
  return payment;
end $$;
revoke all on function public.process_midtrans_event(uuid,text,jsonb,public.payment_status) from public,anon,authenticated;
grant execute on function public.process_midtrans_event(uuid,text,jsonb,public.payment_status) to service_role;
