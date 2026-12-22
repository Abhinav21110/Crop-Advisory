ALTER TABLE fields ADD COLUMN archived BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE seasons ADD COLUMN stage_override VARCHAR(100), ADD COLUMN reflection VARCHAR(2000), ADD COLUMN yield_kg DECIMAL(14,3);
ALTER TABLE seasons ADD CONSTRAINT season_yield_nonnegative CHECK (yield_kg IS NULL OR yield_kg >= 0);
ALTER TABLE observations ADD COLUMN concern_id UUID, ADD COLUMN photo_pending BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE observations ADD CONSTRAINT observation_owned_concern FOREIGN KEY (owner_id,field_id,concern_id) REFERENCES concerns(owner_id,field_id,id);
ALTER TABLE concerns ADD COLUMN treatment_note VARCHAR(2000);
ALTER TABLE tasks ADD COLUMN recurrence_days INTEGER, ADD COLUMN predecessor_id UUID UNIQUE REFERENCES tasks(id), ADD COLUMN checkup VARCHAR(8), ADD COLUMN completion_note VARCHAR(2000);
ALTER TABLE tasks ADD CONSTRAINT task_recurrence_range CHECK (recurrence_days IS NULL OR recurrence_days BETWEEN 1 AND 365);
ALTER TABLE tasks ADD CONSTRAINT task_checkup CHECK (checkup IS NULL OR checkup IN ('better','same','worse'));
