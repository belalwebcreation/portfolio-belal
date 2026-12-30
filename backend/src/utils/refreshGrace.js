// Refresh-token rotation grace: when two tabs/requests refresh with the
// same cookie concurrently, the first rotation changes the stored hash and
// the second request would otherwise fail with "Session revoked" even
// though it presented a token that was valid moments earlier. Accepting
// the immediately-previous hash for a short window absorbs that race
// without weakening revocation (logout deletes the session row entirely).
export const REFRESH_GRACE_MS = 60_000

export function isRefreshHashAccepted(session, presentedHash, now = Date.now()) {
  if (!session || !presentedHash) return false
  if (session.refreshTokenHash === presentedHash) return true
  if (
    session.previousRefreshTokenHash &&
    session.previousRefreshTokenHash === presentedHash &&
    session.previousValidUntil &&
    new Date(session.previousValidUntil).getTime() > now
  ) return true
  return false
}

export function rotatedSessionFields(currentHash, nextHash, now = Date.now()) {
  return {
    refreshTokenHash: nextHash,
    previousRefreshTokenHash: currentHash,
    previousValidUntil: new Date(now + REFRESH_GRACE_MS),
  }
}
