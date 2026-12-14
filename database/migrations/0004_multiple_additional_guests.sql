ALTER TABLE invitees
  ADD COLUMN additional_guest_count INTEGER NOT NULL DEFAULT 0;

UPDATE invitees
SET additional_guest_count = 1
WHERE plus_one_allowed;

ALTER TABLE invitees
  ADD CONSTRAINT invitees_additional_guest_count_check
  CHECK (additional_guest_count BETWEEN 0 AND 7);

CREATE TABLE additional_guest_responses (
  submission_id UUID NOT NULL REFERENCES rsvp_submissions(id) ON DELETE CASCADE,
  granted_to_invitee_id TEXT NOT NULL REFERENCES invitees(id) ON DELETE CASCADE,
  guest_number INTEGER NOT NULL CHECK (guest_number BETWEEN 2 AND 7),
  guest_name TEXT,
  status TEXT NOT NULL CHECK (status IN ('attending', 'declining', 'undecided')),
  PRIMARY KEY (submission_id, granted_to_invitee_id, guest_number)
);
