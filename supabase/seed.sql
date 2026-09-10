-- Optional seed data. For v1.2, run after setup_v1.2.sql (or after all migrations).
-- These rows do not require Auth users and are intended only for a demo database.

insert into public.suppliers(name,contact_person,phone,email,lead_time_days,notes) values
('Manila Textile Depot','Elise Ramos','+63 2 8123 4420','sales@manilatextile.demo',3,'Cotton, lining and interfacing'),
('Pacific Wool & Co.','Marco Uy','+63 917 221 1055','hello@pacificwool.demo',5,'Wool and suit fabrics'),
('TrimWorks PH','Ana Cruz','+63 998 400 0182','orders@trimworks.demo',2,'Buttons, zippers and thread')
on conflict do nothing;

insert into public.inventory_items(sku,name,category,unit,reorder_level,default_cost) values
('FAB-COT-WHT','Premium Cotton — White','Fabric','m',25,220),
('FAB-WOOL-NVY','Wool Blend — Navy','Fabric','m',20,490),
('BTN-PEARL-10','Pearl Button 10mm','Buttons','pcs',150,6),
('THR-POLY-BLK','Poly Thread — Black','Thread','spools',12,85)
on conflict (sku) do nothing;

insert into public.inventory_transactions(inventory_item_id, transaction_type, quantity, reference, notes)
select id,'opening',case sku when 'FAB-COT-WHT' then 86.4 when 'FAB-WOOL-NVY' then 18.5 when 'BTN-PEARL-10' then 440 else 31 end,'SEED','Opening demo stock'
from public.inventory_items i
where not exists (select 1 from public.inventory_transactions t where t.inventory_item_id=i.id and t.reference='SEED');

insert into public.designs(name,category,description,base_price,fabric,is_published) values
('Classic Oxford','Dress Shirt','Structured collar and balanced everyday silhouette.',1850,'Premium cotton',true),
('Modern Polo','Polo','Refined casual polo with a trimmer torso.',1390,'Cotton piqué',true),
('Studio Blazer','Blazer','Single-breasted modern tailored blazer.',4290,'Wool blend',true);

insert into public.customers(full_name,phone,email)
select 'Juan Dela Cruz','+63 917 555 0142','juan@example.demo'
where not exists (select 1 from public.customers where email='juan@example.demo');

insert into public.orders(order_number,customer_id,status,due_date,subtotal,discount,notes,preferred_payment_method)
select 'ORD-2026-0018',c.id,'sewing','2026-09-15',1850,0,'Seeded demo order','shop'
from public.customers c
where c.email='juan@example.demo'
on conflict (order_number) do nothing;

insert into public.order_items(order_id,garment_type,selected_size,quantity,unit_price,instructions)
select o.id,'Dress Shirt','L',1,1850,'Classic Oxford demo order'
from public.orders o
where o.order_number='ORD-2026-0018'
and not exists (select 1 from public.order_items oi where oi.order_id=o.id);
