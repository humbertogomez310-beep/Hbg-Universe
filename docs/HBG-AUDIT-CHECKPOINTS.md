# HBG Authority — external audit checkpoints

## Purpose and trust boundary

- Migration `0002_hbg_audit_append_only.sql` rejects ordinary `UPDATE`, `DELETE` and `TRUNCATE`, and preserves historical actor IDs when a user is deleted.
- Migration `0003_hbg_audit_always_triggers.sql` marks the mutation triggers `ENABLE ALWAYS` and removes PUBLIC mutation/trigger privileges.
- Migration `0004_hbg_runtime_role.sql` creates the non-login `hbg_runtime` capability role. The API login must be a separate non-owner member of that role; it may read/append audit events but cannot mutate audit history or schema migrations.

These are important database-boundary controls, **not absolute immutability**. A table owner can alter/drop triggers, and a PostgreSQL superuser can bypass or reconstruct the database.

The offline checkpoint utility creates a SHA-256 hash chain over the complete exported event history and signs its head with an OWNER-controlled Ed25519 private key. Verification uses only the public key, so an independent reviewer can verify the checkpoint without receiving the signing secret. Keep the private key outside PostgreSQL, application servers, CI, and the repository.

A checkpoint detects edits, deletions, reordering, or reconstruction of events inside its anchored prefix, unless the attacker also obtains the OWNER private key. It does not prevent tampering, prove who performed an event, or retroactively prove that the history was clean before the first trusted checkpoint.

## Create the OWNER key pair once

Run on an OWNER-controlled machine. Use an offline/encrypted removable volume for the private key:

```sh
umask 077
node scripts/hbg-audit-evidence.mjs keygen \
  /secure/offline/hbg-audit-private.pem \
  /secure/offline/hbg-audit-public.pem
```

The private key is written with owner-only permissions and the command refuses to overwrite existing files. Keep an independent encrypted backup. Never upload or paste the private key into GitHub, PostgreSQL, Render, CI secrets, or chat. The public key may be copied to independent verifiers.

## Export the complete audit history

Use a read-only database account and export every row in chronological order:

```sh
psql "$HBG_AUDIT_READONLY_DATABASE_URL" -X -q -t -A -c \
  "SELECT COALESCE(json_agg(row_to_json(e) ORDER BY e.created_at, e.id), '[]'::json) FROM public.hbg_audit_events AS e" \
  > hbg-audit-export.json
```

The existing `GET /api/audit` route is capped at 250 rows; it is not a complete-history export once the table exceeds that size. The utility independently sorts by `createdAt` and `id` and canonicalizes object keys deterministically.

Before creating the first checkpoint, the OWNER must inspect and accept the current audit history. The checkpoint cannot prove pre-checkpoint events were not altered before the first anchor.

## Create and verify a checkpoint

Create a checkpoint on the OWNER-controlled machine:

```sh
export HBG_AUDIT_PRIVATE_KEY_FILE=/secure/offline/hbg-audit-private.pem
node scripts/hbg-audit-evidence.mjs create hbg-audit-export.json hbg-audit-checkpoint.json
unset HBG_AUDIT_PRIVATE_KEY_FILE
```

Store the resulting checkpoint outside the database and its backups, for example on encrypted removable storage under OWNER control.

An independent reviewer can verify the checkpoint with only the public key:

```sh
export HBG_AUDIT_PUBLIC_KEY_FILE=/path/to/hbg-audit-public.pem
node scripts/hbg-audit-evidence.mjs verify hbg-audit-export.json hbg-audit-checkpoint.json
unset HBG_AUDIT_PUBLIC_KEY_FILE
```

The checkpoint contains format version, event count, SHA-256 chain head, creation time, and an Ed25519 signature. The verifier accepts later appended events but checks that the original anchored prefix still matches. A new checkpoint should be created periodically and stored separately from PostgreSQL.

**Compatibility:** checkpoints created with the previous HMAC format `HBG-AUDIT-CHECKPOINT/1` remain verifiable. Set `HBG_AUDIT_ANCHOR_KEY_FILE` to the old OWNER-held key file (or use the legacy `HBG_AUDIT_ANCHOR_KEY` environment variable) when verifying a v1 checkpoint. New checkpoints are always Ed25519 v2; the HMAC mode is verification-only.

The utility uses Node.js built-in cryptography only. It needs no hosted service, paid API, external package, or CI secret. CI runs its deterministic/tamper-detection tests with ephemeral keys; it never creates or stores OWNER keys.

## Operational limitations

- The first checkpoint is only a trusted baseline after OWNER review; it cannot establish the integrity of earlier history.
- If the private key is lost, new checkpoints cannot be signed; if compromised, an attacker can forge future evidence.
- A PostgreSQL superuser remains outside the trigger threat boundary. The public-key checkpoint makes database-only tampering detectable after anchoring, not impossible.
- Keep the checkpoint and key backup in an independent trust domain. A database backup stored beside the database is not an independent evidence anchor.
- The current API/PostgreSQL production deployment remains disabled. Do not create paid infrastructure to enable this feature.
