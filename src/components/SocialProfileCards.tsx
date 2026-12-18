import React, { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import {
  SOCIAL_PROFILE_CARDS,
  type SocialProfileCardItem,
} from '../data/portfolio';
import { resolvePublicApiUrl } from '../utils/publicApi';
import { CountUpStat, EyebrowReveal, Reveal, RevealLine, SlotRollText } from './MotionPrimitives';

interface LiveGithubStats {
  publicRepos: number;
  followers: number;
  following: number;
  avatarUrl: string;
}

function PlatformGlyph({ id }: { id: SocialProfileCardItem['id'] }) {
  if (id === 'instagram') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-3.5 w-3.5 text-[#E1306C]"
        aria-hidden="true"
      >
        <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
        <circle cx="12" cy="12" r="4.2" />
        <circle cx="17.5" cy="6.5" r="0.9" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (id === 'linkedin') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className="h-3.5 w-3.5 text-[#0A66C2] dark:text-[#60A5FA]"
        aria-hidden="true"
      >
        <path d="M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5C4.14 3.5 3.25 4.39 3.25 5.5C3.25 6.6 4.14 7.5 5.25 7.5C6.35 7.5 7.25 6.6 7.25 5.5C7.25 4.39 6.35 3.5 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.21 8.22C14.37 8.22 13.48 9.24 13.02 9.98V8.5H9.65C9.7 9.48 9.65 19.5 9.65 19.5H13.02V13.36C13.02 13.03 13.04 12.7 13.14 12.46C13.41 11.8 14.01 11.12 15.03 11.12C16.35 11.12 17.07 12.12 17.07 13.59V19.5H20.44V13.02Z" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className="h-3.5 w-3.5 text-[var(--ink-soft)]"
      aria-hidden="true"
    >
      <path d="M12 2C6.48 2 2 6.59 2 12.25C2 16.78 4.87 20.62 8.84 21.97C9.34 22.07 9.52 21.75 9.52 21.48C9.52 21.24 9.51 20.44 9.51 19.59C6.73 20.21 6.14 18.39 6.14 18.39C5.69 17.21 5.03 16.9 5.03 16.9C4.12 16.27 5.1 16.28 5.1 16.28C6.1 16.35 6.63 17.34 6.63 17.34C7.52 18.9 8.97 18.45 9.54 18.19C9.63 17.53 9.89 17.08 10.17 16.82C7.95 16.56 5.62 15.69 5.62 11.77C5.62 10.65 6.01 9.74 6.65 9.02C6.55 8.76 6.2 7.72 6.75 6.31C6.75 6.31 7.59 6.03 9.5 7.36C10.3 7.13 11.15 7.02 12 7.02C12.85 7.02 13.7 7.13 14.5 7.36C16.41 6.03 17.25 6.31 17.25 6.31C17.8 7.72 17.45 8.76 17.35 9.02C17.99 9.74 18.38 10.65 18.38 11.77C18.38 15.7 16.05 16.56 13.82 16.81C14.18 17.13 14.5 17.75 14.5 18.71C14.5 20.08 14.49 21.18 14.49 21.48C14.49 21.75 14.67 22.08 15.18 21.97C19.14 20.62 22 16.78 22 12.25C22 6.59 17.52 2 12 2Z" />
    </svg>
  );
}

const AVATAR_RING_STYLES: Record<SocialProfileCardItem['id'], string> = {
  instagram: 'bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF]',
  linkedin: 'bg-gradient-to-tr from-[#0A66C2] to-[#38BDF8]',
  github: 'bg-gradient-to-tr from-[#64748B] to-[#CBD5E1] dark:from-[#475569] dark:to-[#94A3B8]',
};

interface SocialProfileCardsProps {
  cards?: SocialProfileCardItem[];
}

export const SocialProfileCards: React.FC<SocialProfileCardsProps> = ({
  cards: customCards,
}) => {
  const [githubLive, setGithubLive] = useState<LiveGithubStats | null>(null);

  useEffect(() => {
    let active = true;
    fetch(resolvePublicApiUrl('/api/social-stats'))
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { github?: LiveGithubStats } | null) => {
        if (!active || !payload?.github) return;
        setGithubLive(payload.github);
      })
      .catch(() => {
        // Keep verified baseline metrics on network interruption
      });
    return () => {
      active = false;
    };
  }, []);

  const baseCards = customCards && customCards.length > 0 ? customCards : SOCIAL_PROFILE_CARDS;
  const cards = baseCards.map((card) => {
    if (card.id !== 'github' || !githubLive) return card;
    return {
      ...card,
      avatarUrl: githubLive.avatarUrl || card.avatarUrl,
      metrics: [
        { label: 'Repos', value: String(githubLive.publicRepos) },
        { label: 'Followers', value: String(githubLive.followers) },
        { label: 'Following', value: String(githubLive.following) },
      ],
    };
  });

  return (
    <section
      aria-labelledby="social-profiles-heading"
      data-testid="social-profile-cards"
      className="mx-auto max-w-[1160px] px-5 pt-6 pb-20 sm:px-8 sm:pt-8 sm:pb-28"
    >
      <div className="mx-auto max-w-2xl text-center">
        <EyebrowReveal>
          <p className="font-mono text-[11px] text-[var(--accent)] uppercase">
            Find me online
          </p>
        </EyebrowReveal>
        <h2
          id="social-profiles-heading"
          className="font-serif-editorial mt-3 text-4xl leading-[1.05] text-[var(--ink)] sm:text-6xl"
        >
          <RevealLine delay={0.08}>
            Follow <em className="italic text-[var(--accent)]">the build.</em>
          </RevealLine>
        </h2>
      </div>

      <ul className="mt-11 grid grid-cols-1 gap-5 md:grid-cols-3">
        {cards.map((card, cardIdx) => (
          <li key={card.id} data-testid={`social-card-${card.id}`}>
            <Reveal delay={cardIdx * 0.08} y={20} className="h-full">
            <a
              href={card.url}
              target="_blank"
              rel="noopener noreferrer"
              style={{ boxShadow: 'var(--shadow)' }}
              className="group flex h-full flex-col justify-between rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-6 transition-all duration-300 hover:-translate-y-1 hover:border-[var(--border-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] sm:p-7"
            >
              <div>
                {/* Header: Avatar with Platform Ring + Platform Name & Handle */}
                <div className="flex items-center gap-3.5">
                  <div
                    className={`h-12 w-12 shrink-0 rounded-full p-[2px] ${AVATAR_RING_STYLES[card.id]}`}
                  >
                    <img
                      src={card.avatarUrl}
                      alt={`${card.platform} profile avatar for Abhinav Kumar`}
                      loading="lazy"
                      decoding="async"
                      width={48}
                      height={48}
                      referrerPolicy="no-referrer"
                      className="h-full w-full rounded-full border-2 border-[var(--surface)] object-cover object-top"
                    />
                  </div>

                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1.5">
                      <PlatformGlyph id={card.id} />
                      <span className="font-mono text-[10.5px] font-medium tracking-[0.16em] text-[var(--muted)] uppercase">
                        {card.platform}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-base font-semibold tracking-tight text-[var(--ink)]">
                      {card.handle}
                    </p>
                  </div>
                </div>

                {/* Metrics Row: Exact Reference Instrument Serif Numerals + Uppercase Mono Labels */}
                <div
                  className={`mt-7 grid gap-4 ${
                    card.metrics.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
                  }`}
                >
                  {card.metrics.map((metric) => (
                    <div key={metric.label} className="min-w-0">
                      <p className="font-serif-editorial text-2xl leading-[1.15] tabular-nums text-[var(--ink)] sm:text-[32px]">
                        {/^\d+$/.test(metric.value) ? (
                          <CountUpStat value={metric.value} durationMs={850} />
                        ) : (
                          metric.value
                        )}
                      </p>
                      <p className="mt-2 font-mono text-[10px] tracking-[0.14em] text-[var(--muted)] uppercase">
                        {metric.label}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Footer Divider + External CTA */}
              <div className="mt-7 flex items-center justify-between border-t border-[var(--border)] pt-4 text-xs font-medium text-[var(--muted)] transition-colors group-hover:text-[var(--ink)]">
                <SlotRollText>{card.ctaLabel}</SlotRollText>
                <ArrowUpRight className="h-3.5 w-3.5 text-[var(--muted)] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent)]" />
              </div>
            </a>
            </Reveal>
          </li>
        ))}
      </ul>
    </section>
  );
};
