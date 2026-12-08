# Security Specification — Community Songs & Weeks Hub

## 1. Data Invariants
1. **Creator Ownership**: A `community_songs/{songId}` or `community_weeks/{weekId}` document can only be created when `request.auth != null && request.auth.token.email_verified == true` and `request.resource.data.authorUid == request.auth.uid`.
2. **Immutable Attribution & Timestamps**: `authorUid` and `createdAt` (`== request.time` on create) cannot be altered on updates (`incoming().authorUid == existing().authorUid && incoming().createdAt == existing().createdAt`).
3. **Zero Shadow Fields / Volumetric Bounds**: Every document enforces strict `keys().hasAll(...) && keys().hasOnly(...)` + `.size()` caps on every string and array (`compactNotes.size() <= 4500`, `songIds.size() >= 1 && <= 8`, `title.size() <= 100`).
4. **Tiered Updates**:
   - Tier 1 (Creator): Can edit song/week metadata (`title`, `artist`, `charter`, `difficulty`, `description`, `bannerColor`, `songIds`, `songSummaries`) via `affectedKeys().hasOnly(...)`.
   - Tier 2 (Verified Community Member): Can ONLY increment `playsCount` by +1 (`affectedKeys().hasOnly(['playsCount']) && incoming().playsCount == existing().playsCount + 1`) or atomically update `likesCount` alongside creating/deleting their own `community_likes/{likeId}` marker.
5. **No PII Storage**: Emails, phone numbers, or private user fields are never stored in community collections. `/community_likes/{likeId}` `list` queries are strictly locked to `resource.data.userId == request.auth.uid`.
6. **Delete Protection**: Only the creator (`existing().authorUid == request.auth.uid`) may delete their published song or week.

## 2. "Dirty Dozen" Red-Team Test Payloads (All MUST fail with PERMISSION_DENIED)
1. **Unauthenticated Create**: Create `/community_songs/s1` without `request.auth`. -> DENIED.
2. **Unverified Email Create**: Create `/community_songs/s1` with `email_verified: false`. -> DENIED.
3. **Author Spoofing**: Create `/community_songs/s1` with `authorUid: "someone_else"`. -> DENIED.
4. **Shadow Field Injection**: Create `/community_songs/s1` with extra field `isOfficial: true` or `likesCount: 999999`. -> DENIED (`likesCount == 0 && playsCount == 0`).
5. **Client Timestamp Forgery**: Create `/community_songs/s1` with client `createdAt` != `request.time`. -> DENIED.
6. **1MB String / ID Poisoning**: Create `/community_songs/${"a".repeat(200)}` or 2KB title string. -> DENIED (`isValidId` + `.size()`).
7. **Unauthorized Metadata Overwrite**: User B attempts `update` on User A's `title`. -> DENIED.
8. **Score/Likes Manipulation**: User B sets `likesCount: existing.likesCount + 500` directly. -> DENIED (delta max +/-1).
9. **Immutable Ownership Hijack**: Creator attempts to transfer `authorUid` on `update`. -> DENIED.
10. **Nested/Invalid Array Type Poisoning**: `compactNotes: ["bad"]` where `[0]` is not map. -> DENIED.
11. **Scrape Other Users' Likes**: `list` `/community_likes` without `userId == request.auth.uid`. -> DENIED.
12. **Unauthorized Delete**: User B attempts `delete` on User A's song or week. -> DENIED.
