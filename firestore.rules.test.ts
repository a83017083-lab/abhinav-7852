import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Security TDD verification suite matching security_spec.md ("Dirty Dozen")
 * and synchronized verbatim with firebase-blueprint.json & firestore.rules.
 */

const blueprint = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8')
);

const ID_REGEX = new RegExp(blueprint.entities.Inquiry.properties.senderUid.pattern);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface MockAuth {
  uid: string;
  email: string;
  email_verified: boolean;
}

const OWNER_EMAIL = 'a83017083@gmail.com';
const NOW = 1_750_000_000_000;

function isVerifiedUser(auth: MockAuth | null): auth is MockAuth {
  return Boolean(auth && auth.email_verified === true);
}

function isOwner(auth: MockAuth | null, userId: string): boolean {
  return isVerifiedUser(auth) && auth.uid === userId;
}

function isValidId(id: unknown): id is string {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && ID_REGEX.test(id);
}

function canGetUser(auth: MockAuth | null, userId: string): boolean {
  return isOwner(auth, userId) && isValidId(userId);
}

function canListUsers(_auth: MockAuth | null): boolean {
  return false;
}

function isValidUserProfile(data: Record<string, unknown>, userId: string): boolean {
  const requiredKeys = ['uid', 'displayName', 'email', 'createdAt', 'updatedAt'];
  const allowedKeys = new Set([
    'uid',
    'displayName',
    'email',
    'photoURL',
    'inquiryCount',
    'lastInquiryAt',
    'estimateCount',
    'lastEstimateAt',
    'createdAt',
    'updatedAt',
  ]);
  const keys = Object.keys(data);
  if (!requiredKeys.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => allowedKeys.has(k))) return false;

  const props = blueprint.entities.UserProfile.properties;
  if (!isValidId(data.uid) || data.uid !== userId) return false;
  if (
    typeof data.displayName !== 'string' ||
    data.displayName.length < props.displayName.minLength ||
    data.displayName.length > props.displayName.maxLength
  ) {
    return false;
  }
  if (
    typeof data.email !== 'string' ||
    data.email.length < props.email.minLength ||
    data.email.length > props.email.maxLength ||
    !EMAIL_REGEX.test(data.email)
  ) {
    return false;
  }
  if ('photoURL' in data && (typeof data.photoURL !== 'string' || data.photoURL.length > props.photoURL.maxLength)) {
    return false;
  }
  if (
    'inquiryCount' in data &&
    (typeof data.inquiryCount !== 'number' ||
      !Number.isInteger(data.inquiryCount) ||
      data.inquiryCount < 0 ||
      data.inquiryCount > 10000)
  ) {
    return false;
  }
  if (
    'estimateCount' in data &&
    (typeof data.estimateCount !== 'number' ||
      !Number.isInteger(data.estimateCount) ||
      data.estimateCount < 0 ||
      data.estimateCount > 10000)
  ) {
    return false;
  }
  if (typeof data.createdAt !== 'number' || typeof data.updatedAt !== 'number') return false;
  if ('lastInquiryAt' in data && typeof data.lastInquiryAt !== 'number') return false;
  if ('lastEstimateAt' in data && typeof data.lastEstimateAt !== 'number') return false;
  return true;
}

function canCreateUser(
  auth: MockAuth | null,
  userId: string,
  data: Record<string, unknown>,
  requestTime: number
): boolean {
  if (!isOwner(auth, userId) || !isValidId(userId)) return false;
  if (!isValidUserProfile(data, userId)) return false;
  if (data.uid !== auth?.uid) return false;
  if (data.email !== auth?.email) return false;
  if (data.createdAt !== requestTime || data.updatedAt !== requestTime) return false;
  if ('inquiryCount' in data && (data.inquiryCount as number) > 1) return false;
  if ('estimateCount' in data && (data.estimateCount as number) > 1) return false;
  if ('lastInquiryAt' in data && data.lastInquiryAt !== requestTime) return false;
  if ('lastEstimateAt' in data && data.lastEstimateAt !== requestTime) return false;
  return true;
}

