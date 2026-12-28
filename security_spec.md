# Security Specification — Jam & Junnel Memories Archive

## Data Invariants
1. **Default Deny**: Any unmatched Firestore path denies all reads and writes.
2. **Public Archive Integrity**: `publicMemories`, `publicAlbums`, `publicPeople`, `publicThumbnails`, `publicPeopleAvatars`, `publicSettings/holiday`, and `publicVideoChunks` are readable publicly for the main archive webpage, and writable only by verified administrators (`email_verified == true` and either a bootstrapped owner email or an allowlist document in `/admins/{email}`).
3. **Admin Allowlist PII Isolation**: `/admins/{adminEmail}` contains email addresses. `list` is restricted strictly to verified admins; `get` is restricted to verified admins or the verified signed-in user checking their own lowercase email document.
4. **Private Vault Ownership (Strict Account Isolation)**: `/users/{userId}` and all subcollections (`memories`, `thumbnails`, `albums`, `people`, `backupLogs`) are strictly readable and writable **only** by `request.auth.uid == userId` (with `email_verified == true`). No other account—not even another signed-in user or admin—can read or list them, and they never appear on the main public webpage.
5. **Bounded Types & IDs**: Single-document operations validate path IDs with `isValidId()`, enforce `.size()` bounds on every string and array, and reject shadow fields via `hasOnly()`.
6. **Immutable Metadata**: `id` and `createdAtMs` cannot be altered on updates by non-owner writers, and `owner` entries in `/admins` cannot be deleted.
7. **Holiday Greeting & Video Chunk Bounds**: `/publicSettings/{settingId}` permits `get` only on `'holiday'` with `list` disabled; `/publicVideoChunks/{chunkId}` permits `get` by ID only with `list` disabled, bounded chunk index (`0..19`), and max base64 payload size under 740 KB.

## Dirty Dozen Payloads (Must Fail with PERMISSION_DENIED)
1. Unauthenticated write to `/publicMemories/mem_1`.
2. Non-admin verified user deleting `/publicAlbums/album_1`.
3. Spoofed admin email with `email_verified: false` writing `/publicMemories/mem_2`.
4. Non-admin user calling `list` on `/admins`.
5. Non-admin user writing `/admins/hacker@example.com` with `role: "owner"`.
6. Deleting bootstrapped primary owner `/admins/junnelentoma@gmail.com`.
7. Writing a memory with an oversized 2KB document ID (`isValidId` poisoning).
8. Writing a memory with a 50-item `tags` array (exceeds max 25).
9. Writing a memory with an extra shadow field `isVerified: true`.
10. Signed-in user reading another user's `/users/otherUid/memories/mem_1`.
11. Signed-in user writing `/users/otherUid/backupLogs/log_1`.
12. Writing `/users/{uid}` with negative `memoryCount: -5` or string `lastBackupAtMs`.
13. Non-admin user updating `/publicSettings/holiday` or uploading `/publicVideoChunks/mem_1_0`.
14. Calling `list` on `/publicSettings` or `/publicVideoChunks`.
