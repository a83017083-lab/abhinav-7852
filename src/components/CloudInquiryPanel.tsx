import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { type User } from 'firebase/auth';
import { Check, Inbox, LogIn, LogOut, Sparkles, Trash2 } from 'lucide-react';
import {
  OperationType,
  db,
  handleFirestoreError,
  isVerifiedAdmin,
  signInWithGoogle,
  signOutUser,
} from '../firebase';

export type InquiryStatus = 'new' | 'reviewed' | 'archived';

export interface StoredInquiry {
  id: string;
  senderUid: string;
  name: string;
  email: string;
  topic?: string;
  subject: string;
  message: string;
  status: InquiryStatus;
  aiTrack?: string;
  aiImpactScore?: number;
  aiReady?: boolean;
  createdAt?: Timestamp | null;
}

const TRACK_LABELS: Record<string, string> = {
  whatsapp_ai_agent: 'WhatsApp AI Agent',
  voice_ai_agent: 'AI Voice Agent',
  business_automation: 'Business Automation',
  customer_support_ai: 'Customer Support AI',
  web_application: 'Web Application',
  other: 'Custom AI Build',
};

interface CloudInquiryPanelProps {
  user: User | null;
  authReady: boolean;
}

export function CloudInquiryPanel({ user, authReady }: CloudInquiryPanelProps) {
  const [inquiries, setInquiries] = useState<StoredInquiry[]>([]);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const isAdmin = isVerifiedAdmin(user);
  const uid = user?.uid;
  const emailVerified = Boolean(user?.emailVerified);

  useEffect(() => {
    if (!authReady || !uid || !emailVerified) {
      setInquiries([]);
      return;
    }

    const pathForList = 'inquiries';
    const q = isAdmin
      ? query(collection(db, pathForList), orderBy('createdAt', 'desc'), limit(30))
      : query(collection(db, pathForList), where('senderUid', '==', uid), limit(20));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const rows: StoredInquiry[] = snapshot.docs.map((snap) => ({
          id: snap.id,
          ...(snap.data() as Omit<StoredInquiry, 'id'>),
        }));
        rows.sort((a, b) => {
          const at = a.createdAt?.toMillis?.() ?? 0;
          const bt = b.createdAt?.toMillis?.() ?? 0;
          return bt - at;
        });
        setInquiries(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, pathForList);
      }
    );

    return unsubscribe;
  }, [authReady, uid, emailVerified, isAdmin]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const msg =
        err instanceof Error && !err.message.includes('popup-closed-by-user')
          ? 'Could not complete Google Sign-In. Please try again.'
          : null;
      setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    try {
      await signOutUser();
    } catch {
      setAuthError('Could not sign out right now.');
    }
  };

  const handleStatusChange = async (inquiryId: string, nextStatus: InquiryStatus) => {
    setBusyId(inquiryId);
    const docPath = `inquiries/${inquiryId}`;
    try {
      await updateDoc(doc(db, 'inquiries', inquiryId), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (inquiryId: string) => {
    setBusyId(inquiryId);
    const docPath = `inquiries/${inquiryId}`;
    try {
      await deleteDoc(doc(db, 'inquiries', inquiryId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, docPath);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mt-7 rounded-[20px] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--accent)]">
            <Inbox className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <p className="font-mono text-[10px] tracking-[0.14em] text-[var(--accent)] uppercase">
              {user
                ? isAdmin
                  ? 'Owner Cloud Inbox'
                  : 'Your Saved Inquiries'
                : 'Direct Cloud Delivery'}
            </p>
            <p className="text-xs leading-relaxed text-[var(--muted)]">
              {user
                ? `Signed in as ${user.displayName || user.email}`
                : 'Sign in with Google to send & track your brief directly in Firestore'}
            </p>
          </div>
        </div>

        {user ? (
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-1.5 text-[11px] font-medium text-[var(--ink-soft)] transition-colors hover:border-[var(--accent)] hover:text-[var(--ink)]"
          >
            <LogOut className="h-3 w-3" />
            <span>Sign out</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSignIn}
            disabled={authLoading}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/50 bg-[var(--accent-soft)] px-4 py-1.5 text-[11px] font-medium text-[var(--accent)] transition-colors hover:bg-[var(--sun)] hover:text-[var(--on-sun)] disabled:opacity-60"
          >
            <LogIn className="h-3 w-3" />
            <span>{authLoading ? 'Signing in...' : 'Sign in with Google'}</span>
          </button>
        )}
      </div>

      {authError && (
        <p role="alert" className="mt-3 text-xs text-red-700 dark:text-red-400">
          {authError}
        </p>
      )}

      {user && inquiries.length > 0 && (
        <div className="mt-4 space-y-2.5 border-t border-[var(--border)] pt-4">
          {inquiries.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--ink)]">{item.subject}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                    {item.name} · {item.email}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-mono text-[9.5px] uppercase ${
                      item.status === 'reviewed'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : item.status === 'archived'
                          ? 'bg-white/10 text-[var(--muted)]'
                          : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    }`}
                  >
                    {item.status}
                  </span>

                  {(isAdmin || item.status === 'new') && (
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleDelete(item.id)}
                      aria-label={`Delete inquiry ${item.subject}`}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--muted)] transition-colors hover:bg-red-500/10 hover:text-red-400 disabled:opacity-40"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--ink-soft)]">
                {item.message}
              </p>

              {(item.aiTrack || typeof item.aiImpactScore === 'number') && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-[10px] text-[var(--accent)]">
                  <Sparkles className="h-3 w-3" />
                  {item.aiTrack && <span>{TRACK_LABELS[item.aiTrack] || item.aiTrack}</span>}
                  {typeof item.aiImpactScore === 'number' && (
                    <span>· Impact {item.aiImpactScore}/100</span>
                  )}
                </div>
              )}

              {isAdmin && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[var(--border)] pt-2.5">
                  {(['new', 'reviewed', 'archived'] as InquiryStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={busyId === item.id || item.status === st}
                      onClick={() => handleStatusChange(item.id, st)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[9.5px] uppercase transition-colors ${
                        item.status === st
                          ? 'border-[var(--sun)] bg-[var(--sun)] text-[var(--on-sun)]'
                          : 'border-[var(--border-strong)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {item.status === st && <Check className="h-2.5 w-2.5" />}
                      <span>{st}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {user && inquiries.length === 0 && (
        <p className="mt-3 border-t border-[var(--border)] pt-3 text-xs text-[var(--muted)]">
          {isAdmin
            ? 'No cloud inquiries received yet.'
            : 'No inquiries submitted yet. Send a message on the right to save it here.'}
        </p>
      )}
    </div>
  );
}
