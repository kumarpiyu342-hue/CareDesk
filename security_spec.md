# CLINIQ Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default-Deny Baseline**: Every path not explicitly matched is denied read and write access.
2. **Clinic Ownership & Membership**: Every `VisitCounter` and `PatientVisit` belongs to a parent `Clinic` document (`/clinics/{clinicId}`). Single-document reads and writes verify `ownerUid` or membership in `staffUids` (bounded to <= 10 UIDs).
3. **Atomic Daily Token Sequencing**: A `PatientVisit` cannot be created without an accompanying atomic write to `/clinics/{clinicId}/counters/{visitDate}` verified via `existsAfter()` and `getAfter()`.
4. **Initial Status & Terminal State Locking**: New visits MUST be created with `status == 'waiting'` and empty `diagnosis`/`medicines`/`doctorNotes`. Once a visit transitions to `status == 'completed'`, subsequent client updates are blocked to preserve medical record integrity.
5. **Verified Identity & Server Timestamps**: All reads and writes require `request.auth != null && request.auth.token.email_verified == true`. `createdAt`, `updatedAt`, and `completedAt` must equal `request.time`.
6. **Zero-Trust Query Enforcement**: `allow list` rules explicitly validate `resource.data.ownerUid == request.auth.uid || request.auth.uid in resource.data.staffUids` with zero `get()` or `exists()` calls.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: Unauthenticated user attempts `get` or `create` on `/clinics/c1/visits/v1` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoofing**: Authenticated user with `email_verified: false` attempts write -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Clinic Create**: User `u1` attempts to create `/clinics/c1` with `ownerUid: "u2"` -> `PERMISSION_DENIED`.
4. **Ghost / Shadow Field Injection**: Payload includes all valid `PatientVisit` fields plus `isAdminOverride: true` -> `PERMISSION_DENIED`.
5. **Status Shortcutting on Create**: Receptionist tries to create a `PatientVisit` directly with `status: "completed"` -> `PERMISSION_DENIED`.
6. **Orphaned Visit Without Counter Sync**: User creates `PatientVisit` in `/clinics/c1/visits/v1` without updating `/clinics/c1/counters/{dateKey}` in the same transaction -> `PERMISSION_DENIED`.
7. **Token Manipulation / Decrement**: User attempts to decrement or jump `lastToken` by +5 instead of +1 -> `PERMISSION_DENIED`.
8. **Post-Completion Tampering**: User attempts to alter `diagnosis` or revert `status` after `status == 'completed'` -> `PERMISSION_DENIED`.
9. **Resource Poisoning (Oversized Strings)**: User sends 50KB string in `symptoms` or `patientName` or invalid document ID `../bad` -> `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: User supplies a backdated `createdAt` or `completedAt` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
11. **Unbounded Array / Medicine Poisoning**: User submits 50 medicine entries (> 25 cap) or malformed medicine object missing `dosage` -> `PERMISSION_DENIED`.
12. **Blanket List Query Scraping**: User queries `/clinics/otherClinic/visits` without `ownerUid` or `staffUids` match -> `PERMISSION_DENIED`.
