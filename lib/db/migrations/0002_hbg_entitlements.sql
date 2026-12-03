CREATE TABLE IF NOT EXISTS hbg_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES hbg_users(id) ON DELETE CASCADE,
  capability text NOT NULL,
  granted_by_user_id uuid REFERENCES hbg_users(id) ON DELETE SET NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  CONSTRAINT hbg_entitlements_capability_check CHECK (capability <> '' AND length(capability) <= 128),
  CONSTRAINT hbg_entitlements_reason_check CHECK (length(reason) BETWEEN 5 AND 500),
  CONSTRAINT hbg_entitlements_expiry_check CHECK (expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS hbg_entitlements_lookup_idx
  ON hbg_entitlements (user_id, capability, revoked_at, expires_at);
