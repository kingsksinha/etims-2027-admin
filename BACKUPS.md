# Conference data backups

The admin repository's GitHub Actions workflow runs daily at 02:47 IST (21:17 UTC) on the default branch. It also supports manual runs. The workflow requires Actions and three repository secrets.

- KV_REST_API_URL is the shared Upstash REST endpoint.
- KV_REST_API_READ_ONLY_TOKEN is a read-only token for that database.
- ETIMS_BACKUP_KEY is an independent 32-byte random key encoded as 64 hexadecimal characters. Keep an offline copy in a password manager. Retain previous keys when rotating.

The workflow saves AES-256-GCM encrypted archives as Actions artifacts for 30 days. Limit workflow edit access and review failed runs. Manually run and verify one snapshot before rollout. A concurrent change to the collections cancels the snapshot. Retry when writes have settled. A missing referenced file fails the job but preserves the encrypted partial snapshot for investigation.

## Coverage and recovery

These snapshots contain the delegate and manuscript arrays, site configuration and referenced photos, payment proofs and papers. Inline photos are retained inside the records. They exclude OTPs, sessions, faculty accounts, logs and unreferenced files. Use provider backups for full database recovery.

With the matching ETIMS_BACKUP_KEY in a trusted environment, run the following from the admin repository with Node 22 or newer.

    node scripts/backup.mjs verify /secure/path/etims.enc
    node scripts/backup.mjs extract /secure/path/etims.enc

Extraction creates a sensitive .private.json file beside the archive. Use an access-controlled folder outside source control. The values object maps Redis keys to their original string contents. A null indicates a missing key. Neither command writes to Redis. Rehearse recovery in a separate staging database, saving each non-null string without another layer of JSON encoding. Compare record counts and test a pass, payment proof and manuscript before any production recovery. Never overwrite newer production records with an old snapshot.

## Release

Deploy both projects together during a quiet window. Pause writes and take a verified backup first. Allow prior requests to finish. Refresh old browser tabs so they use server-issued pass IDs. Validate registration, lookup, submission, photo printing and receipt verification in staging. The Redis changes preserve existing JSON arrays and require EVAL with Lua, GET, EXISTS, MSET, SET and DEL. Test with realistic array and upload sizes against the configured provider limits. No automatic data migration occurs.