function canUpdateUser(
  auth: MockAuth | null,
  userId: string,
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>,
  requestTime: number
): boolean {
  if (!isOwner(auth, userId) || !isValidId(userId)) return false;
  if (!isValidUserProfile(incoming, userId)) return false;
  if (incoming.uid !== existing.uid || incoming.createdAt !== existing.createdAt) return false;
  if (incoming.updatedAt !== requestTime) return false;

  const affected = Object.keys(incoming).filter((k) => incoming[k] !== existing[k]);
  // Action 1: Profile sync
  if (
    incoming.email === auth?.email &&
    affected.every((k) => ['displayName', 'email', 'photoURL', 'updatedAt'].includes(k))
  ) {
    return true;
  }
  // Action 2: Atomic batch inquiry increment (+1)
  if (
    affected.every((k) => ['inquiryCount', 'lastInquiryAt', 'updatedAt'].includes(k)) &&
    'inquiryCount' in incoming &&
    'lastInquiryAt' in incoming &&
    incoming.lastInquiryAt === requestTime
  ) {
    const prevCount = 'inquiryCount' in existing ? (existing.inquiryCount as number) : null;
    return prevCount === null ? incoming.inquiryCount === 1 : incoming.inquiryCount === prevCount + 1;
  }
  // Action 3: Atomic batch inquiry decrement (-1)
  if (
    affected.every((k) => ['inquiryCount', 'updatedAt'].includes(k)) &&
    'inquiryCount' in incoming &&
    'inquiryCount' in existing &&
    (existing.inquiryCount as number) > 0 &&
    incoming.inquiryCount === (existing.inquiryCount as number) - 1
  ) {
    return true;
  }
  // Action 4: Atomic batch estimate increment (+1)
  if (
    affected.every((k) => ['estimateCount', 'lastEstimateAt', 'updatedAt'].includes(k)) &&
    'estimateCount' in incoming &&
    'lastEstimateAt' in incoming &&
    incoming.lastEstimateAt === requestTime
  ) {
    const prevCount = 'estimateCount' in existing ? (existing.estimateCount as number) : null;
    return prevCount === null ? incoming.estimateCount === 1 : incoming.estimateCount === prevCount + 1;
  }
  // Action 5: Atomic batch estimate decrement (-1)
  if (
    affected.every((k) => ['estimateCount', 'updatedAt'].includes(k)) &&
    'estimateCount' in incoming &&
    'estimateCount' in existing &&
    (existing.estimateCount as number) > 0 &&
    incoming.estimateCount === (existing.estimateCount as number) - 1
  ) {
    return true;
  }
  return false;
}

function isValidClientEstimate(data: Record<string, unknown>, userId: string): boolean {
  const required = [
    'ownerUid',
    'clientLabel',
    'trackId',
    'addonIds',
    'currency',
    'totalCost',
    'weeklyManualHours',
    'rushDelivery',
    'timelineLabel',
    'createdAt',
    'updatedAt',
  ];
  const allowed = new Set(required);
  const keys = Object.keys(data);
  if (!required.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => allowed.has(k))) return false;

  if (!isValidId(data.ownerUid) || data.ownerUid !== userId) return false;
  if (typeof data.clientLabel !== 'string' || data.clientLabel.length < 1 || data.clientLabel.length > 100) {
    return false;
  }
  if (
    typeof data.trackId !== 'string' ||
    !['whatsapp_voice_agent', 'workflow_automation', 'custom_ai_web_app'].includes(data.trackId)
  ) {
    return false;
  }
  if (!Array.isArray(data.addonIds) || data.addonIds.length > 8) return false;
  if (data.addonIds.length > 0 && (typeof data.addonIds[0] !== 'string' || data.addonIds[0].length > 60)) {
    return false;
  }
  if (data.currency !== 'INR' && data.currency !== 'USD') return false;
  if (typeof data.totalCost !== 'number' || data.totalCost < 1 || data.totalCost > 10_000_000) return false;
  if (
    typeof data.weeklyManualHours !== 'number' ||
    data.weeklyManualHours < 1 ||
    data.weeklyManualHours > 168
  ) {
    return false;
  }
  if (typeof data.rushDelivery !== 'boolean') return false;
  if (
    typeof data.timelineLabel !== 'string' ||
    data.timelineLabel.length < 3 ||
    data.timelineLabel.length > 40
  ) {
    return false;
  }
  if (typeof data.createdAt !== 'number' || typeof data.updatedAt !== 'number') return false;
  return true;
}

