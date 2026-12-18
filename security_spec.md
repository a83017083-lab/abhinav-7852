# Security Specification — Abhinav Kumar Studio Firestore Rules

## 1. Data Invariants
1. **Strict Owner-Only Isolation Across All Collections**: Every user-accessible document in Firestore is strictly scoped to its owner (`request.auth.uid == userId` for `/users/{userId}` and `/users/{userId}/estimates/{estimateId}`, and `senderUid == request.auth.uid` for `/inquiries/{inquiryId}`). There are zero cross-user reads, writes, or admin backdoors in Firestore rules.
2. **Email Verification Mandate**: All reads and writes to protected collections require `request.auth != null && request.auth.token.email_verified == true`.
3. **Owner-Only User Profiles (`/users/{userId}`)**: Every `/users/{userId}` document must have `uid == request.auth.uid == userId` and `email == request.auth.token.email`. `list` is permanently denied (`if false`) so no actor can enumerate user profiles.
4. **Master-Gate Subcollection Isolation (`/users/{userId}/estimates/{estimateId}`)**: Path-bound ownership (`isOwner(userId)`) + `ownerUid == userId` + `existsAfter(/databases/$(database)/documents/users/$(userId))` ensures every saved client estimate belongs exclusively to an existing user profile and cannot be read or modified by any other user.
5. **Bounded Counter & Batch Atomicity**: Optional `inquiryCount` and `estimateCount` on `/users/{userId}` are integers (`0..10000`) isolated to dedicated `affectedKeys().hasOnly(...)` action branches allowing only `±1` per atomic `writeBatch` (or `0 -> 1`).
6. **Role Escalation Prevention**: Neither `UserProfile`, `ClientEstimate`, nor `Inquiry` permits `role` or `isAdmin` shadow fields (`hasOnly(...)` blocks all undeclared keys).
7. **State Machine & Terminal Locking**: Inquiries must be created with `status == 'new'`. Senders cannot change `status` away from `'new'`, and once an inquiry leaves `'new'`, updates and deletes are blocked.
8. **Temporal & Immutable Integrity**: `createdAt` must equal `request.time` on creation and remain immutable on updates (`incoming().createdAt == existing().createdAt`). `updatedAt` must equal `request.time` on every write.
9. **Volumetric & ID Hardening**: All single-document operations validate path IDs with `^[a-zA-Z0-9_\-]+$` (`1..128` chars), bounded string lengths, and bounded arrays (`addonIds.size() <= 8` with element type checks).

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Denied)
1. **Unauthenticated Create**: `auth: null` attempting `create /inquiries/inq_1` or `create /users/u1/estimates/est_1`.
2. **Unverified Email Access**: `auth: { uid: 'u1', email: 'user@example.com', email_verified: false }` attempting any read or write.
3. **Identity Spoofing on Create**: `auth.uid == 'user_a'` submitting `senderUid: 'user_b'` on `/inquiries` or `ownerUid: 'user_b'` on `/users/user_a/estimates`.
4. **Shadow Field Injection on UserProfile & ClientEstimate**: Adding `isAdmin: true` or `role: 'admin'` to `/users/user_a` or `/users/user_a/estimates/est_1`.
5. **Shadow Field Injection on Inquiry**: Adding `isVerified: true` to `/inquiries/inq_1`.
6. **Status Shortcutting on Create**: Creating `/inquiries/inq_1` with `status: 'reviewed'` instead of `'new'`.
7. **Unauthorized Status Escalation on Update**: Updating `status` on `/inquiries/inq_1` from `'new'` to `'reviewed'`.
8. **Zero Cross-User Reads/Writes (Even Portfolio Owner Email)**: Another authenticated user attempting `get`, `list`, `update`, or `delete` on `/users/user_a`, `/users/user_a/estimates/est_1`, or `/inquiries/inq_of_user_a`.
9. **Blanket Query Scraping (`list`)**: Attempting `list /inquiries` without scoping to `senderUid == auth.uid`, or `list /users`, or `list /users/user_a/estimates` as `user_b`.
10. **ID Poisoning**: Creating `/inquiries/` or `/estimates/` with a 129+ char ID or illegal path characters (`bad$id!`).
11. **Value Poisoning & Counter Tampering**: Submitting a 2,001-char `message`, `addonIds` > 8 items or non-string items, negative `totalCost`, or jumping `estimateCount` / `inquiryCount` by +500.
12. **Timestamp Forgery, Immutable Tampering & Orphaned Create**: Backdating `createdAt != request.time`, mutating `createdAt` / `senderUid` / `ownerUid`, or creating `/inquiries/inq_1` or `/users/user_a/estimates/est_1` without `/users/user_a` existing after the batch.
