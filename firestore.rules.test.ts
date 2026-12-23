/**
 * Payload-First Security TDD Spec — The "Dirty Dozen"
 * Run against Firebase Firestore Emulator with @firebase/rules-unit-testing to assert PERMISSION_DENIED.
 */

export interface AdversarialTestCase {
  id: string;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
  guard: string;
}

export const DIRTY_DOZEN_PAYLOADS: AdversarialTestCase[] = [
  {
    id: 'DD-01',
    name: 'Shadow plaintext secretCode field injected into accessCodes',
    operation: 'create',
    path: 'accessCodes/code_shadow_01',
    auth: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: {
      id: 'code_shadow_01',
      ownerId: 'user_a',
      label: 'Partner Key',
      secretCode: 'MTC-DILLO-TMP-AAAA-BBBB',
      maskedCode: 'MTC-DILLO-TMP-AAAA-****',
      codeHash: 'a'.repeat(64),
    },
    expected: 'PERMISSION_DENIED',
    guard: 'isValidAccessCode -> data.keys().hasOnly(...) rejects secretCode',
  },
  {
    id: 'DD-02',
    name: 'Self-assigned admin role during user profile creation',
    operation: 'create',
    path: 'users/user_b',
    auth: { uid: 'user_b', email: 'b@example.com', email_verified: true },
    payload: {
      uid: 'user_b',
      displayName: 'Mallory',
      role: 'admin',
      department: 'External',
      entityScopes: ['dillocrocodillo'],
    },
    expected: 'PERMISSION_DENIED',
    guard: 'users create forces incoming().role == "member"',
  },
  {
    id: 'DD-03',
    name: 'Unverified admin email spoof attack',
    operation: 'get',
    path: 'admins/root_check',
    auth: { uid: 'spoof_uid', email: 'rec.global2@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
    guard: 'isAdmin requires request.auth.token.email_verified == true',
  },
  {
    id: 'DD-04',
    name: 'Identity spoofing setting ownerId to another UID',
    operation: 'create',
    path: 'products/prod_spoof_1',
    auth: { uid: 'attacker', email: 'x@example.com', email_verified: true },
    payload: { id: 'prod_spoof_1', ownerId: 'victim_uid', sku: 'FAKE-01', entityId: 'ghost-drive' },
    expected: 'PERMISSION_DENIED',
    guard: 'isValidProduct enforces data.ownerId == request.auth.uid',
  },
  {
    id: 'DD-05',
    name: 'Client-forged historical timestamp on auditLogs',
    operation: 'create',
    path: 'auditLogs/aud_forge_1',
    auth: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { id: 'aud_forge_1', ownerId: 'user_a', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
    guard: 'incoming().createdAt == request.time',
  },
  {
    id: 'DD-06',
    name: 'Tampering with immutable append-only audit log',
    operation: 'delete',
    path: 'auditLogs/aud_1001',
    auth: { uid: 'admin_uid', email: 'rec.global2@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
    guard: 'auditLogs allow update, delete: if false',
  },
  {
    id: 'DD-07',
    name: 'Reactivating a revoked access code (terminal state bypass)',
    operation: 'update',
    path: 'accessCodes/code_revoked_01',
    auth: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { status: 'active' },
    expected: 'PERMISSION_DENIED',
    guard: 'existing().status != "revoked"',
  },
  {
    id: 'DD-08',
    name: 'ID poisoning with oversized 200-char document ID',
    operation: 'create',
    path: `registeredApps/${'x'.repeat(200)}`,
    auth: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { name: 'Poison App' },
    expected: 'PERMISSION_DENIED',
    guard: 'isValidId(appId) requires size() <= 128 && regex',
  },
  {
    id: 'DD-09',
    name: 'Unbounded entityScopes array payload (>5 elements)',
    operation: 'create',
    path: 'accessCodes/code_big_arr',
    auth: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { entityScopes: Array.from({ length: 25 }, () => 'dillocrocodillo') },
    expected: 'PERMISSION_DENIED',
    guard: 'data.entityScopes.size() <= 5',
  },
  {
    id: 'DD-10',
    name: 'Cross-user PII read on /users/{other}/private/info',
    operation: 'get',
    path: 'users/victim_uid/private/info',
    auth: { uid: 'other_user', email: 'other@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
    guard: 'split-collection PII restricted to isOwner(userId) || isAdmin()',
  },
  {
    id: 'DD-11',
    name: 'Orphaned tenant member write under nonexistent entity tenant',
    operation: 'create',
    path: 'tenants/nonexistent/members/user_a',
    auth: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { uid: 'user_a', entityId: 'nonexistent', role: 'tenant_admin' },
    expected: 'PERMISSION_DENIED',
    guard: 'Master Gate checks valid entityId & parent tenant exists()',
  },
  {
    id: 'DD-12',
    name: 'Unfiltered collection scraping across another owner accessCodes',
    operation: 'list',
    path: 'accessCodes',
    auth: { uid: 'user_b', email: 'b@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
    guard: 'allow list requires resource.data.ownerId == request.auth.uid || isAdmin()',
  },
  {
    id: 'DD-13',
    name: 'Tampering with append-only mtcWorkDonations ledger',
    operation: 'update',
    path: 'mtcWorkDonations/don_001',
    auth: { uid: 'admin_uid', email: 'rec.global2@gmail.com', email_verified: true },
    payload: { creatorNetPln: 9999 },
    expected: 'PERMISSION_DENIED',
    guard: 'mtcWorkDonations allow update, delete: if false',
  },
  {
    id: 'DD-14',
    name: 'Invalid SMS/BLIK donation tier outside [5, 10, 20] on mtcWorkDonations',
    operation: 'create',
    path: 'mtcWorkDonations/don_bad_tier',
    auth: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { id: 'don_bad_tier', ownerId: 'user_a', method: 'blik', tierPln: 500 },
    expected: 'PERMISSION_DENIED',
    guard: 'isValidMtcWorkDonation enforces data.tierPln in [5, 10, 20]',
  },
  {
    id: 'DD-15',
    name: 'Invalid latitude / shadow field injection on mtcWorkJobPostings',
    operation: 'create',
    path: 'mtcWorkJobPostings/post_bad_geo',
    auth: { uid: 'user_a', email: 'a@example.com', email_verified: true },
    payload: { id: 'post_bad_geo', ownerId: 'user_a', lat: 999, extraAdminFlag: true },
    expected: 'PERMISSION_DENIED',
    guard: 'isValidMtcWorkJobPosting enforces -90..90 lat and hasOnly keys',
  },
];

