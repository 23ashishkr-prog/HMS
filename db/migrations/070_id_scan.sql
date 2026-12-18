-- QR self-registration can read the patient's ID card. Only a count per hospital and mobile is kept (no photos, no ID numbers),
-- to stop the public form being used to run AI reads in bulk.
create table if not exists id_scan_log(id bigserial primary key,hospital_id uuid not null references hospitals(id) on delete cascade,mobile text not null,created_at timestamptz not null default now());
create index if not exists id_scan_log_recent on id_scan_log(hospital_id,created_at);