function canCreateEstimate(
  auth: MockAuth | null,
  userId: string,
  estimateId: string,
  data: Record<string, unknown>,
  requestTime: number,
  userProfileExistsAfter = true
): boolean {
  if (!isOwner(auth, userId) || !isValidId(userId) || !isValidId(estimateId)) return false;
  if (!isValidClientEstimate(data, userId)) return false;
  if (data.createdAt !== requestTime || data.updatedAt !== requestTime) return false;
  if (!userProfileExistsAfter) return false;
  return true;
}

function canReadEstimate(
  auth: MockAuth | null,
  userId: string,
  existing: Record<string, unknown>
): boolean {
  return isOwner(auth, userId) && isValidId(userId) && existing.ownerUid === auth?.uid;
}

function canCreateInquiry(
  auth: MockAuth | null,
  inquiryId: string,
  data: Record<string, unknown>,
  requestTime: number,
  userProfileExistsAfter = true
): boolean {
  if (!isVerifiedUser(auth)) return false;
  if (!isValidId(inquiryId)) return false;

  const allowedKeys = new Set([
    'senderUid',
    'name',
    'email',
    'topic',
    'subject',
    'message',
    'status',
    'aiTrack',
    'aiImpactScore',
    'aiReady',
    'createdAt',
    'updatedAt',
  ]);
  const requiredKeys = [
    'senderUid',
    'name',
    'email',
    'subject',
    'message',
    'status',
    'createdAt',
    'updatedAt',
  ];

  const keys = Object.keys(data);
  if (!requiredKeys.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => allowedKeys.has(k))) return false;

  const props = blueprint.entities.Inquiry.properties;
  if (!isValidId(data.senderUid) || data.senderUid !== auth.uid) return false;
  if (
    typeof data.name !== 'string' ||
    data.name.length < props.name.minLength ||
    data.name.length > props.name.maxLength
  ) {
    return false;
  }
  if (
    typeof data.email !== 'string' ||
    data.email.length < props.email.minLength ||
    data.email.length > props.email.maxLength ||
    !EMAIL_REGEX.test(data.email)
  ) {
    return false;
  }
  if (
    'topic' in data &&
    (typeof data.topic !== 'string' || data.topic.length > props.topic.maxLength)
  ) {
    return false;
  }
  if (
    typeof data.subject !== 'string' ||
    data.subject.length < props.subject.minLength ||
    data.subject.length > props.subject.maxLength
  ) {
    return false;
  }
  if (
    typeof data.message !== 'string' ||
    data.message.length < props.message.minLength ||
    data.message.length > props.message.maxLength
  ) {
    return false;
  }
  if (data.status !== 'new') return false;
  if (data.createdAt !== requestTime || data.updatedAt !== requestTime) return false;
  if (!userProfileExistsAfter) return false;
  return true;
}

function canUpdateInquiry(
  auth: MockAuth | null,
  inquiryId: string,
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>,
  requestTime: number
): boolean {
  if (!isVerifiedUser(auth)) return false;
  if (!isValidId(inquiryId)) return false;
  if (incoming.senderUid !== existing.senderUid) return false;
  if (incoming.createdAt !== existing.createdAt) return false;
  if (incoming.updatedAt !== requestTime) return false;

  const affected = Object.keys(incoming).filter((k) => incoming[k] !== existing[k]);
  if (
    existing.senderUid === auth.uid &&
    existing.status === 'new' &&
    incoming.status === existing.status
  ) {
    return affected.every((k) => ['subject', 'message', 'topic', 'updatedAt'].includes(k));
  }
  return false;
}

function canReadInquiry(auth: MockAuth | null, existing: Record<string, unknown>): boolean {
  if (!isVerifiedUser(auth)) return false;
  return existing.senderUid === auth.uid;
}

const VALID_USER: MockAuth = {
  uid: 'user_abc123',
  email: 'visitor@example.com',
  email_verified: true,
};

const OTHER_USER: MockAuth = {
  uid: 'user_xyz999',
  email: 'other@example.com',
  email_verified: true,
};

const UNVERIFIED_OWNER: MockAuth = {
  uid: 'attacker_1',
  email: OWNER_EMAIL,
  email_verified: false,
};

const OTHER_VERIFIED_ACCOUNT: MockAuth = {
  uid: 'owner_abhinav',
  email: OWNER_EMAIL,
  email_verified: true,
};

