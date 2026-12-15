import React from 'react';
import { ArrowLeft, ArrowRight, Calendar, Clock, Layers } from 'lucide-react';
import { JOURNAL_ENTRIES, type JournalEntry } from '../data/portfolio';
import {
  EyebrowReveal,
  Reveal,
  RevealLine,
  ScrollParallax,
  SlotRollText,
  SpotlightCard,
} from './MotionPrimitives';

interface NotesPageProps {
  entries?: JournalEntry[];
  activeSlug: string | null;
  onSelectNote: (slug: string) => void;
  onBackToIndex: () => void;
  onNavigateContact: () => void;
}

export const NotesPage: React.FC<NotesPageProps> = ({
  entries,
  activeSlug,
  onSelectNote,
  onBackToIndex,
  onNavigateContact,
}) => {
  const list = entries && entries.length > 0 ? entries : JOURNAL_ENTRIES;
  const activeEntry = activeSlug
    ? list.find((e) => (e.slug || e.id) === activeSlug) || null
    : null;

  if (activeEntry) {
    const paragraphs =
      activeEntry.body && activeEntry.body.length > 0
        ? activeEntry.body
        : [activeEntry.summary];
    const otherEntries = list.filter((e) => e.id !== activeEntry.id).slice(0, 2);

    return (
      <section className="mx-auto max-w-[820px] px-5 pt-28 pb-24 sm:px-8 sm:pt-36">
        <button
          type="button"
          onClick={onBackToIndex}
          className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.14em] text-[var(--muted)] uppercase transition-colors hover:text-[var(--accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>All Notes</span>
        </button>

        <article className="mt-8">
          <div className="flex flex-wrap items-center gap-3 font-mono text-[10.5px] tracking-[0.14em] text-[var(--accent)] uppercase">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3 py-1">
              <Layers className="h-3 w-3" />
              <span>{activeEntry.topic}</span>
            </span>
            {activeEntry.publishedAt && (
              <span className="inline-flex items-center gap-1 text-[var(--muted)]">
                <Calendar className="h-3 w-3" />
                <span>{activeEntry.publishedAt}</span>
              </span>
            )}
            {activeEntry.readTime && (
              <span className="inline-flex items-center gap-1 text-[var(--muted)]">
                <Clock className="h-3 w-3" />
                <span>{activeEntry.readTime}</span>
              </span>
            )}
          </div>

          <h1 className="font-serif-editorial mt-5 text-4xl leading-[1.06] text-[var(--ink)] sm:text-6xl">
            <RevealLine delay={0.06}>{activeEntry.title}</RevealLine>
          </h1>

          <p className="mt-5 text-base leading-relaxed text-[var(--ink-soft)] sm:text-lg">
            {activeEntry.summary}
          </p>

          <div className="mt-8 space-y-5 border-t border-[var(--border)] pt-8 text-sm leading-8 text-[var(--muted)] sm:text-base">
            {paragraphs.map((paragraph, idx) => (
              <p key={idx}>{paragraph}</p>
            ))}
          </div>

          {activeEntry.notes.length > 0 && (
            <div className="mt-10 rounded-[22px] border border-[var(--border-strong)] bg-[var(--surface)] p-6 sm:p-7">
              <p className="font-mono text-[10.5px] tracking-[0.16em] text-[var(--accent)] uppercase">
                Key Takeaways
              </p>
              <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-[var(--ink-soft)]">
                {activeEntry.notes.map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Call to action */}
          <div className="mt-12 flex flex-col items-start justify-between gap-4 rounded-[24px] border border-[var(--border-strong)] bg-[var(--surface)] p-6 sm:flex-row sm:items-center sm:p-8">
            <div>
              <p className="font-mono text-[10px] tracking-[0.16em] text-[var(--accent)] uppercase">
                Building something similar?
              </p>
              <p className="font-serif-editorial mt-1.5 text-2xl text-[var(--ink)] sm:text-3xl">
                Let&apos;s design a workflow that actually{' '}
                <em className="italic text-[var(--accent)]">holds up.</em>
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateContact}
              className="btn-pill-solid inline-flex h-10 shrink-0 items-center gap-2 px-5 text-xs font-medium"
            >
              <span>Let&apos;s talk</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </article>

        {/* More Notes */}
        {otherEntries.length > 0 && (
          <div className="mt-16 border-t border-[var(--border)] pt-12">
            <p className="font-mono text-[10.5px] tracking-[0.16em] text-[var(--muted)] uppercase">
              More field notes
            </p>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {otherEntries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onSelectNote(entry.slug || entry.id)}
                  className="group rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent)]/60"
                >
                  <p className="font-mono text-[10px] tracking-[0.14em] text-[var(--accent)] uppercase">
                    {entry.topic}
                  </p>
                  <p className="font-serif-editorial mt-2 text-2xl leading-tight text-[var(--ink)] group-hover:text-[var(--accent)]">
                    {entry.title}
                  </p>
                  <p className="mt-2 line-clamp-2 text-xs text-[var(--muted)]">{entry.summary}</p>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    );
  }

  return (
    <section id="notes" className="mx-auto max-w-[1160px] px-5 pt-28 pb-24 sm:px-8 sm:pt-36">
      <div className="mx-auto max-w-2xl text-center">
        <EyebrowReveal>
          <p className="inline-flex items-center gap-3 font-mono text-[10.5px] uppercase">
            <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-[var(--accent)]">
              Chapter 04
            </span>
            <span className="text-[var(--muted)]">Notes</span>
          </p>
        </EyebrowReveal>

        <h1 className="font-serif-editorial mt-5 text-5xl leading-[1.02] text-[var(--ink)] sm:text-7xl">
          <RevealLine delay={0.08}>Short notes on</RevealLine>
          <RevealLine delay={0.18}>
            <em className="italic text-[var(--accent)]">building real AI.</em>
          </RevealLine>
        </h1>

        <Reveal delay={0.24} y={16}>
          <p className="mt-4 text-sm leading-relaxed text-[var(--muted)] sm:text-base">
            Field notes on webhooks, n8n workflows, WhatsApp AI agents, and shipping focused web
            tools without unnecessary complexity.
          </p>
        </Reveal>
      </div>

      <ScrollParallax offset={16} className="mt-12">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {list.map((entry, idx) => {
            const slug = entry.slug || entry.id;
            return (
              <Reveal key={entry.id} delay={idx * 0.08} y={22} className="h-full">
                <SpotlightCard className="h-full p-6 sm:p-7">
                  <article className="flex h-full flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.15em] text-[var(--accent)] uppercase">
                          <Layers className="h-3 w-3" />
                          <span>{entry.topic}</span>
                        </span>
                        <span className="font-mono text-[10px] tracking-[0.12em] text-[var(--muted)] uppercase">
                          {entry.readTime || '3 min read'}
                        </span>
                      </div>

                      <h2 className="font-serif-editorial mt-3 text-3xl leading-tight text-[var(--ink)]">
                        <a
                          href={`/notes/${slug}`}
                          onClick={(e) => {
                            e.preventDefault();
                            onSelectNote(slug);
                          }}
                          className="font-underline-glide transition-colors hover:text-[var(--accent)]"
                        >
                          {entry.title}
                        </a>
                      </h2>

                      <p className="mt-2.5 text-sm leading-relaxed text-[var(--muted)]">
                        {entry.summary}
                      </p>

                      <ul className="mt-5 space-y-2 border-t border-[var(--border)] pt-4 text-xs leading-relaxed text-[var(--ink-soft)]">
                        {entry.notes.map((point) => (
                          <li key={point} className="flex items-start gap-2">
                            <span
                              aria-hidden="true"
                              className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
                            />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-6 flex items-center justify-between border-t border-[var(--border)] pt-4">
                      <span className="font-mono text-[10px] tracking-[0.1em] text-[var(--muted)]">
                        {entry.publishedAt || '2026'}
                      </span>
                      <a
                        href={`/notes/${slug}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onSelectNote(slug);
                        }}
                        className="group inline-flex items-center gap-1.5 font-mono text-[10.5px] font-medium tracking-[0.14em] text-[var(--accent)] uppercase"
                      >
                        <SlotRollText>Read note</SlotRollText>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                      </a>
                    </div>
                  </article>
                </SpotlightCard>
              </Reveal>
            );
          })}
        </div>
      </ScrollParallax>
    </section>
  );
};
