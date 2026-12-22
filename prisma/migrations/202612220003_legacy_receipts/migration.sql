CREATE TABLE legacy_import_receipts (
 id UUID PRIMARY KEY,
 owner_id UUID NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,
 namespace TEXT NOT NULL,
 record_key TEXT NOT NULL,
 payload JSONB NOT NULL,
 created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX legacy_import_receipts_owner_id_namespace_record_key_key ON legacy_import_receipts(owner_id,namespace,record_key);
