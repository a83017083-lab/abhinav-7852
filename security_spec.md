# Security Specification — Abhinav Kumar Portfolio Firestore Rules

## 1. Data Invariants
1. **Identity Integrity**: Every `/users/{userId}` document must have `uid == request.auth.uid == userId`. Every `/inquiries/{inquiryId}` document must have `senderUid == request.auth.uid` on creation, and `senderUid` is strictly immutable on updates.
2. **Email Verification Mandate**: All reads and writes to protected collections require `request.auth != null && request.auth.token.email_verified == true`.
3. **PII Isolation**: `/users/{userId}` and `/inquiries/{inquiryId}` contain email addresses and names. `get` and `list` are strictly restricted to the owning user (`isOwner` / `resource.data.senderUid == request.auth.uid`) or verified admin (`isAdmin()`). No blanket `isSignedIn()` reads exist.
4. **Role Escalation Prevention**: `/admins/{adminId}` is write-locked (`allow create, update, delete: if false`). Neither `UserProfile` nor `Inquiry` permits `role` or `isAdmin` fields (`hasOnly(...)` blocks shadow fields).
5. **State Machine & Terminal Locking**: Inquiries must be created with `status == 'new'`. Non-admin senders cannot change `status`. Only verified admins can transition `status` (`new` -> `reviewed` -> `archived`). Once `status == 'archived'`, non-admin edits are permanently blocked.
6. **Temporal Integrity**: `createdAt` must equal `request.time` on creation and remain equal to `existing().createdAt` on updates. `updatedAt` must equal `request.time` on every creation and update.
7. **Volumetric & ID Hardening**: All single-document operations validate path IDs with `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string field enforces explicit min/max length bounds synchronized verbatim from `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Denied)
1. **Unauthenticated Inquiry Create**: `auth: null` attempting `create /inquiries/inq_1`.
2. **Unverified Email Admin Spoof**: `auth: { uid: 'u1', email: 'a83017083@gmail.com', email_verified: false }` attempting `list /inquiries`.
3. **Identity Spoofing on Inquiry Create**: `auth.uid == 'user_a'` submitting `senderUid: 'user_b'`.
4. **Shadow Field Injection on UserProfile**: Adding `isAdmin: true` or `role: 'admin'` to `/users/user_a`.
5. **Shadow Field Injection on Inquiry**: Adding `isVerified: true` to `/inquiries/inq_1`.
6. **Status Shortcutting on Create**: Visitor creating `/inquiries/inq_1` with `status: 'reviewed'` instead of `'new'`.
7. **Unauthorized Status Escalation on Update**: Non-admin visitor updating `status` on their own inquiry from `'new'` to `'reviewed'`.
8. **Cross-User PII Leak (`get`)**: Authenticated `user_b` calling `get /users/user_a` or `get /inquiries/inq_of_user_a`.
9. **Blanket Query Scraping (`list`)**: Non-admin `user_b` querying `/inquiries` without scoping to `senderUid == 'user_b'`.
10. **ID Poisoning**: Creating `/inquiries/` with a 200-char ID or illegal path characters (`bad$id!`).
11. **Value Poisoning (Denial of Wallet)**: Submitting a 5,000-character `message` or `subject` exceeding blueprint `maxLength` (`2000` / `140`).
12. **Client Timestamp Forgery & Immutable Field Tampering**: Creating with backdated `createdAt != request.time`, or updating `createdAt` / `senderUid` on an existing inquiry.
