# Flappy Dragon Security Specification

## 1. Data Invariants
1. **Identity Ownership**: Both `/players/{userId}` and `/leaderboard/{userId}` are strictly keyed by the authenticated user's `request.auth.uid`. A signed-in user can only create or update documents matching their own UID.
2. **Verified Email Requirement**: All writes require `request.auth.token.email_verified == true`.
3. **No PII Exposure**: Public `/leaderboard/{userId}` records contain only `uid`, `displayName`, `bestScore`, `obstaclesBurned`, `skinId`, `createdAt`, and `updatedAt` — never email, phone, or personal metadata.
4. **Monotonic Leaderboard Score**: Updating an existing `/leaderboard/{userId}` record enforces `incoming().bestScore >= existing().bestScore` so records cannot be downgraded or corrupted.
5. **Bounded Types & Strict Keys**: Every string enforces explicit `.size()` bounds, skin IDs are allowlisted to the 6 valid dragon skins, `unlockedSkins` is bounded to `1..6` valid skin IDs, and extra/shadow keys are rejected via `hasAll` + `hasOnly`.
6. **Temporal Integrity**: `createdAt` and `updatedAt` must match `request.time`, and `createdAt` and `uid` are immutable after creation.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Unauthenticated Write**: Create `/leaderboard/user1` with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Create `/players/user1` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **UID Spoofing (Cross-User Write)**: User A tries to write `/leaderboard/userB` -> `PERMISSION_DENIED`.
4. **Body UID Mismatch**: User A writes `/players/userA` with `uid: "userB"` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection**: Create `/leaderboard/userA` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Display Name Overflow**: Create `/leaderboard/userA` with 500-character `displayName` -> `PERMISSION_DENIED`.
7. **Invalid Skin Enum**: Update `/players/userA` with `selectedSkin: "hacked_dragon"` -> `PERMISSION_DENIED`.
8. **Unbounded Skins Array**: Update `/players/userA` with 100 elements in `unlockedSkins` -> `PERMISSION_DENIED`.
9. **Client-Spoofed Timestamp**: Create `/leaderboard/userA` with `createdAt` not equal to `request.time` -> `PERMISSION_DENIED`.
10. **Immutable Field Mutation**: Update `/players/userA` changing `createdAt` or `uid` -> `PERMISSION_DENIED`.
11. **Negative or Out-of-Range Score**: Create `/leaderboard/userA` with `bestScore: -50` or `bestScore: 10000000` -> `PERMISSION_DENIED`.
12. **Player Directory Scraping**: Attempt `list` on `/players` collection -> `PERMISSION_DENIED`.
