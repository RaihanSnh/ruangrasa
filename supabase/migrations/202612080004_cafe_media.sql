insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('cafe-media','cafe-media',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists cafe_media_public_read on storage.objects;
create policy cafe_media_public_read on storage.objects for select to public
using(bucket_id='cafe-media');

drop policy if exists cafe_media_admin_insert on storage.objects;
create policy cafe_media_admin_insert on storage.objects for insert to authenticated
with check(bucket_id='cafe-media' and exists(
 select 1 from public.cafe_memberships m
 where m.cafe_id::text=split_part(name,'/',1) and m.user_id=auth.uid() and m.role='ADMIN'
));

drop policy if exists cafe_media_admin_update on storage.objects;
create policy cafe_media_admin_update on storage.objects for update to authenticated
using(bucket_id='cafe-media' and exists(
 select 1 from public.cafe_memberships m
 where m.cafe_id::text=split_part(name,'/',1) and m.user_id=auth.uid() and m.role='ADMIN'
)) with check(bucket_id='cafe-media' and exists(
 select 1 from public.cafe_memberships m
 where m.cafe_id::text=split_part(name,'/',1) and m.user_id=auth.uid() and m.role='ADMIN'
));

drop policy if exists cafe_media_admin_delete on storage.objects;
create policy cafe_media_admin_delete on storage.objects for delete to authenticated
using(bucket_id='cafe-media' and exists(
 select 1 from public.cafe_memberships m
 where m.cafe_id::text=split_part(name,'/',1) and m.user_id=auth.uid() and m.role='ADMIN'
));
