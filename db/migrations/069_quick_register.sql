-- QR self-registration: patients scan the reception QR, fill a short form and get a token.
-- The reason for the visit travels with the token so the nurse and doctor see it without re-typing.
alter table doctor_queue add column if not exists visit_reason text;
alter table doctor_queue add column if not exists self_registered boolean not null default false;
