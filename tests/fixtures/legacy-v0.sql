-- Synthetic version-zero workspace; contains no farmer data or credentials.
CREATE TABLE workspaces(id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE);
CREATE TABLE fields(id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL UNIQUE REFERENCES workspaces(id), data TEXT NOT NULL);
CREATE TABLE observations(id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES workspaces(id), note TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE observation_photos(observation_id TEXT PRIMARY KEY REFERENCES observations(id), workspace_id TEXT NOT NULL REFERENCES workspaces(id), description TEXT NOT NULL, image BLOB NOT NULL, created_at TEXT NOT NULL);
INSERT INTO workspaces VALUES ('owner-a', 'synthetic-token-a'), ('owner-b', 'synthetic-token-b');
INSERT INTO fields VALUES ('field-a', 'owner-a', '{"name":"North field","crop":"Wheat","stage":"Tillering","sowingDate":"2026-11-01"}');
INSERT INTO fields VALUES ('field-b', 'owner-b', '{"name":"दक्षिण खेत","crop":"Wheat","stage":"Seedling","sowingDate":"2026-11-15"}');
INSERT INTO observations VALUES ('visit-a', 'owner-a', 'Leaves yellow along the north edge.', '2026-12-20T07:00:00Z');
INSERT INTO observations VALUES ('visit-b', 'owner-b', 'पत्तियों को फिर से देखें।', '2026-12-21T07:30:00Z');
INSERT INTO observation_photos VALUES ('visit-a', 'owner-a', 'Synthetic binary preservation fixture, not a display image', X'00010203FF', '2026-12-20T07:00:00Z');
