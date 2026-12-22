ALTER TABLE timeline_entries ADD COLUMN version INTEGER NOT NULL DEFAULT 1,
 ADD COLUMN updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 ADD COLUMN deleted_at TIMESTAMP(3);
ALTER TABLE timeline_entries ADD CONSTRAINT timeline_positive_version CHECK (version > 0);
