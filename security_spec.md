# MTC Control / MTC OS — Multi-Tenant RBAC Security Specification

## 1. Data Invariants & Relationship Mapping

Master Source of Truth hierarchy:
- **Root Administrators** (`/admins/{adminUid}` + bootstrapped verified email `rec.global2@gmail.com`) control global platform operations and tenant provisioning.
- **Entity Tenants** (`/tenants/{entityId}`) enforce hard separation across `dillocrocodillo`, `rec-global-eco`, `mikro-kropelka`, `micro-med`, and `ghost-drive`.
- **Master Gate Membership** (`/tenants/{entityId}/members/{memberUid}`): Access to tenant-owned sub-resources is validated synchronously against the parent `/tenants/{entityId}` document via `get()`/`exists()`. Revoking membership removes sub-resource access immediately.
- **PII Split-Collection Isolation**: User email addresses reside exclusively inside `/users/{userId}/private/{docId}` and are never readable by other signed-in users.
- **Zero-Plaintext Access Codes**: `/accessCodes/{codeId}` persists only `codeHash` (64-char SHA-256 hex) and `maskedCode`. Raw plaintext `secretCode` fields are explicitly rejected by `hasOnly(...)` schema validation.
- **Append-Only Audit Trail**: `/auditLogs/{eventId}` forbids `update` and `delete` for all actors (`allow update, delete: if false;`), preserving the SHA-256 hash chain (`prevHash -> eventHash`).
- **Temporal Integrity**: All `createdAt` and `updatedAt` fields require `request.time` (server timestamps). Client-forged timestamps are rejected.
- **Terminal State Locking**: Once an `AccessCode` transitions to `status == 'revoked'`, non-admin updates are permanently rejected.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Collection | Expected Result | Guard Enforcing Denial |
|---|---|---|---|---|
| 1 | **Shadow / Plaintext Secret Field** (`secretCode: "MTC-..."`) | `/accessCodes/{codeId}` | `PERMISSION_DENIED` | `data.keys().hasOnly(...)` in `isValidAccessCode` |
| 2 | **Self-Assigned Admin Escalation** (`role: "admin"` on signup) | `/users/{uid}` | `PERMISSION_DENIED` | `incoming().role == 'member'` + enum allowlist |
| 3 | **Email Spoofing (`email_verified: false`)** | `/admins/{uid}` | `PERMISSION_DENIED` | `request.auth.token.email_verified == true` |
| 4 | **Identity Spoofing** (`ownerId != request.auth.uid`) | `/products/{id}` | `PERMISSION_DENIED` | `data.ownerId == request.auth.uid` |
| 5 | **Forged Client Timestamp** (`createdAt: "2020-01-01"`) | `/auditLogs/{id}` | `PERMISSION_DENIED` | `data.createdAt == request.time` |
| 6 | **Audit Log Tampering (Update/Delete)** | `/auditLogs/{id}` | `PERMISSION_DENIED` | `allow update, delete: if false;` |
| 7 | **Terminal Revoked Code Reactivation** (`revoked -> active`) | `/accessCodes/{id}` | `PERMISSION_DENIED` | `existing().status != 'revoked'` |
| 8 | **ID Poisoning (1.5 KB junk document ID)** | `/registeredApps/{badId}` | `PERMISSION_DENIED` | `isValidId(appId)` (`size() <= 128` + regex) |
| 9 | **Unbounded Array Denial-of-Wallet** (50 entityScopes) | `/accessCodes/{id}` | `PERMISSION_DENIED` | `data.entityScopes.size() <= 5` |
| 10 | **Cross-User PII Blanket Read** | `/users/{otherUid}/private/info` | `PERMISSION_DENIED` | `isOwner(userId) || isAdmin()` |
| 11 | **Orphaned Tenant Member Write** (non-existent parent tenant) | `/tenants/fake-co/members/{uid}` | `PERMISSION_DENIED` | `exists(/databases/$(database)/documents/tenants/$(entityId))` |
| 12 | **Unscoped Collection Scraping (`list` without owner filter)** | `/accessCodes` | `PERMISSION_DENIED` | `resource.data.ownerId == request.auth.uid || isAdmin()` |

## 3. Red Team Audit Summary (Phase 5)

- **Shadow Update Test**: Every `create` uses `hasAll` + `hasOnly`; every `update` uses action-based `incoming().diff(existing()).affectedKeys().hasOnly([...])` wrapped in `isValid[Entity](incoming())`.
- **Email Spoofing Test**: `isAdmin()` requires both `request.auth.token.email_verified == true` and verified address match (or trusted `/admins/{uid}` doc).
- **PII Blanket Test**: `/users/{userId}/private/{docId}` blocks all cross-user `get` and `list` requests.
- **Query Trust Test**: Zero blanket `allow list: if isSignedIn();` rules remain; every `list` checks `resource.data.ownerId == request.auth.uid || isAdmin()` (or bound parent wildcard for tenant members).
- **Value Poisoning Test**: Every `allow update` begins with `isValid[Entity](incoming())` checking strict types, string `.size()` limits, integer bounds, and regex patterns.

## 4. `mtcwork.ai.studio` Collections (`mtcWork*`)
- **`/mtcWorkAccounts/{accountId}`**: Strictly owner-scoped balance ledgers (`employer`, `worker`, `creator`) enforcing numeric bounds and immutable `role` / `ownerId` / `createdAt`.
- **`/mtcWorkDonations/{donationId}`**: Append-only creator donation records (`allow update, delete: if false;`) validating `tierPln in [5, 10, 20]` and `ownerId == request.auth.uid`.
- **`/mtcWorkJobPostings/{postingId}`**: Owner-scoped persisted postings (user Dam/Szukam pracy, live Foreign Agency offers, live PUP/CBOP offers, and FB Group imports) validating SHA-256 `contentHash` and geographic `lat`/`lon` ranges.
- **`/mtcWorkSocialChannels/{channelId}` & `/mtcWorkSocialQueue/{queueId}`**: Owner-scoped social hubs (FB Profile, Master Group, Foreign/PUP/User FB Groups, Instagram) and daily automated publishing queue enforcing bounded strings, enums, and server `request.time`.

