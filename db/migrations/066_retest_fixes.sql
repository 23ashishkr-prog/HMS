-- Re-test fixes: remember which prescribed medicine a substituted stock item was given for,
-- so the prescription is not left "partially dispensed" after a recorded substitution.
alter table dispensed_items add column if not exists prescribed_for text;
