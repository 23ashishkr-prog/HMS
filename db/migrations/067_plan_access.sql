-- Plan-based access: Clinic gets Bills; the hospital plans get the new hospital-only areas
-- (emergency, discharge clearance, reports, AI agents, staff roster, ABDM admin, advanced staff access), so nothing changes for them.
update plans set modules=array(select distinct unnest(modules||array['billing']::text[])) where code='clinic';
update plans set modules=array(select distinct unnest(modules||array['emergency','clearance','reports','agents','roster','abdm','access']::text[])) where code<>'clinic';

-- Custom roles: an admin-named role built on a staff role. The base role decides what the person can do on the
-- server; the custom role's own menu access (role_access rows with role 'custom:<id>') sits on top of the base role's.
create table if not exists custom_roles(
 id uuid primary key default gen_random_uuid(),
 hospital_id uuid not null references hospitals(id) on delete cascade,
 name text not null,
 base_role text not null,
 created_by uuid references users(id) on delete set null,
 created_at timestamptz not null default now());
create unique index if not exists custom_roles_name on custom_roles(hospital_id,lower(name));
alter table users add column if not exists custom_role_id uuid references custom_roles(id) on delete set null;
