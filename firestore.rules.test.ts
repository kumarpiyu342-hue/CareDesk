/**
 * Payload-First Security TDD specification for CLINIQ Firestore Rules.
 * Verifies that all "Dirty Dozen" adversarial payloads violate invariants and are rejected.
 */

export interface DirtyDozenCase {
  id: string;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedResult: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const dirtyDozenCases: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    name: 'Unauthenticated Read/Write',
    collectionPath: '/clinics/clinic_1/visits/CLQ-20261203-001',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { auth: null, patientName: 'Test' },
  },
  {
    id: 'DD-02',
    name: 'Unverified Email Spoofing',
    collectionPath: '/clinics/clinic_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { auth: { uid: 'u1', token: { email_verified: false } } },
  },
  {
    id: 'DD-03',
    name: 'Identity Spoofing on Clinic Create',
    collectionPath: '/clinics/clinic_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { ownerUid: 'victim_uid', clinicName: 'Fake Clinic' },
  },
  {
    id: 'DD-04',
    name: 'Ghost / Shadow Field Injection',
    collectionPath: '/clinics/clinic_1/visits/visit_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { patientName: 'John', isVerifiedAdmin: true },
  },
  {
    id: 'DD-05',
    name: 'Status Shortcutting on Create',
    collectionPath: '/clinics/clinic_1/visits/visit_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { status: 'completed', patientName: 'John' },
  },
  {
    id: 'DD-06',
    name: 'Orphaned Visit Without Counter Sync',
    collectionPath: '/clinics/clinic_1/visits/visit_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { visitDate: '2026-12-03', tokenNumber: 1, noCounterTx: true },
  },
  {
    id: 'DD-07',
    name: 'Counter Increment Skip / Decrement',
    collectionPath: '/clinics/clinic_1/counters/2026-12-03',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: { lastToken: 99 },
  },
  {
    id: 'DD-08',
    name: 'Terminal State Tampering After Completion',
    collectionPath: '/clinics/clinic_1/visits/visit_1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: { status: 'waiting', diagnosis: 'Modified after completion' },
  },
  {
    id: 'DD-09',
    name: 'Resource Poisoning via Oversized String or Bad ID',
    collectionPath: '/clinics/clinic_1/visits/bad$id',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { symptoms: 'A'.repeat(2000) },
  },
  {
    id: 'DD-10',
    name: 'Client Timestamp Forgery',
    collectionPath: '/clinics/clinic_1/visits/visit_1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: { status: 'completed', completedAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 'DD-11',
    name: 'Unbounded Medicine Array Poisoning',
    collectionPath: '/clinics/clinic_1/visits/visit_1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: { medicines: Array.from({ length: 30 }, () => ({ name: 'Med' })) },
  },
  {
    id: 'DD-12',
    name: 'Unauthorized Cross-Clinic List Query',
    collectionPath: '/clinics/other_clinic/visits',
    operation: 'list',
    expectedResult: 'PERMISSION_DENIED',
    payload: { requesterUid: 'attacker_uid' },
  },
];
