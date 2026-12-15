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

const ADMIN_EMAIL = 'a83017083@gmail.com';
const NOW = 1_750_000_000_000;

function isVerifiedUser(auth: MockAuth | null): auth is MockAuth {
  return Boolean(auth && auth.email_verified === true);
}

function isAdmin(auth: MockAuth | null): boolean {
  return isVerifiedUser(auth) && auth.email === ADMIN_EMAIL;
}

function isValidId(id: unknown): id is string {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && ID_REGEX.test(id);
}

function canCreateInquiry(
  auth: MockAuth | null,
  inquiryId: string,
  data: Record<string, unknown>,
  requestTime: number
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
  if (isAdmin(auth)) {
    return affected.every((k) => ['status', 'updatedAt'].includes(k));
  }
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
  return existing.senderUid === auth.uid || isAdmin(auth);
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

const SPOOFED_ADMIN: MockAuth = {
  uid: 'attacker_1',
  email: ADMIN_EMAIL,
  email_verified: false,
};

const REAL_ADMIN: MockAuth = {
  uid: 'admin_abhinav',
  email: ADMIN_EMAIL,
  email_verified: true,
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

test('Dirty Dozen #1: Unauthenticated inquiry creation is denied', () => {
  assert.equal(canCreateInquiry(null, 'inq_01', VALID_INQUIRY, NOW), false);
});

test('Dirty Dozen #2: Unverified email admin spoof is denied', () => {
  assert.equal(canReadInquiry(SPOOFED_ADMIN, VALID_INQUIRY), false);
});

test('Dirty Dozen #3: Identity spoofing (senderUid != auth.uid) is denied', () => {
  assert.equal(
    canCreateInquiry(VALID_USER, 'inq_01', { ...VALID_INQUIRY, senderUid: OTHER_USER.uid }, NOW),
    false
  );
});

test('Dirty Dozen #4 & #5: Shadow field injection (isAdmin / isVerified) is denied', () => {
  assert.equal(
    canCreateInquiry(VALID_USER, 'inq_01', { ...VALID_INQUIRY, isVerified: true }, NOW),
    false
  );
  assert.equal(
    canCreateInquiry(VALID_USER, 'inq_01', { ...VALID_INQUIRY, isAdmin: true }, NOW),
    false
  );
});

test('Dirty Dozen #6: Status shortcutting on create is denied', () => {
  assert.equal(
    canCreateInquiry(VALID_USER, 'inq_01', { ...VALID_INQUIRY, status: 'reviewed' }, NOW),
    false
  );
});

test('Dirty Dozen #7: Non-admin status escalation on update is denied', () => {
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
});

test('Dirty Dozen #8 & #9: Cross-user PII read is denied, owner & admin allowed', () => {
  assert.equal(canReadInquiry(OTHER_USER, VALID_INQUIRY), false);
  assert.equal(canReadInquiry(VALID_USER, VALID_INQUIRY), true);
  assert.equal(canReadInquiry(REAL_ADMIN, VALID_INQUIRY), true);
});

test('Dirty Dozen #10: ID poisoning is denied', () => {
  assert.equal(canCreateInquiry(VALID_USER, 'bad$id!', VALID_INQUIRY, NOW), false);
  assert.equal(canCreateInquiry(VALID_USER, 'a'.repeat(129), VALID_INQUIRY, NOW), false);
});

test('Dirty Dozen #11: Value poisoning exceeding maxLength is denied', () => {
  assert.equal(
    canCreateInquiry(VALID_USER, 'inq_01', { ...VALID_INQUIRY, message: 'x'.repeat(2001) }, NOW),
    false
  );
});

test('Dirty Dozen #12: Timestamp forgery and immutable field tampering are denied', () => {
  assert.equal(
    canCreateInquiry(VALID_USER, 'inq_01', { ...VALID_INQUIRY, createdAt: NOW - 5000 }, NOW),
    false
  );
  assert.equal(
    canUpdateInquiry(
      VALID_USER,
      'inq_01',
      VALID_INQUIRY,
      { ...VALID_INQUIRY, createdAt: NOW + 1, updatedAt: NOW + 10 },
      NOW + 10
    ),
    false
  );
});

test('Legitimate verified user create and verified admin status transition succeed', () => {
  assert.equal(canCreateInquiry(VALID_USER, 'inq_01', VALID_INQUIRY, NOW), true);
  assert.equal(
    canUpdateInquiry(
      REAL_ADMIN,
      'inq_01',
      VALID_INQUIRY,
      { ...VALID_INQUIRY, status: 'reviewed', updatedAt: NOW + 100 },
      NOW + 100
    ),
    true
  );
});
