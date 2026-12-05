-- Hospital country: sets currency, number/date format, tax wording (GSTIN / TRN / EIN), phone code and whether
-- India-only features (GST returns, ABDM, PM-JAY, Aadhaar, Indian languages) are shown. Existing hospitals are India.
alter table hospitals add column if not exists country text not null default 'IN';
