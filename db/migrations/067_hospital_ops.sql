-- Hospital operations: accounts (expenses, ledger, P&L, revenue), referrals, equipment maintenance,
-- support services (laundry, diet, housekeeping, CSSD), general store inventory and radiology rooms.
-- All tables are tenant-scoped by hospital_id. Nothing is seeded.

-- Accounts ----------------------------------------------------------------------------------------
create table if not exists expenses(id uuid primary key default gen_random_uuid(),hospital_id uuid not null references hospitals(id) on delete cascade,
 expense_no text not null,spent_on date not null,category text not null,description text not null,vendor text,
 amount numeric(12,2) not null check(amount>0),gst_amount numeric(12,2) not null default 0 check(gst_amount>=0),
 mode text not null check(mode in ('cash','upi','card','netbanking','cheque','other')),reference text,
 source_type text not null default 'manual' check(source_type in ('manual','equipment','store')),source_id uuid,
 created_by uuid references users(id) on delete set null,created_at timestamptz not null default now(),
 cancelled_at timestamptz,cancelled_by uuid references users(id) on delete set null,cancel_reason text,
 unique(hospital_id,expense_no));
create index if not exists idx_expenses_day on expenses(hospital_id,spent_on desc);

-- Referrals ---------------------------------------------------------------------------------------
create table if not exists referrers(id uuid primary key default gen_random_uuid(),hospital_id uuid not null references hospitals(id) on delete cascade,
 name text not null,kind text not null default 'doctor' check(kind in ('doctor','clinic','hospital','lab','camp','other')),
 specialty text,organisation text,phone text,email text,city text,active boolean not null default true,
 created_at timestamptz not null default now());
create unique index if not exists uq_referrer_name on referrers(hospital_id,lower(name),coalesce(phone,''));
create table if not exists referrals(id uuid primary key default gen_random_uuid(),hospital_id uuid not null references hospitals(id) on delete cascade,
 direction text not null check(direction in ('in','out')),patient_id uuid not null references patients(id) on delete cascade,
 referrer_id uuid references referrers(id) on delete set null,referred_on date not null,
 to_name text,to_specialty text,to_facility text,reason text,notes text,
 status text not null default 'open' check(status in ('open','seen','closed')),
 created_by uuid references users(id) on delete set null,created_at timestamptz not null default now(),
 check(direction='out' or referrer_id is not null),check(direction='in' or to_name is not null));
create index if not exists idx_referrals_day on referrals(hospital_id,referred_on desc);
create index if not exists idx_referrals_referrer on referrals(hospital_id,referrer_id);

-- Equipment maintenance ---------------------------------------------------------------------------
create table if not exists equipment(id uuid primary key default gen_random_uuid(),hospital_id uuid not null references hospitals(id) on delete cascade,
 asset_tag text not null,name text not null,category text,department text,location text,make text,model text,serial_no text,
 vendor text,vendor_phone text,purchase_date date,purchase_cost numeric(12,2),warranty_until date,amc_until date,
 pm_interval_days int check(pm_interval_days is null or pm_interval_days>0),calibration_interval_days int check(calibration_interval_days is null or calibration_interval_days>0),
 last_pm_on date,last_calibrated_on date,
 status text not null default 'in_service' check(status in ('in_service','under_repair','out_of_service','retired')),
 notes text,created_at timestamptz not null default now(),unique(hospital_id,asset_tag));
create table if not exists equipment_jobs(id uuid primary key default gen_random_uuid(),hospital_id uuid not null references hospitals(id) on delete cascade,
 equipment_id uuid not null references equipment(id) on delete cascade,job_no text not null,
 kind text not null check(kind in ('preventive','breakdown','calibration','inspection')),
 status text not null default 'open' check(status in ('open','in_progress','done','cancelled')),
 problem text,reported_by uuid references users(id) on delete set null,reported_at timestamptz not null default now(),
 done_on date,done_by text,work_done text,cost numeric(12,2) check(cost is null or cost>=0),expense_id uuid references expenses(id) on delete set null,
 closed_by uuid references users(id) on delete set null,unique(hospital_id,job_no));
create index if not exists idx_equipment_jobs on equipment_jobs(hospital_id,status,reported_at desc);

-- Support services --------------------------------------------------------------------------------
create table if not exists laundry_batches(id uuid primary key default gen_random_uuid(),hospital_id uuid not null references hospitals(id) on delete cascade,
 batch_no text not null,department text not null,items jsonb not null,returned_items jsonb,
 status text not null default 'sent' check(status in ('sent','partial','returned')),
 sent_by uuid references users(id) on delete set null,sent_at timestamptz not null default now(),
 returned_by uuid references users(id) on delete set null,returned_at timestamptz,notes text,unique(hospital_id,batch_no));
