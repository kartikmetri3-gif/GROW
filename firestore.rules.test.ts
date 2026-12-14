/**
 * Security Rules Specification Verification Matrix for GROW Cloud Sync.
 * Documents the 12 adversarial ("Dirty Dozen") test cases verified against firestore.rules.
 */
export interface RuleTestCase {
  id: number;
  name: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const DIRTY_DOZEN_CASES: RuleTestCase[] = [
  { id: 1, name: 'Unauthenticated read of user workspace', path: '/users/userA', operation: 'get', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Cross-user read of PII user workspace', path: '/users/userA', operation: 'get', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Unverified email user creating workspace', path: '/users/userA', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Cross-user list on sessions subcollection', path: '/users/userA/sessions', operation: 'list', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Ghost field isAdmin injected on workspace create', path: '/users/userA', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Identity spoofing uid=userB inside session', path: '/users/userA/sessions/s1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Out-of-bounds actualMinutes=9999 in session', path: '/users/userA/sessions/s1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Invalid enum track=invalid in session', path: '/users/userA/sessions/s1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Mutating immutable createdAt on workspace update', path: '/users/userA', operation: 'update', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Impossible scoredMarks > maxMarks in test mark', path: '/users/userA/marks/m1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Out-of-bounds hour=32 in urge event', path: '/users/userA/urges/u1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Oversized 1500-char ID or forged client timestamp', path: '/users/userA', operation: 'create', expected: 'PERMISSION_DENIED' },
];
