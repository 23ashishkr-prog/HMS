-- Fixes from the role-by-role test run, part 2.

-- Lab: structured results, sample identity, critical alert, verify step, amendments.
alter table service_catalog add column if not exists lab_params jsonb;
alter table diagnostic_orders add column if not exists sample_no text;
alter table diagnostic_orders add column if not exists specimen text;
alter table diagnostic_orders add column if not exists collected_by uuid references users(id);
alter table diagnostic_orders add column if not exists verified_by uuid references users(id);
alter table diagnostic_orders add column if not exists verified_at timestamptz;
alter table diagnostic_orders add column if not exists critical boolean not null default false;
alter table diagnostic_orders add column if not exists critical_notified_at timestamptz;
alter table diagnostic_orders add column if not exists critical_ack_by uuid references users(id);
alter table diagnostic_orders add column if not exists critical_ack_at timestamptz;
alter table diagnostic_orders add column if not exists amended_at timestamptz;
-- Results entered before this release were already shown to patients: treat them as verified.
update diagnostic_orders set verified_at=resulted_at,verified_by=resulted_by where status='completed' and verified_at is null;
create unique index if not exists uq_orders_sample_no on diagnostic_orders(hospital_id,sample_no) where sample_no is not null;
create table if not exists lab_result_values(id uuid primary key default gen_random_uuid(),hospital_id uuid not null references hospitals(id) on delete cascade,order_id uuid not null references diagnostic_orders(id) on delete cascade,k text not null,name text not null,value numeric not null,unit text,ref_low numeric,ref_high numeric,flag text not null check(flag in ('normal','low','high','critical_low','critical_high')),created_at timestamptz not null default now(),unique(order_id,k));
create table if not exists lab_result_amendments(id uuid primary key default gen_random_uuid(),hospital_id uuid not null references hospitals(id) on delete cascade,order_id uuid not null references diagnostic_orders(id) on delete cascade,old_text text,old_values jsonb not null default '[]',new_text text,reason text not null,amended_by uuid not null references users(id),amended_at timestamptz not null default now());
create index if not exists idx_lab_amend_order on lab_result_amendments(order_id,amended_at);

-- Pharmacy: batch on each dispensed line, partial dispense, returns and write-offs, ward (IPD) issues.
alter table dispensed_items add column if not exists batches jsonb not null default '[]';
alter table dispensed_items add column if not exists returned_qty int not null default 0;
alter table dispensed_items alter column prescription_id drop not null;
alter table dispensed_items add column if not exists ipd_order_id uuid references ipd_med_orders(id) on delete set null;
alter table dispensed_items add column if not exists admission_id uuid references admissions(id) on delete set null;
create index if not exists idx_dispensed_ipd on dispensed_items(ipd_order_id) where ipd_order_id is not null;
create table if not exists pharmacy_returns(id uuid primary key default gen_random_uuid(),hospital_id uuid not null references hospitals(id) on delete cascade,kind text not null check(kind in ('patient','expired','damaged','supplier')),dispensed_item_id uuid references dispensed_items(id) on delete set null,medicine_id uuid not null references medicines(id) on delete cascade,quantity int not null check(quantity>0),batches jsonb not null default '[]',reason text not null,credit numeric(12,2) not null default 0,refund_id uuid,supplier_id uuid,created_by uuid not null references users(id),created_at timestamptz not null default now());
create index if not exists idx_pharmacy_returns on pharmacy_returns(hospital_id,created_at);

-- Billing: refunds (money given back), kept apart from payments so receipts and day-end show both.
create table if not exists refunds(id uuid primary key default gen_random_uuid(),hospital_id uuid not null references hospitals(id) on delete cascade,invoice_id uuid not null references invoices(id) on delete cascade,amount numeric(12,2) not null check(amount>0),mode text not null check(mode in ('cash','upi','card','netbanking','insurance','other')),reason text not null,reference text,refunded_by uuid not null references users(id),refunded_at timestamptz not null default now());
create index if not exists idx_refunds_inv on refunds(invoice_id);
create index if not exists idx_refunds_hosp on refunds(hospital_id,refunded_at);

-- Nursing: the nurse's OPD note has its own field (it used to overwrite the doctor's examination).
alter table encounters add column if not exists nursing_note text;
-- Bed-day lines are health-care services (SAC 9993, exempt).
update invoice_items set hsn_sac='9993',gst_rate=coalesce(gst_rate,0) where source_type='bed' and hsn_sac is null;
alter table invoices add column if not exists discount_reason text;

-- Admin: block reuse of the last three passwords.
alter table users add column if not exists password_history text[];