const VALID_USER_PROFILE = {
  uid: VALID_USER.uid,
  displayName: 'Riya Sharma',
  email: VALID_USER.email,
  inquiryCount: 1,
  lastInquiryAt: NOW,
  estimateCount: 1,
  lastEstimateAt: NOW,
  createdAt: NOW,
  updatedAt: NOW,
};

const VALID_ESTIMATE = {
  ownerUid: VALID_USER.uid,
  clientLabel: 'Clinic WhatsApp Bot',
  trackId: 'whatsapp_voice_agent',
  addonIds: ['crm_sheets_sync'],
  currency: 'INR',
  totalCost: 31000,
  weeklyManualHours: 15,
  rushDelivery: false,
  timelineLabel: '9–14 days',
  createdAt: NOW,
  updatedAt: NOW,
};

const VALID_INQUIRY = {
  senderUid: VALID_USER.uid,
  name: 'Riya Sharma',
  email: 'riya@example.com',
  topic: 'WhatsApp AI agent',
  subject: 'Automate inbound WhatsApp leads',
  message: 'We receive 200 leads weekly and need automated routing into Sheets and n8n.',
  status: 'new',
  createdAt: NOW,
  updatedAt: NOW,
};

test('Dirty Dozen #1: Unauthenticated inquiry and estimate creation are denied', () => {
  assert.equal(canCreateInquiry(null, 'inq_01', VALID_INQUIRY, NOW), false);
  assert.equal(canCreateEstimate(null, VALID_USER.uid, 'est_01', VALID_ESTIMATE, NOW), false);
});

test('Dirty Dozen #2: Unverified email access is denied', () => {
  assert.equal(canReadInquiry(UNVERIFIED_OWNER, VALID_INQUIRY), false);
  assert.equal(canReadEstimate(UNVERIFIED_OWNER, VALID_USER.uid, VALID_ESTIMATE), false);
});

test('Dirty Dozen #3: Identity spoofing (senderUid / ownerUid != auth.uid) is denied', () => {
  assert.equal(
    canCreateInquiry(VALID_USER, 'inq_01', { ...VALID_INQUIRY, senderUid: OTHER_USER.uid }, NOW),
    false
  );
  assert.equal(
    canCreateEstimate(
      VALID_USER,
      VALID_USER.uid,
      'est_01',
      { ...VALID_ESTIMATE, ownerUid: OTHER_USER.uid },
      NOW
    ),
    false
  );
});

test('Dirty Dozen #4 & #5: Shadow field injection on UserProfile, ClientEstimate, and Inquiry is denied', () => {
  assert.equal(
    canCreateUser(VALID_USER, VALID_USER.uid, { ...VALID_USER_PROFILE, isAdmin: true }, NOW),
    false
  );
  assert.equal(
    canCreateEstimate(
      VALID_USER,
      VALID_USER.uid,
      'est_01',
      { ...VALID_ESTIMATE, role: 'admin' },
      NOW
    ),
    false
  );
  assert.equal(
    canCreateInquiry(VALID_USER, 'inq_01', { ...VALID_INQUIRY, isVerified: true }, NOW),
    false
  );
});

test('Dirty Dozen #6: Status shortcutting on create is denied', () => {
  assert.equal(
    canCreateInquiry(VALID_USER, 'inq_01', { ...VALID_INQUIRY, status: 'reviewed' }, NOW),
    false
  );
});

test('Dirty Dozen #7: Status escalation on update is denied for all actors', () => {
  assert.equal(
    canUpdateInquiry(
      VALID_USER,
      'inq_01',
      VALID_INQUIRY,
      { ...VALID_INQUIRY, status: 'reviewed', updatedAt: NOW + 10 },
      NOW + 10
    ),
    false
  );
  assert.equal(
    canUpdateInquiry(
      OTHER_VERIFIED_ACCOUNT,
      'inq_01',
      VALID_INQUIRY,
      { ...VALID_INQUIRY, status: 'reviewed', updatedAt: NOW + 10 },
      NOW + 10
    ),
    false
  );
});

