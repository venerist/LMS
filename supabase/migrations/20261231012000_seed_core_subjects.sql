-- Idempotent seed for core CAT assessment subjects (TWK / TIU / TKP).
-- Safe to run on existing databases: does NOT modify, overwrite, or delete existing data.
-- Mapping used by CSV Question Import:
--   TWK -> GENERAL
--   TIU -> LOGIC
--   TKP -> PRACTICAL

insert into public.subjects (code, name)
values
  ('GENERAL', 'Tes Wawasan Kebangsaan (TWK)'),
  ('LOGIC', 'Tes Intelegensia Umum (TIU)'),
  ('PRACTICAL', 'Tes Karakteristik Pribadi (TKP)')
on conflict (code) do nothing;
