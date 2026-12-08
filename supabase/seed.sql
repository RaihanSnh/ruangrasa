insert into public.cafes(id,slug,name,description,address,city,latitude,longitude,primary_color,secondary_color,is_active,is_public,reservation_duration_minutes,buffer_minutes,deposit_type,deposit_value,auto_confirm,approval_required,cancellation_policy)
values
('10000000-0000-4000-8000-000000000001','senja-senja','Senja & Senja','Kopi yang diracik perlahan, ruang yang selalu terasa dekat. Temukan sudut favoritmu di tengah kota.','Jl. Cikini Raya No. 42','Jakarta Pusat',-6.1932,106.8391,'#533b2f','#d6ae7b',true,true,120,15,'PER_GUEST',50000,false,true,'Pembatalan gratis hingga 6 jam sebelum waktu reservasi.'),
('10000000-0000-4000-8000-000000000002','ruang-pagi','Ruang Pagi','Tempat singgah untuk sarapan, bekerja, dan menghabiskan waktu lebih lama.','Jl. Taman Kemang No. 8','Jakarta Selatan',-6.2608,106.8131,'#405848','#c7d6b4',true,true,90,10,'NONE',0,true,false,'Mohon hubungi kafe untuk perubahan jadwal.')
on conflict(id) do update set name=excluded.name,description=excluded.description,address=excluded.address,city=excluded.city,primary_color=excluded.primary_color,secondary_color=excluded.secondary_color,is_active=true,is_public=true;

insert into public.cafe_floors(id,cafe_id,name,floor_number,description,accessibility) values
('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Lantai Dasar',0,'Ruang utama dengan cahaya alami.','Akses ramp tersedia'),
('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Lantai Atas',1,'Ruang tenang dan area privat.','Tangga saja'),
('20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002','Ground Floor',0,'Area utama dan teras.','Akses tanpa tangga')
on conflict(id) do update set name=excluded.name,accessibility=excluded.accessibility;

insert into public.rooms(id,cafe_id,floor_id,name,room_type,description,capacity,smoking_policy,rules,amenities) values
('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Ruang Dalam','INDOOR','AC, Wi-Fi, dan banyak stopkontak.',24,'NON_SMOKING',array['Tidak merokok','Batas reservasi 2 jam'],array['AC','Wi-Fi','Stopkontak','Kursi bayi']),
('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Teras Senja','OUTDOOR','Area terbuka yang teduh.',12,'NON_SMOKING',array['Area luar ruang'],array['Natural lighting','Wheelchair Accessible']),
('30000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','Ruang Ramu','PRIVATE','Ruang privat untuk acara kecil.',8,'NON_SMOKING',array['Minimal pemesanan 4 orang'],array['Private area','Projector','AC']),
('30000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003','Ruang Utama','INDOOR','Sarapan dan kopi sepanjang hari.',20,'NON_SMOKING',array['Tidak merokok'],array['AC','Wi-Fi','Kursi bayi']),
('30000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003','Teras Pagi','OUTDOOR','Teras cerah dengan tanaman hijau.',8,'NON_SMOKING',array['Area luar ruang'],array['Natural lighting'])
on conflict(id) do update set name=excluded.name,description=excluded.description,capacity=excluded.capacity,amenities=excluded.amenities;

insert into public.cafe_tables(id,cafe_id,room_id,label,capacity,status) values
('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','A1',4,'ACTIVE'),
('40000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','A2',4,'ACTIVE'),
('40000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','A3',2,'ACTIVE'),
('40000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','A4',6,'ACTIVE'),
('40000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002','B1',4,'ACTIVE'),
('40000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002','B2',4,'ACTIVE'),
('40000000-0000-4000-8000-000000000007','10000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000004','R1',4,'ACTIVE'),
('40000000-0000-4000-8000-000000000008','10000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000004','R2',4,'ACTIVE')
on conflict(id) do update set capacity=excluded.capacity,status=excluded.status;

insert into public.table_combination_groups(id,cafe_id,room_id,name) values
('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','Meja A1-A2-A3-A4'),
('50000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002','Meja Teras')
on conflict(id) do update set name=excluded.name;
insert into public.table_combination_group_members(cafe_id,group_id,table_id) values
('10000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001'),
('10000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002'),
('10000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000003'),
('10000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000004'),
('10000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000005'),
('10000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000006') on conflict do nothing;

insert into public.cafe_opening_hours(cafe_id,weekday,opens,closes,is_closed) values
('10000000-0000-4000-8000-000000000001',0,'09:00','22:00',false),('10000000-0000-4000-8000-000000000001',1,'09:00','22:00',false),('10000000-0000-4000-8000-000000000001',2,'09:00','22:00',false),('10000000-0000-4000-8000-000000000001',3,'09:00','22:00',false),('10000000-0000-4000-8000-000000000001',4,'09:00','22:00',false),('10000000-0000-4000-8000-000000000001',5,'09:00','23:00',false),('10000000-0000-4000-8000-000000000001',6,'09:00','23:00',false),
('10000000-0000-4000-8000-000000000002',0,'08:00','21:00',false),('10000000-0000-4000-8000-000000000002',1,'08:00','21:00',false),('10000000-0000-4000-8000-000000000002',2,'08:00','21:00',false),('10000000-0000-4000-8000-000000000002',3,'08:00','21:00',false),('10000000-0000-4000-8000-000000000002',4,'08:00','21:00',false),('10000000-0000-4000-8000-000000000002',5,'08:00','21:00',false),('10000000-0000-4000-8000-000000000002',6,'08:00','21:00',false)
on conflict(cafe_id,weekday) do update set opens=excluded.opens,closes=excluded.closes,is_closed=false;

insert into public.menu_categories(id,cafe_id,name,sort_order) values
('60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Kopi & Espresso',1),('60000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Dari Dapur',2),('60000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002','Sarapan',1),('60000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000002','Minuman',2)
on conflict(id) do update set name=excluded.name,sort_order=excluded.sort_order;
insert into public.menu_items(id,cafe_id,category_id,name,description,price,stock,is_available) values
('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','Es Kopi Senja','Kopi susu gula aren, house blend.',32000,null,true),
('70000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','Filter Nusantara','Single origin pilihan hari ini.',35000,null,true),
('70000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','Roti Bakar Pandan','Roti panggang, kaya pandan buatan sendiri.',28000,30,true),
('70000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000003','Nasi Mentai Pagi','Sarapan hangat dengan salmon mentai.',58000,20,true),
('70000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000004','Kopi Susu Oat','Double espresso dan oat milk.',36000,null,true)
on conflict(id) do update set name=excluded.name,description=excluded.description,price=excluded.price,is_available=true;
insert into public.loyalty_programs(cafe_id,is_active,points_per_currency,minimum_spend,redemption_value,max_redemption) values
('10000000-0000-4000-8000-000000000001',true,0.01,50000,1000,50000),('10000000-0000-4000-8000-000000000002',false,0,0,1000,0)
on conflict(cafe_id) do update set is_active=excluded.is_active,points_per_currency=excluded.points_per_currency,minimum_spend=excluded.minimum_spend;
