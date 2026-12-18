import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import {
  ArrowRight,
  Bookmark,
  Calculator,
  Check,
  Clock,
  Loader2,
  LogOut,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  ESTIMATOR_ADDONS,
  ESTIMATOR_TRACKS,
  calculateClientEstimate,
  formatCurrencyAmount,
  type ClientEstimateBreakdown,
  type EstimatorCurrency,
  type EstimatorTrackId,
} from '../utils/clientEstimator';
import {
  auth,
  deleteClientEstimateBatched,
  fetchUserEstimatesPage,
  getUserAccountCounters,
  saveClientEstimateBatched,
  signInWithGoogle,
  signOutUser,
  syncUserProfile,
  type SavedClientEstimate,
} from '../firebase';
import { Reveal, RevealLine, SpotlightCard } from './MotionPrimitives';

interface ClientEstimatorSectionProps {
  onApplyEstimate: (estimate: ClientEstimateBreakdown) => void;
}

const ESTIMATES_PAGE_SIZE = 3;

export const ClientEstimatorSection: React.FC<ClientEstimatorSectionProps> = ({
  onApplyEstimate,
}) => {
  const [trackId, setTrackId] = useState<EstimatorTrackId>('whatsapp_voice_agent');
  const [addonIds, setAddonIds] = useState<string[]>(['crm_sheets_sync']);
  const [currency, setCurrency] = useState<EstimatorCurrency>('INR');
  const [weeklyManualHours, setWeeklyManualHours] = useState<number>(15);
  const [rushDelivery, setRushDelivery] = useState<boolean>(false);

  // Optional Firestore saved quotes state (strictly owner-scoped, paginated)
  const [user, setUser] = useState<User | null>(null);
  const [showSavedPanel, setShowSavedPanel] = useState(false);
  const [clientLabel, setClientLabel] = useState('');
  const [savedEstimates, setSavedEstimates] = useState<SavedClientEstimate[]>([]);
  const [totalSavedCount, setTotalSavedCount] = useState<number | null>(null);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [savingQuote, setSavingQuote] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser && nextUser.emailVerified ? nextUser : null);
      if (!nextUser) {
        setSavedEstimates([]);
        setTotalSavedCount(null);
        setLastDoc(null);
        setHasMore(false);
      }
    });
    return unsub;
  }, []);

  const estimate = useMemo(
    () =>
      calculateClientEstimate({
        trackId,
        addonIds,
        currency,
        weeklyManualHours,
        rushDelivery,
      }),
    [trackId, addonIds, currency, weeklyManualHours, rushDelivery]
  );

  const toggleAddon = (id: string) => {
    setAddonIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const loadFirstPage = useCallback(async (activeUser: User) => {
    setLoadingSaved(true);
    setCloudError(null);
    try {
      const [counters, page] = await Promise.all([
        getUserAccountCounters(activeUser),
        fetchUserEstimatesPage(activeUser, { pageSize: ESTIMATES_PAGE_SIZE }),
      ]);
      setTotalSavedCount(counters.estimateCount);
      setSavedEstimates(page.items);
      setLastDoc(page.lastDoc);
      setHasMore(page.hasMore);
    } catch {
      setCloudError('Could not load your saved estimates right now.');
    } finally {
      setLoadingSaved(false);
    }
  }, []);

  useEffect(() => {
    if (showSavedPanel && user) {
      void loadFirstPage(user);
    }
  }, [showSavedPanel, user, loadFirstPage]);

  const handleLoadMore = async () => {
    if (!user || !lastDoc || loadingMore) return;
    setLoadingMore(true);
    setCloudError(null);
    try {
      const page = await fetchUserEstimatesPage(user, {
        pageSize: ESTIMATES_PAGE_SIZE,
        cursor: lastDoc,
      });
      setSavedEstimates((prev) => [...prev, ...page.items]);
      setLastDoc(page.lastDoc);
      setHasMore(page.hasMore);
    } catch {
      setCloudError('Could not load the next page of estimates.');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSaveEstimateToCloud = async () => {
    setCloudError(null);
    setCloudNotice(null);
    let activeUser = user;
    if (!activeUser) {
      try {
        activeUser = await signInWithGoogle();
        setUser(activeUser);
      } catch {
        setCloudError('Sign-in cancelled or blocked. You can still send this estimate directly.');
        return;
      }
    }

    setSavingQuote(true);
    try {
      await syncUserProfile(activeUser);
      const labelToSave =
        clientLabel.trim().slice(0, 100) || `${estimate.track.title} Estimate`;
      await saveClientEstimateBatched(activeUser, {
        clientLabel: labelToSave,
        trackId,
        addonIds,
        currency,
        totalCost: estimate.totalCost,
        weeklyManualHours,
        rushDelivery,
        timelineLabel: estimate.timelineLabel,
      });
      setClientLabel('');
      setShowSavedPanel(true);
      setCloudNotice('Saved to your account.');
      await loadFirstPage(activeUser);
    } catch {
      setCloudError('Unable to save estimate right now.');
    } finally {
      setSavingQuote(false);
    }
  };

  const handleDeleteSaved = async (estimateId: string) => {
    if (!user || deletingId) return;
    setDeletingId(estimateId);
    setCloudError(null);
    try {
      await deleteClientEstimateBatched(
        user,
        estimateId,
        totalSavedCount ?? undefined
      );
      setSavedEstimates((prev) => prev.filter((item) => item.id !== estimateId));
      setTotalSavedCount((prev) => (typeof prev === 'number' && prev > 0 ? prev - 1 : prev));
    } catch {
      setCloudError('Could not delete that estimate.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleLoadSaved = (saved: SavedClientEstimate) => {
    setTrackId(saved.trackId);
    setAddonIds(saved.addonIds || []);
    setCurrency(saved.currency);
    setWeeklyManualHours(saved.weeklyManualHours);
    setRushDelivery(Boolean(saved.rushDelivery));
    setCloudNotice(`Loaded "${saved.clientLabel}" into calculator.`);
  };

  return (
    <div id="client-estimator" data-testid="client-estimator" className="mt-20">
      <div className="mx-auto max-w-2xl text-center">
        <Reveal y={14}>
          <p className="font-mono text-[10.5px] tracking-[0.18em] text-[var(--accent)] uppercase">
            Client Estimator
          </p>
        </Reveal>
        <h3 className="font-serif-editorial mt-2 text-4xl leading-[1.06] text-[var(--ink)] sm:text-5xl">
          <RevealLine delay={0.08}>
            Scope &amp; cost <em className="italic text-[var(--accent)]">calculator.</em>
          </RevealLine>
        </h3>
        <Reveal delay={0.14} y={14}>
          <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
            Planning an AI agent or automation project? Select your build track and modules to see
            an instant cost, timeline, and milestone breakdown before we talk.
          </p>
        </Reveal>
      </div>

      <Reveal delay={0.1} y={20} className="mt-9">
        <SpotlightCard interactive={false} className="p-6 sm:p-9">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left Configuration Column */}
            <div className="space-y-7 lg:col-span-7">
              {/* Step 1: Build Track */}
              <div>
                <p className="font-mono text-[10px] tracking-[0.16em] text-[var(--accent)] uppercase">
                  01 · Select Build Track
                </p>
                <div
                  role="radiogroup"
                  aria-label="Build track"
                  className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3"
                >
                  {ESTIMATOR_TRACKS.map((track) => {
                    const selected = track.id === trackId;
                    const priceText = formatCurrencyAmount(
                      currency === 'INR' ? track.baseInr : track.baseUsd,
                      currency
                    );
                    return (
                      <button
                        key={track.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setTrackId(track.id)}
                        className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-all ${
                          selected
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:border-[var(--accent)]/60'
                        }`}
                      >
                        <div>
                          <p className="text-sm font-semibold text-[var(--ink)]">
                            {track.title}
                          </p>
                          <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
                            {track.tagline}
                          </p>
                        </div>
                        <p className="mt-3 font-mono text-xs font-medium text-[var(--accent)] tabular-nums">
                          From {priceText}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Modules & Integrations */}
              <div>
                <p className="font-mono text-[10px] tracking-[0.16em] text-[var(--accent)] uppercase">
                  02 · Add Modules &amp; Integrations
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {ESTIMATOR_ADDONS.map((addon) => {
                    const active = addonIds.includes(addon.id);
                    const addonPrice = formatCurrencyAmount(
                      currency === 'INR' ? addon.priceInr : addon.priceUsd,
                      currency
                    );
                    return (
                      <button
                        key={addon.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleAddon(addon.id)}
                        className={`flex items-start justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:border-[var(--accent)]/55'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--ink)]">{addon.label}</p>
                          <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted)]">
                            {addon.detail}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          <span
                            aria-hidden="true"
                            className={`inline-flex h-5 w-5 items-center justify-center rounded-md border ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-sun)]'
                                : 'border-[var(--border-strong)] bg-[var(--surface)] text-transparent'
                            }`}
                          >
                            <Check className="h-3 w-3" />
                          </span>
                          <span className="font-mono text-[11px] text-[var(--ink-soft)] tabular-nums">
                            +{addonPrice}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Manual Hours & Delivery Speed */}
              <div className="grid grid-cols-1 gap-4 border-t border-[var(--border)] pt-5 sm:grid-cols-2">
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="estimator-hours-range"
                      className="font-mono text-[10px] tracking-[0.14em] text-[var(--muted)] uppercase"
                    >
                      Manual Work / Week
                    </label>
                    <span className="font-mono text-xs font-semibold text-[var(--accent)] tabular-nums">
                      {weeklyManualHours} hrs
                    </span>
                  </div>
                  <input
                    id="estimator-hours-range"
                    type="range"
                    min={5}
                    max={60}
                    step={5}
                    value={weeklyManualHours}
                    onChange={(e) => setWeeklyManualHours(Number(e.target.value))}
                    className="mt-3 w-full accent-[var(--accent)]"
                  />
                  <div className="mt-1 flex justify-between font-mono text-[10px] text-[var(--muted)] tabular-nums">
                    <span>5 hrs</span>
                    <span>30 hrs</span>
                    <span>60 hrs</span>
                  </div>
                </div>

                <button
                  type="button"
                  aria-pressed={rushDelivery}
                  onClick={() => setRushDelivery((prev) => !prev)}
                  className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-all ${
                    rushDelivery
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border)] bg-[var(--bg-elevated)] hover:border-[var(--accent)]/55'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] text-[var(--accent)] uppercase">
                      <Zap className="h-3.5 w-3.5" />
                      <span>Priority Delivery</span>
                    </span>
                    <span className="font-mono text-[11px] text-[var(--ink-soft)] tabular-nums">
                      +25%
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
                    Compress build schedule by ~35% with dedicated sprint turnaround.
                  </p>
                </button>
              </div>
            </div>

            {/* Right Live Quote Summary ("Hisab") */}
            <div className="flex flex-col justify-between rounded-[22px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-6 lg:col-span-5">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.16em] text-[var(--accent)] uppercase">
                    <Calculator className="h-3.5 w-3.5" />
                    <span>Project Estimate</span>
                  </span>

                  {/* Currency Segmented Toggle */}
                  <div
                    role="group"
                    aria-label="Select currency"
                    className="inline-flex items-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] p-0.5"
                  >
                    {(['INR', 'USD'] as const).map((code) => {
                      const active = currency === code;
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => setCurrency(code)}
                          className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-medium whitespace-nowrap transition-colors ${
                            active
                              ? 'bg-[var(--sun)] text-[var(--on-sun)]'
                              : 'text-[var(--muted)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {code === 'INR' ? 'INR ₹' : 'USD $'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-5 border-b border-[var(--border)] pb-5">
                  <p
                    data-testid="estimate-total"
                    className="font-serif-editorial text-5xl leading-none text-[var(--ink)] tabular-nums"
                  >
                    {estimate.formattedTotal}
                  </p>
                  <p className="mt-2.5 inline-flex items-center gap-1.5 font-mono text-xs text-[var(--muted)] tabular-nums">
                    <Clock className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>Estimated delivery: {estimate.timelineLabel}</span>
                  </p>
                </div>

                {/* Estimated Time & Value Saved */}
                <div className="mt-4 grid grid-cols-2 gap-3 border-b border-[var(--border)] pb-4">
                  <div>
                    <p className="font-mono text-[10px] text-[var(--muted)] uppercase">
                      Time Saved / Mo
                    </p>
                    <p className="mt-1 font-mono text-base font-semibold text-[var(--accent)] tabular-nums">
                      ~{estimate.monthlyHoursSaved} hrs
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] text-[var(--muted)] uppercase">
                      Est. Payback
                    </p>
                    <p className="mt-1 font-mono text-base font-semibold text-[var(--ink)] tabular-nums">
                      ~{estimate.paybackWeeks} wks
                    </p>
                  </div>
                </div>

                {/* 3-Milestone Payment Split */}
                <div className="mt-4">
                  <p className="font-mono text-[10px] tracking-[0.14em] text-[var(--muted)] uppercase">
                    Milestone Split (40 / 40 / 20)
                  </p>
                  <ul className="mt-2.5 space-y-2 text-xs">
                    {estimate.milestones.map((m) => (
                      <li
                        key={m.label}
                        className="flex items-center justify-between gap-2 text-[var(--ink-soft)]"
                      >
                        <span>
                          {m.percent}% · {m.label}
                        </span>
                        <span className="font-mono font-medium text-[var(--ink)] tabular-nums">
                          {m.formattedAmount}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-6 space-y-3 border-t border-[var(--border)] pt-5">
                <button
                  type="button"
                  onClick={() => onApplyEstimate(estimate)}
                  className="btn-pill-solid flex h-11 w-full items-center justify-center gap-2 text-xs font-medium"
                >
                  <span>Use This Estimate in Inquiry</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>

                {/* Optional Owner-Only Cloud Quote Save (strictly inside estimator) */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowSavedPanel((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--muted)] hover:text-[var(--ink)]"
                  >
                    <Bookmark className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>
                      {showSavedPanel ? 'Hide Saved Quotes' : 'Save or Load Quotes'}
                      {typeof totalSavedCount === 'number' ? ` (${totalSavedCount})` : ''}
                    </span>
                  </button>

                  {user && (
                    <button
                      type="button"
                      onClick={() => void signOutUser()}
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--muted)] hover:text-[var(--ink)]"
                    >
                      <LogOut className="h-3 w-3" />
                      <span>Sign out</span>
                    </button>
                  )}
                </div>

                {showSavedPanel && (
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        maxLength={100}
                        value={clientLabel}
                        onChange={(e) => setClientLabel(e.target.value)}
                        placeholder="Label (e.g. Clinic WhatsApp Bot)"
                        aria-label="Estimate label"
                        className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] px-3 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--muted)]/60 focus:border-[var(--accent)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveEstimateToCloud()}
                        disabled={savingQuote}
                        className="btn-pill-ghost inline-flex h-8 shrink-0 items-center justify-center gap-1.5 px-3 text-[11px] font-medium whitespace-nowrap disabled:opacity-60"
                      >
                        {savingQuote ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Bookmark className="h-3 w-3 text-[var(--accent)]" />
                        )}
                        <span>{user ? 'Save Quote' : 'Sign in & Save'}</span>
                      </button>
                    </div>

                    {cloudNotice && (
                      <p className="mt-2 text-[11px] text-[var(--accent)]">{cloudNotice}</p>
                    )}
                    {cloudError && (
                      <p className="mt-2 text-[11px] text-red-400">{cloudError}</p>
                    )}

                    {user && (
                      <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-2.5">
                        {loadingSaved ? (
                          <p className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--muted)]">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            <span>Loading saved quotes...</span>
                          </p>
                        ) : savedEstimates.length === 0 ? (
                          <p className="font-mono text-[11px] text-[var(--muted)]">
                            No saved quotes yet.
                          </p>
                        ) : (
                          <>
                            {savedEstimates.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2"
                              >
                                <button
                                  type="button"
                                  onClick={() => handleLoadSaved(item)}
                                  className="min-w-0 flex-1 text-left"
                                >
                                  <p className="truncate text-xs font-medium text-[var(--ink)]">
                                    {item.clientLabel}
                                  </p>
                                  <p className="font-mono text-[10.5px] text-[var(--muted)] tabular-nums">
                                    {formatCurrencyAmount(item.totalCost, item.currency)} ·{' '}
                                    {item.timelineLabel}
                                  </p>
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete ${item.clientLabel}`}
                                  disabled={deletingId === item.id}
                                  onClick={() => void handleDeleteSaved(item.id)}
                                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--muted)] hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
                                >
                                  {deletingId === item.id ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                            ))}

                            {hasMore && (
                              <button
                                type="button"
                                onClick={() => void handleLoadMore()}
                                disabled={loadingMore}
                                className="w-full pt-1 text-center font-mono text-[11px] text-[var(--accent)] hover:underline disabled:opacity-50"
                              >
                                {loadingMore ? 'Loading...' : 'Load older quotes'}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </SpotlightCard>
      </Reveal>
    </div>
  );
};
