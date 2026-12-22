CREATE TABLE sync_state (
  owner_id UUID PRIMARY KEY REFERENCES "User"(id) ON DELETE CASCADE,
  sequence BIGINT NOT NULL DEFAULT 0,
  epoch UUID NOT NULL DEFAULT gen_random_uuid()
);
CREATE TABLE sync_changes (
  owner_id UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  sequence BIGINT NOT NULL,
  entity VARCHAR(32) NOT NULL,
  record_id UUID NOT NULL,
  record JSONB NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(owner_id, sequence)
);
CREATE INDEX sync_changes_record_idx ON sync_changes(owner_id, entity, record_id);
CREATE TABLE sync_receipts (
  owner_id UUID NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  operation_id UUID NOT NULL,
  fingerprint VARCHAR(64) NOT NULL,
  result JSONB NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(owner_id, operation_id)
);

CREATE OR REPLACE FUNCTION sync_append_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  old_owner UUID;
  owner UUID;
  snapshot JSONB;
  ent TEXT := TG_ARGV[0];
BEGIN
  IF TG_OP = 'UPDATE' THEN old_owner := OLD.owner_id; END IF;
  owner := NEW.owner_id;
  snapshot := to_jsonb(NEW);
  INSERT INTO sync_state(owner_id, sequence) VALUES(owner, 1)
    ON CONFLICT(owner_id) DO UPDATE SET sequence = sync_state.sequence + 1;
  INSERT INTO sync_changes(owner_id, sequence, entity, record_id, record)
    SELECT owner, sequence, ent, NEW.id, snapshot FROM sync_state WHERE owner_id=owner;
  IF old_owner IS NOT NULL AND old_owner <> owner THEN
    INSERT INTO sync_state(owner_id, sequence) VALUES(old_owner, 1)
      ON CONFLICT(owner_id) DO UPDATE SET sequence = sync_state.sequence + 1;
    INSERT INTO sync_changes(owner_id, sequence, entity, record_id, record)
      SELECT old_owner, sequence, ent, OLD.id, to_jsonb(OLD) || jsonb_build_object('deleted_at', CURRENT_TIMESTAMP) FROM sync_state WHERE owner_id=old_owner;
  END IF;
  RETURN NEW;
END $$;

DO $$ DECLARE t TEXT; BEGIN
 FOREACH t IN ARRAY ARRAY['fields','seasons','observations','concerns','tasks','timeline_entries','media_assets'] LOOP
   EXECUTE format('CREATE TRIGGER sync_changefeed AFTER INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION sync_append_change(%L)', t,
     CASE t WHEN 'timeline_entries' THEN 'timelineEntry' WHEN 'media_assets' THEN 'mediaAsset' ELSE rtrim(t, 's') END);
 END LOOP;
END $$;

-- Seed a full initial snapshot for existing owners and rows; the counter upsert
-- serializes each owner's initial rows with concurrent writes.
DO $$ DECLARE t TEXT; ent TEXT; r RECORD; BEGIN
 FOREACH t IN ARRAY ARRAY['fields','seasons','observations','concerns','tasks','timeline_entries','media_assets'] LOOP
   ent := CASE t WHEN 'timeline_entries' THEN 'timelineEntry' WHEN 'media_assets' THEN 'mediaAsset' ELSE rtrim(t, 's') END;
   FOR r IN EXECUTE format('SELECT owner_id,id,to_jsonb(x) AS body FROM %I x', t) LOOP
     INSERT INTO sync_state(owner_id,sequence) VALUES(r.owner_id,1)
       ON CONFLICT(owner_id) DO UPDATE SET sequence=sync_state.sequence+1;
     INSERT INTO sync_changes(owner_id,sequence,entity,record_id,record)
       SELECT r.owner_id,sequence,ent,r.id,r.body FROM sync_state WHERE owner_id=r.owner_id;
   END LOOP;
 END LOOP;
END $$;