create table if not exists diet_orders(id uuid primary key default gen_random_uuid(),hospital_id uuid not null references hospitals(id) on delete cascade,
 admission_id uuid not null references admissions(id) on delete cascade,patient_id uuid not null references patients(id) on delete cascade,
 diet text not null,meals text[] not null default array['breakfast','lunch','dinner'],instructions text,
 active boolean not null default true,ordered_by uuid references users(id) on delete set null,created_at timestamptz not null default now(),
 stopped_at timestamptz,stopped_by uuid references users(id) on delete set null);
create unique index if not exists uq_diet_active on diet_orders(admission_id) where active;
create table if not exists housekeeping_tasks(id uuid primary key default gen_random_uuid(),hospital_id uuid not null references hospitals(id) on delete cascade,
 area text not null,bed_id uuid references beds(id) on delete set null,
 kind text not null default 'routine' check(kind in ('routine','discharge','spill','deep','other')),
 priority text not null default 'normal' check(priority in ('normal','urgent')),
 status text not null default 'pending' check(status in ('pending','in_progress','done')),
 assigned_to text,notes text,source_id uuid,created_by uuid references users(id) on delete set null,created_at timestamptz not null default now(),
 done_at timestamptz,done_by uuid references users(id) on delete set null);
create index if not exists idx_housekeeping_open on housekeeping_tasks(hospital_id,status,created_at desc);
create unique index if not exists uq_housekeeping_source on housekeeping_tasks(hospital_id,source_id) where source_id is not null;
create table if not exists cssd_sets(id uuid primary key default gen_random_uuid(),hospital_id uuid not null references hospitals(id) on delete cascade,
 code text not null,name text not null,department text,contents text,shelf_life_days int not null default 30 check(shelf_life_days>0),
 active boolean not null default true,created_at timestamptz not null default now(),unique(hospital_id,code));
create table if not exists cssd_cycles(id uuid primary key default gen_random_uuid(),hospital_id uuid not null references hospitals(id) on delete cascade,
 cycle_no text not null,set_id uuid not null references cssd_sets(id) on delete cascade,
 method text not null check(method in ('steam','eto','plasma','dry_heat','chemical')),load_no text,
 indicator_passed boolean not null,sterilized_at timestamptz not null default now(),sterilized_by uuid references users(id) on delete set null,expires_on date not null,
 status text not null check(status in ('sterile','failed','issued','returned')),
 issued_to text,issued_at timestamptz,issued_by uuid references users(id) on delete set null,returned_at timestamptz,notes text,unique(hospital_id,cycle_no));
create index if not exists idx_cssd_cycles on cssd_cycles(hospital_id,status,expires_on);

-- General store inventory -------------------------------------------------------------------------
create table if not exists store_items(id uuid primary key default gen_random_uuid(),hospital_id uuid not null references hospitals(id) on delete cascade,
 code text,name text not null,category text not null default 'consumable',unit text not null default 'pcs',
 reorder_level numeric(12,2) not null default 0 check(reorder_level>=0),location text,active boolean not null default true,
 created_at timestamptz not null default now());
create unique index if not exists uq_store_item_name on store_items(hospital_id,lower(name));
create table if not exists store_moves(id uuid primary key default gen_random_uuid(),hospital_id uuid not null references hospitals(id) on delete cascade,
 item_id uuid not null references store_items(id) on delete cascade,
 kind text not null check(kind in ('receive','issue','return','adjust')),qty numeric(12,2) not null check(qty<>0),
 unit_cost numeric(12,2) check(unit_cost is null or unit_cost>=0),department text,supplier_id uuid references suppliers(id) on delete set null,
 batch_no text,expiry_date date,reference text,note text,expense_id uuid references expenses(id) on delete set null,
 created_by uuid references users(id) on delete set null,created_at timestamptz not null default now());
create index if not exists idx_store_moves on store_moves(hospital_id,item_id,created_at desc);

-- Radiology rooms (one machine per room) for slot booking -----------------------------------------
create table if not exists radiology_rooms(id uuid primary key default gen_random_uuid(),hospital_id uuid not null references hospitals(id) on delete cascade,
 name text not null,modality text not null check(modality in ('xray','ct','mri','usg','mammo','fluoro','dexa','cardio')),
 opens time not null default '09:00',closes time not null default '17:00',slot_minutes int not null default 15 check(slot_minutes between 5 and 240),
 days int[] not null default array[1,2,3,4,5,6],active boolean not null default true,created_at timestamptz not null default now(),
 check(closes>opens),unique(hospital_id,name));
create index if not exists idx_radiology_room_slot on radiology_studies(hospital_id,room,scheduled_at) where scheduled_at is not null;

-- Hospital plans unlock the new modules; Clinic does not. Existing hospitals keep their plan.
update plans set modules=modules||array(select m from unnest(array['accounts','referrals','equipment','support','store','reports']) m where m<>all(modules))
 where code in ('basic','ai_engage','engage','engage_support');
