import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getCountFromServer,
  getDoc,
  getDocFromServer,
  getDocs,
  initializeFirestore,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { EstimatorCurrency, EstimatorTrackId } from './utils/clientEstimator';

const configuredDatabaseId =
  'firestoreDatabaseId' in firebaseConfig &&
  typeof (firebaseConfig as { firestoreDatabaseId?: unknown }).firestoreDatabaseId === 'string'
    ? (firebaseConfig as { firestoreDatabaseId: string }).firestoreDatabaseId
    : undefined;

const app = initializeApp(firebaseConfig);
export const db = initializeFirestore(
  app,
  {
    experimentalAutoDetectLongPolling: true,
    ignoreUndefinedProperties: true,
  },
  configuredDatabaseId
);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// In-session cache of known profile existence to avoid redundant pre-write getDoc() reads
const verifiedProfileExistsCache = new Set<string>();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    const message = error instanceof Error ? error.message : String(error);
    // Expected when global default-deny rules reject unauthenticated test reads
    if (code === 'permission-denied') return;
    // Ignore transient offline/network drops in preview iframes or spotty connections
    if (
      code === 'unavailable' ||
      (typeof navigator !== 'undefined' && navigator.onLine === false)
    ) {
      return;
    }
    if (message.includes('the client is offline')) {
      console.warn('Firestore connection could not be established immediately; operating with automatic retry.');
    }
  }
}

void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  const user = credential.user;
  if (user.emailVerified && user.email) {
    await syncUserProfile(user);
  }
  return user;
}

export async function signOutUser(): Promise<void> {
  if (auth.currentUser?.uid) {
    verifiedProfileExistsCache.delete(auth.currentUser.uid);
  }
  await signOut(auth);
}

function buildSafeProfileFields(user: User) {
  const safeEmail = (user.email || '').trim().slice(0, 160);
  const safeName = (user.displayName || safeEmail.split('@')[0] || 'Visitor').trim().slice(0, 100);
  const safePhoto = user.photoURL ? user.photoURL.trim().slice(0, 500) : undefined;
  return { safeName, safeEmail, safePhoto };
}

/**
 * Persists authenticated user profile strictly matching UserProfile blueprint bounds.
 * Skips no-op writes when stored profile fields already match Auth metadata.
 */
export async function syncUserProfile(
  user: User
): Promise<'created' | 'updated' | 'unchanged'> {
  if (!user.emailVerified || !user.email) return 'unchanged';
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const { safeName, safeEmail, safePhoto } = buildSafeProfileFields(user);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        displayName: safeName,
        email: safeEmail,
        inquiryCount: 0,
        estimateCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safePhoto) {
        payload.photoURL = safePhoto;
      }
      await setDoc(ref, payload);
      verifiedProfileExistsCache.add(user.uid);
      return 'created';
    }

    verifiedProfileExistsCache.add(user.uid);
    const current = snap.data() as {
      displayName?: string;
      email?: string;
      photoURL?: string;
    };
    const unchanged =
      current.displayName === safeName &&
      current.email === safeEmail &&
      (safePhoto ? current.photoURL === safePhoto : true);

    if (unchanged) {
      return 'unchanged';
    }

    const updates: Record<string, unknown> = {
      displayName: safeName,
      email: safeEmail,
      updatedAt: serverTimestamp(),
    };
    if (safePhoto) {
      updates.photoURL = safePhoto;
    }
    await updateDoc(ref, updates);
    return 'updated';
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export interface UserAccountCounters {
  inquiryCount: number;
  estimateCount: number;
}

/**
 * Reads the caller's single `/users/{uid}` document (1 read unit) for aggregate counters
 * instead of scanning subcollections on mount.
 */
