# HBG Authority — external audit checkpoints

## Purpose and trust boundary

Migration `0002_hbg_audit_append_only.sql` adds database triggers that reject `UPDATE`, `DELETE` and `TRUNCATE` and removes the user foreign key that previously could erase historical actor IDs. Migration `0003_hbg_audit_always_triggers.sql` marks both triggers `ENABLE ALWAYS` and revokes the `TRIGGER` privilege from `PUBLIC`, in addition to mutation privileges. Migration `0004_hbg_runtime_role.sql` creates the non-login `hbg_runtime` capability role: the API can append/read audit events but cannot update, delete, truncate, create triggers, or alter schema migrations. The API login must be a separate non-owner member of this role; the API process must never use the migration-owner connection. These controls protect against routine application-role mistakes and replication-role bypasses.

They are **not absolute immutability**. A table owner can alter or drop triggers and a PostgreSQL superuser can bypass them (for example by changing replication settings or rebuilding the table). A database administrator who controls both the database and the checkpoint key can also forge replacement evidence.

The offline checkpoint utility adds a separate integrity anchor. The OWNER keeps a random HMAC key outside PostgreSQL and outside the application server. A signed checkpoint can then be verified against a later export. This detects edits, deletions, reordering inside the anchored prefix, and reconstructed history unless the attacker also obtains the OWNER-held key. It does not prevent tampering, prove who performed an event, or protect events created before the first trusted checkpoint.

## Create an OWNER-held key once

Generate a 256-bit random key on the OWNER-controlled machine. Store it in a secure offline location, not in the repository, database, application environment, or shared logs:

```sh
umask 077
openssl rand -hex 32 > /secure/offline/hbg-audit-anchor.key
export HBG_AUDIT_ANCHOR_KEY="$(cat /secure/offline/hbg-audit-anchor.key)"
```

Keep an independent backup of the key. If it is lost, existing checkpoints cannot be verified; if it is exposed, an attacker can forge them.

## Export the audit history

Export the complete table in chronological order using a read-only database account. Example:

```sh
psql "$DATABASE_URL" -X -q -t -A -c \
  "SELECT COALESCE(json_agg(row_to_json(e) ORDER BY e.created_at, e.id), '[]'::json) FROM public.hbg_audit_events AS e" \
  > hbg-audit-export.json
```

The existing `GET /api/audit` route is capped at 250 rows; it is not a complete-history export once the table exceeds that size. Use the full read-only query above for a complete snapshot.

## Create and verify a checkpoint

Run from the repository root:

```sh
node scripts/hbg-audit-evidence.mjs create hbg-audit-export.json hbg-audit-checkpoint.json
node scripts/hbg-audit-evidence.mjs verify hbg-audit-export.json hbg-audit-checkpoint.json
```

Copy the checkpoint file to OWNER-controlled storage separate from the database and its backups. For later verification, export the audit table again and run the verify command with the same OWNER-held key and checkpoint. Additional events appended after the checkpoint are allowed; the utility verifies the original chronological prefix.

The checkpoint contains event count, chain head, creation time, format version, and HMAC-SHA256 signature. The chain hashes the complete canonical JSON of each event in chronological `createdAt` / `id` order. The utility uses Node.js built-in cryptography only; no paid API, hosted service, or new dependency is required.

## Operational limitations and next hardening steps

- Create the first checkpoint only after the OWNER has inspected and accepted the current audit history. A checkpoint cannot retroactively prove the pre-checkpoint history was clean.
- Keep the key exclusively with the OWNER; do not place it in PostgreSQL, Render environment variables, CI secrets, or application logs.
- Store checkpoints in an independent offline location (for example, encrypted removable storage under OWNER control). This repository does not automatically publish or store audit evidence.
- The current database migration does not establish a separate non-login table-owner role or prove runtime grants for an actual deployed PostgreSQL instance. Those must be configured and inspected when the database is provisioned.
- PostgreSQL superusers remain outside the database trigger threat boundary. The independent checkpoint is evidence against database-only tampering, not a defense against compromise of both the database and OWNER key.
- API/PostgreSQL production deployment remains disabled. Do not create paid infrastructure to enable this feature.