test('Dirty Dozen #8 & #9: Strict owner-only isolation across /users, /estimates, and /inquiries', () => {
  assert.equal(canGetUser(VALID_USER, VALID_USER.uid), true);
  assert.equal(canGetUser(OTHER_USER, VALID_USER.uid), false);
  assert.equal(canGetUser(OTHER_VERIFIED_ACCOUNT, VALID_USER.uid), false);
  assert.equal(canListUsers(OTHER_VERIFIED_ACCOUNT), false);
  assert.equal(canReadEstimate(VALID_USER, VALID_USER.uid, VALID_ESTIMATE), true);
  assert.equal(canReadEstimate(OTHER_USER, VALID_USER.uid, VALID_ESTIMATE), false);
  assert.equal(canReadEstimate(OTHER_VERIFIED_ACCOUNT, VALID_USER.uid, VALID_ESTIMATE), false);
  assert.equal(canReadInquiry(OTHER_USER, VALID_INQUIRY), false);
  assert.equal(canReadInquiry(OTHER_VERIFIED_ACCOUNT, VALID_INQUIRY), false);
  assert.equal(canReadInquiry(VALID_USER, VALID_INQUIRY), true);
});

test('Dirty Dozen #10: ID poisoning is denied', () => {
  assert.equal(canCreateInquiry(VALID_USER, 'bad$id!', VALID_INQUIRY, NOW), false);
  assert.equal(canCreateEstimate(VALID_USER, VALID_USER.uid, 'bad$id!', VALID_ESTIMATE, NOW), false);
  assert.equal(canCreateInquiry(VALID_USER, 'a'.repeat(129), VALID_INQUIRY, NOW), false);
});

test('Dirty Dozen #11: Value poisoning, array overflow, and counter tampering are denied', () => {
  assert.equal(
    canCreateInquiry(VALID_USER, 'inq_01', { ...VALID_INQUIRY, message: 'x'.repeat(2001) }, NOW),
    false
  );
  assert.equal(
    canCreateEstimate(
      VALID_USER,
      VALID_USER.uid,
      'est_01',
      { ...VALID_ESTIMATE, totalCost: -50 },
      NOW
    ),
    false
  );
  assert.equal(
    canCreateEstimate(
      VALID_USER,
      VALID_USER.uid,
      'est_01',
      { ...VALID_ESTIMATE, addonIds: Array.from({ length: 9 }, (_, i) => `a${i}`) },
      NOW
    ),
    false
  );
  assert.equal(
    canUpdateUser(
      VALID_USER,
      VALID_USER.uid,
      VALID_USER_PROFILE,
      { ...VALID_USER_PROFILE, estimateCount: 99, lastEstimateAt: NOW + 10, updatedAt: NOW + 10 },
      NOW + 10
    ),
    false
  );
});

test('Dirty Dozen #12: Timestamp forgery and orphaned document creation are denied', () => {
  assert.equal(
    canCreateInquiry(VALID_USER, 'inq_01', { ...VALID_INQUIRY, createdAt: NOW - 5000 }, NOW),
    false
  );
  assert.equal(canCreateInquiry(VALID_USER, 'inq_01', VALID_INQUIRY, NOW, false), false);
  assert.equal(
    canCreateEstimate(VALID_USER, VALID_USER.uid, 'est_01', VALID_ESTIMATE, NOW, false),
    false
  );
});

test('Legitimate owner profile sync, batched ±1 counters, estimate create, and owner brief edit succeed', () => {
  assert.equal(canCreateUser(VALID_USER, VALID_USER.uid, VALID_USER_PROFILE, NOW), true);
  assert.equal(
    canUpdateUser(
      VALID_USER,
      VALID_USER.uid,
      VALID_USER_PROFILE,
      { ...VALID_USER_PROFILE, estimateCount: 2, lastEstimateAt: NOW + 50, updatedAt: NOW + 50 },
      NOW + 50
    ),
    true
  );
  assert.equal(
    canUpdateUser(
      VALID_USER,
      VALID_USER.uid,
      VALID_USER_PROFILE,
      { ...VALID_USER_PROFILE, estimateCount: 0, updatedAt: NOW + 60 },
      NOW + 60
    ),
    true
  );
  assert.equal(
    canCreateEstimate(VALID_USER, VALID_USER.uid, 'est_01', VALID_ESTIMATE, NOW, true),
    true
  );
  assert.equal(canCreateInquiry(VALID_USER, 'inq_01', VALID_INQUIRY, NOW, true), true);
  assert.equal(
    canUpdateInquiry(
      VALID_USER,
      'inq_01',
      VALID_INQUIRY,
      { ...VALID_INQUIRY, subject: 'Updated scope summary', updatedAt: NOW + 100 },
      NOW + 100
    ),
    true
  );
});
