-- Apply only to a NEW dedicated attachment-auth staging database.
-- Never apply to Tasun engineering data DB or production.
CREATE TABLE IF NOT EXISTS attachment_grants (
  principal TEXT PRIMARY KEY NOT NULL,
  version INTEGER NOT NULL CHECK(version > 0),
  revoked INTEGER NOT NULL CHECK(revoked IN (0,1)),
  iv TEXT,
  ciphertext TEXT,
  tag TEXT,
  CHECK ((revoked=1 AND iv IS NULL AND ciphertext IS NULL AND tag IS NULL)
      OR (revoked=0 AND iv IS NOT NULL AND ciphertext IS NOT NULL AND tag IS NOT NULL))
);
