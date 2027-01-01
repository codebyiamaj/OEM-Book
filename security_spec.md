# Security Specification — OEM Roster

## 1. Data Invariants

1. **Strict Ownership (PII Isolation):** Every `oemContacts/{contactId}` document contains a contact phone number (PII) and must belong to a single authenticated user (`ownerId == request.auth.uid`). No user may read, list, update, or delete another user's contacts.
2. **Verified Write Identity:** All `create`, `update`, and `delete` operations require `request.auth != null` and `request.auth.token.email_verified == true`.
3. **Immutable Ownership & Creation Time:** `ownerId` and `createdAt` cannot be modified after creation.
4. **Server Temporal Integrity:** `createdAt` must equal `request.time` on creation; `updatedAt` must equal `request.time` on both creation and update.
5. **Closed Schema & Strict Boundaries:** Only the 8 declared fields (`ownerId`, `name`, `phone`, `company`, `position`, `notes`, `createdAt`, `updatedAt`) are allowed. All string fields enforce explicit `min`/`max` sizes and regex constraints matching `firebase-blueprint.json`.
6. **Path ID Hardening:** Single-document operations validate `contactId` length (`1..128`) and character set (`^[a-zA-Z0-9_\-]+$`).

## 2. The Dirty Dozen Payloads (Must All Return PERMISSION_DENIED)

1. **Cross-Tenant Read:** User B attempts `get` on User A's `/oemContacts/contact_1`.
2. **Blanket List Scrape:** User B attempts `list` on `/oemContacts` without `where('ownerId', '==', userB.uid)`.
3. **Identity Spoofing on Create:** User A attempts `create` with `ownerId: "user_b_uid"`.
4. **Unverified Email Write:** Signed-in user with `email_verified: false` attempts `create`.
5. **Shadow Field Injection on Create:** User A includes `{ ..., "isAdmin": true }` in `create`.
6. **Shadow Field Injection on Update:** User A includes `{ ..., "verified": true }` in `update`.
7. **Owner Transfer on Update:** User A attempts to change `ownerId` from `user_a` to `user_b`.
8. **Backdated Timestamp on Create:** User A sets `createdAt` to a client-supplied past timestamp instead of `request.time`.
9. **Spoofed Updated Timestamp:** User A updates `name` without setting `updatedAt` to `request.time`.
10. **Invalid Phone Format:** User A creates a contact with `phone: "not-a-phone<script>"`.
11. **Oversized Payload / Resource Poisoning:** User A creates a contact with a 1,000-character `company` name.
12. **Poisoned Document ID:** User A creates `/oemContacts/bad$id!with*spaces` or an ID > 128 chars.
