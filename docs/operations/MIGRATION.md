# Legacy workspace migration

The importer reads the legacy SQLite file in read-only mode, including when applying an import. It does not delete, rewrite, or move the source. Keep a separate backup before migration so the original records remain recoverable.

## Dry run

First identify the legacy workspace ID from the `workspaces` table, then run the importer without `--apply`:

```sh
npm run import:legacy -- --source ./instance/field-workspace.sqlite3 --workspace LEGACY_WORKSPACE_ID --owner OWNER_UUID
```

The default mode reports what it can import without writing records. Review the reported counts and any warnings before applying. Use the same workspace and owner values for retries; the importer uses a stable mapping so a repeat import should not create duplicates.

## Apply with a backup

Applying requires an explicit backup path:

```sh
npm run import:legacy -- --source ./instance/field-workspace.sqlite3 --workspace LEGACY_WORKSPACE_ID --owner OWNER_UUID --apply --backup ./backups/field-workspace-before-import.sqlite3
```

The backup is made with SQLite's backup API and the source remains untouched. Store the backup securely because it contains private field notes and photos. Do not place it in a public web directory or commit it to Git.

## Rollback

The importer does not provide an automatic database rollback. Before applying, record the target database backup procedure for the environment. If the import must be undone, restore that pre-import target database backup using the normal database restore process, then rerun the import after correcting the issue. Keep the SQLite source and its backup intact. For object storage, remove only objects created by the failed import, using the import's recorded owner/path mapping; do not delete a shared bucket or prefix wholesale.

Verify the database and object-storage restore procedures in the deployment environment before relying on them. Importing media can leave uploaded objects if a later database step fails; clean those objects by their exact import mapping.

## Local database backup and restore check

Stop application writes before a real import and back up PostgreSQL **and** the object-storage volume. A database dump alone does not contain images. Do not remove the legacy SQLite file after importing.

For the Compose development database, a PostgreSQL backup can be created outside the repository:

```sh
docker compose exec -T postgres pg_dump -U crop_advisory -d crop_advisory -Fc > /PRIVATE_BACKUP_DIRECTORY/postgres-before.dump
```

Use `pg_restore --exit-on-error` into a separately created empty database to check a backup before relying on it. For an actual rollback, stop writes, restore the pre-import database and its matching object-store snapshot, then point the app at the restored database. Never drop or overwrite the active database as a test. Capture/restore the `rustfs_data` named volume while storage is stopped, using the host's volume snapshot procedure; review permissions and restore consistency before using it for real records.

Local verification used two disposable databases: all migrations were applied from empty, integration tests passed, deterministic seed records were created, a custom-format dump was restored into a second empty database, and migration/field counts matched. This checks PostgreSQL recovery, not a complete object-volume disaster recovery drill.

## Mapping and repeat behavior

Import IDs are deterministic for the destination owner, source workspace, record kind and legacy ID. Original field/season/visit/task JSON is retained in private import receipts; applied records are skipped on retries, so an edited destination record is not overwritten. The current legacy field's `seasonId` identifies its active season; other seasons become read-only historical seasons. An archived legacy field remains archived. Malformed or cross-field references fail rather than attaching records elsewhere.

Photos are re-decoded for display. Their exact originals are also kept privately; each photo receipt records its archive key, status and SHA-256 checksum. An invalid image is archived and reported, never silently treated as a valid display photo. Failed ordinary transactions attempt to remove newly uploaded objects. A process crash can still leave orphan objects: reconcile exact keys against committed receipts before removing them; do not delete an owner prefix wholesale. Original archives are deliberately excluded from routine expired-upload cleanup.

Account guest import and SQLite migration are separate operations. Guest import requires a signed-in account plus that browser's unexpired guest cookie and an explicit confirmation. It transfers the current new-stack records atomically; it does not read SQLite or infer which old workspace belongs to an email address.
