ALTER TABLE plus_one_responses
  ADD COLUMN guest_first_name TEXT,
  ADD COLUMN guest_last_name TEXT;

ALTER TABLE additional_guest_responses
  ADD COLUMN guest_first_name TEXT,
  ADD COLUMN guest_last_name TEXT;