export async function getUserAccountCounters(user: User): Promise<UserAccountCounters> {
  const userPath = `users/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (!snap.exists()) {
      return { inquiryCount: 0, estimateCount: 0 };
    }
    verifiedProfileExistsCache.add(user.uid);
    const data = snap.data() as { inquiryCount?: number; estimateCount?: number };
    return {
      inquiryCount: typeof data.inquiryCount === 'number' ? data.inquiryCount : 0,
      estimateCount: typeof data.estimateCount === 'number' ? data.estimateCount : 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }
}

export interface SavedClientEstimate {
  id: string;
  ownerUid: string;
  clientLabel: string;
  trackId: EstimatorTrackId;
  addonIds: string[];
  currency: EstimatorCurrency;
  totalCost: number;
  weeklyManualHours: number;
  rushDelivery: boolean;
  timelineLabel: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CreateClientEstimateInput {
  clientLabel: string;
  trackId: EstimatorTrackId;
  addonIds: string[];
  currency: EstimatorCurrency;
  totalCost: number;
  weeklyManualHours: number;
  rushDelivery: boolean;
  timelineLabel: string;
}

/**
 * Atomically writes a ClientEstimate document under `/users/{uid}/estimates/{estimateId}`
 * and increments `estimateCount` on `/users/{uid}` in a single `writeBatch`.
 * Reuses cached profile existence to avoid an extra read when already synced.
 */
export async function saveClientEstimateBatched(
  user: User,
  input: CreateClientEstimateInput
): Promise<string> {
  if (!user.emailVerified || !user.email) {
    throw new Error('Verified email required to save estimates.');
  }

  const userRef = doc(db, 'users', user.uid);
  const estimateRef = doc(collection(db, 'users', user.uid, 'estimates'));
  const estimatePath = `users/${user.uid}/estimates/${estimateRef.id}`;

  try {
    let profileExists = verifiedProfileExistsCache.has(user.uid);
    if (!profileExists) {
      const userSnap = await getDoc(userRef);
      profileExists = userSnap.exists();
      if (profileExists) verifiedProfileExistsCache.add(user.uid);
    }

    const batch = writeBatch(db);
    if (!profileExists) {
      const { safeName, safeEmail, safePhoto } = buildSafeProfileFields(user);
      const profilePayload: Record<string, unknown> = {
        uid: user.uid,
        displayName: safeName,
        email: safeEmail,
        inquiryCount: 0,
        estimateCount: 1,
        lastEstimateAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safePhoto) {
        profilePayload.photoURL = safePhoto;
      }
      batch.set(userRef, profilePayload);
    } else {
      batch.update(userRef, {
        estimateCount: increment(1),
        lastEstimateAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const cleanAddons = Array.from(new Set(input.addonIds))
      .slice(0, 8)
      .map((id) => id.trim().slice(0, 60))
      .filter(Boolean);

    batch.set(estimateRef, {
      ownerUid: user.uid,
      clientLabel: input.clientLabel.trim().slice(0, 100) || 'Client Project Estimate',
      trackId: input.trackId,
      addonIds: cleanAddons,
      currency: input.currency,
      totalCost: Math.max(1, Math.min(10_000_000, Math.round(input.totalCost))),
      weeklyManualHours: Math.max(1, Math.min(168, Math.round(input.weeklyManualHours))),
      rushDelivery: Boolean(input.rushDelivery),
      timelineLabel: input.timelineLabel.trim().slice(0, 40) || '7–12 days',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    verifiedProfileExistsCache.add(user.uid);
    return estimateRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, estimatePath);
  }
}

/**
 * Deletes a saved client estimate and atomically decrements `estimateCount`
 * on `/users/{uid}` in a single `writeBatch`.
 */
export async function deleteClientEstimateBatched(
  user: User,
  estimateId: string,
  knownEstimateCount?: number
): Promise<void> {
  const estimateRef = doc(db, 'users', user.uid, 'estimates', estimateId);
  const estimatePath = `users/${user.uid}/estimates/${estimateId}`;

  try {
    let count = knownEstimateCount;
    if (typeof count !== 'number') {
      const userSnap = await getDoc(doc(db, 'users', user.uid));
      count = userSnap.exists()
        ? (userSnap.data() as { estimateCount?: number }).estimateCount
        : undefined;
    }

    if (typeof count === 'number' && count > 0) {
      const batch = writeBatch(db);
      batch.delete(estimateRef);
      batch.update(doc(db, 'users', user.uid), {
        estimateCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return;
    }

    await deleteDoc(estimateRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, estimatePath);
  }
}

export interface PaginatedResult<T> {
  items: T[];
  lastDoc: QueryDocumentSnapshot | null;
  hasMore: boolean;
}

/**
 * Cursor-paginated query for the signed-in user's own `/users/{uid}/estimates` subcollection.
 * Uses deterministic `(createdAt DESC, __name__ DESC)` ordering and `limit(pageSize + 1)`
 * so the UI never reads more documents than one page.
 */
export async function fetchUserEstimatesPage(
  user: User,
  options: {
    pageSize?: number;
    currency?: EstimatorCurrency;
    cursor?: QueryDocumentSnapshot | null;
  } = {}
): Promise<PaginatedResult<SavedClientEstimate>> {
  const uid = user.uid;
  const pageSize = Math.max(1, Math.min(25, options.pageSize ?? 5));
  const estimatesPath = `users/${uid}/estimates`;

  try {
    const constraints: QueryConstraint[] = [where('ownerUid', '==', uid)];
    if (options.currency) {
      constraints.push(where('currency', '==', options.currency));
    }
    constraints.push(orderBy('createdAt', 'desc'), orderBy(documentId(), 'desc'));
    if (options.cursor) {
      constraints.push(startAfter(options.cursor));
    }
    constraints.push(limit(pageSize + 1));

    const snap = await getDocs(query(collection(db, estimatesPath), ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    const items: SavedClientEstimate[] = pageDocs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SavedClientEstimate, 'id'>),
    }));

    return {
      items,
      lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, estimatesPath);
  }
}

/**
 * Reads aggregate estimate count via `getCountFromServer` without downloading document bodies.
 */
export async function fetchUserEstimateCount(user: User): Promise<number> {
  const estimatesPath = `users/${user.uid}/estimates`;
  try {
    const q = query(collection(db, estimatesPath), where('ownerUid', '==', user.uid));
    const agg = await getCountFromServer(q);
    return agg.data().count;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, estimatesPath);
  }
}

export interface CreateInquiryInput {
  name: string;
  email: string;
  topic?: string;
  subject: string;
  message: string;
  aiTrack?: string;
  aiImpactScore?: number;
  aiReady?: boolean;
}

export interface OwnerInquiryRecord extends CreateInquiryInput {
  id: string;
  senderUid: string;
  status: 'new' | 'reviewed' | 'archived';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

/**
 * Cursor-paginated owner-only query on `/inquiries` scoped strictly by `senderUid == user.uid`.
 */
export async function fetchUserInquiriesPage(
  user: User,
  options: {
    pageSize?: number;
    status?: 'new' | 'reviewed' | 'archived';
    cursor?: QueryDocumentSnapshot | null;
  } = {}
): Promise<PaginatedResult<OwnerInquiryRecord>> {
  const pageSize = Math.max(1, Math.min(25, options.pageSize ?? 5));
  const path = 'inquiries';
  try {
    const constraints: QueryConstraint[] = [where('senderUid', '==', user.uid)];
    if (options.status) {
      constraints.push(where('status', '==', options.status));
    }
    constraints.push(orderBy('createdAt', 'desc'), orderBy(documentId(), 'desc'));
    if (options.cursor) {
      constraints.push(startAfter(options.cursor));
    }
    constraints.push(limit(pageSize + 1));

    const snap = await getDocs(query(collection(db, path), ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    const items: OwnerInquiryRecord[] = pageDocs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<OwnerInquiryRecord, 'id'>),
    }));

    return {
      items,
      lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Atomically creates an inquiry document and updates (or initializes) the sender's
 * compact profile activity summary (`inquiryCount`, `lastInquiryAt`) in a single writeBatch.
 */
export async function createInquiryBatched(
  user: User,
  input: CreateInquiryInput
): Promise<string> {
  if (!user.emailVerified || !user.email) {
    throw new Error('Verified email required to save inquiry to Firestore.');
  }

  const userRef = doc(db, 'users', user.uid);
  const inquiryRef = doc(collection(db, 'inquiries'));
  const inquiryPath = `inquiries/${inquiryRef.id}`;

  try {
    let profileExists = verifiedProfileExistsCache.has(user.uid);
    if (!profileExists) {
      const userSnap = await getDoc(userRef);
      profileExists = userSnap.exists();
      if (profileExists) verifiedProfileExistsCache.add(user.uid);
    }

    const batch = writeBatch(db);
    if (!profileExists) {
      const { safeName, safeEmail, safePhoto } = buildSafeProfileFields(user);
      const profilePayload: Record<string, unknown> = {
        uid: user.uid,
        displayName: safeName,
        email: safeEmail,
        inquiryCount: 1,
        estimateCount: 0,
        lastInquiryAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safePhoto) {
        profilePayload.photoURL = safePhoto;
      }
      batch.set(userRef, profilePayload);
    } else {
      batch.update(userRef, {
        inquiryCount: increment(1),
        lastInquiryAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const inquiryPayload: Record<string, unknown> = {
      senderUid: user.uid,
      name: input.name.trim().slice(0, 100),
      email: input.email.trim().slice(0, 160),
      subject: input.subject.trim().slice(0, 140),
      message: input.message.trim().slice(0, 2000),
      status: 'new',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (input.topic && input.topic.trim()) {
      inquiryPayload.topic = input.topic.trim().slice(0, 80);
    }
    if (input.aiTrack && input.aiTrack.trim()) {
      inquiryPayload.aiTrack = input.aiTrack.trim().slice(0, 60);
    }
    if (typeof input.aiImpactScore === 'number' && Number.isFinite(input.aiImpactScore)) {
      inquiryPayload.aiImpactScore = Math.max(0, Math.min(100, input.aiImpactScore));
    }
    if (typeof input.aiReady === 'boolean') {
      inquiryPayload.aiReady = input.aiReady;
    }

    batch.set(inquiryRef, inquiryPayload);
    await batch.commit();
    verifiedProfileExistsCache.add(user.uid);
    return inquiryRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, inquiryPath);
  }
}

/**
 * Deletes an owner's inquiry and atomically decrements `inquiryCount` inside one writeBatch.
 */
export async function deleteInquiryBatched(
  user: User,
  inquiryId: string,
  senderUid: string,
  knownInquiryCount?: number
): Promise<void> {
  const inquiryRef = doc(db, 'inquiries', inquiryId);
  const inquiryPath = `inquiries/${inquiryId}`;

  try {
    if (user.uid === senderUid) {
      let currentCount = knownInquiryCount;
      if (typeof currentCount !== 'number') {
        const userSnap = await getDoc(doc(db, 'users', user.uid));
        currentCount = userSnap.exists()
          ? (userSnap.data() as { inquiryCount?: number }).inquiryCount
          : undefined;
      }

      if (typeof currentCount === 'number' && currentCount > 0) {
        const batch = writeBatch(db);
        batch.delete(inquiryRef);
        batch.update(doc(db, 'users', user.uid), {
          inquiryCount: increment(-1),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        return;
      }
    }

    await deleteDoc(inquiryRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, inquiryPath);
  }
}
