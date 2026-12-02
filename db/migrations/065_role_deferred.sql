-- Deferred items from the role-by-role test run.

-- Nurse shift handover: the outgoing nurse writes one per patient (admission) or per ward; the next shift acknowledges it.
create table if not exists nursing_handovers(id uuid primary key default gen_random_uuid(),hospital_id uuid not null references hospitals(id) on delete cascade,ward text not null,admission_id uuid references admissions(id) on delete cascade,shift text not null check(shift in ('morning','evening','night')),summary text not null,pending text,written_by uuid not null references users(id),written_at timestamptz not null default now(),ack_by uuid references users(id),ack_at timestamptz,ack_note text);
create index if not exists idx_handover_open on nursing_handovers(hospital_id,ward,written_at desc);

-- Pharmacy: generic name for substitutes, and over-the-counter sales to walk-in customers.
alter table medicines add column if not exists generic_name text;
create table if not exists otc_sales(id uuid primary key default gen_random_uuid(),hospital_id uuid not null references hospitals(id) on delete cascade,sale_no text not null,customer_name text not null,customer_mobile text,buyer_gstin text,items jsonb not null,taxable numeric(12,2) not null,cgst numeric(12,2) not null default 0,sgst numeric(12,2) not null default 0,total numeric(12,2) not null check(total>0),payment_mode text not null check(payment_mode in ('cash','upi','card','netbanking','other')),reference text,sold_by uuid not null references users(id),created_at timestamptz not null default now(),unique(hospital_id,sale_no));
create index if not exists idx_otc_hosp on otc_sales(hospital_id,created_at desc);
