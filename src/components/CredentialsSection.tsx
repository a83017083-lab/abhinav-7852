import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Award, ExternalLink, Maximize2, X } from 'lucide-react';
import type {
  AchievementItem,
  CertificationItem,
  ExperienceItem,
  SkillCategory,
} from '../data/portfolio';
import {
  getDisplayableCertificates,
  hasCertificateImage,
  isSafeAssetUrl,
} from '../utils/credentialsLogic';
import { resolveMediaUrl } from '../utils/publicApi';
import { EASE_SMOOTH, EyebrowReveal, Reveal, RevealLine, SpotlightCard } from './MotionPrimitives';

interface CredentialsSectionProps {
  experiences: ExperienceItem[];
  skillCategories: SkillCategory[];
  certifications: CertificationItem[];
  achievements: AchievementItem[];
  onSelectSkill?: (skillName: string) => void;
}

const CertificateArtwork: React.FC<{
  cert: CertificationItem;
  className?: string;
  compact?: boolean;
}> = ({ cert, className = '', compact = true }) => {
  const [failed, setFailed] = useState(false);
  const src = useMemo(
    () => (hasCertificateImage(cert) ? resolveMediaUrl(cert.imageUrl || '') : ''),
    [cert]
  );

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={`${cert.title} certificate from ${cert.issuer}`}
        referrerPolicy="no-referrer"
        loading={compact ? 'lazy' : 'eager'}
        onError={() => setFailed(true)}
        className={className}
      />
    );
  }

  return (
    <div
      className={`flex h-full w-full flex-col justify-between bg-[var(--bg-elevated)] p-5 text-left ${className}`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
        <span className="font-mono text-[10px] tracking-[0.14em] text-[var(--accent)]">
          {cert.category}
        </span>
        <span className="font-mono text-[10px] tabular-nums text-[var(--muted)]">
          {cert.dateLabel}
        </span>
      </div>

      <div className="my-auto py-4">
        <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--accent)]">
          <Award className="h-4 w-4" aria-hidden="true" />
        </div>
        <p className="font-serif-editorial text-2xl leading-tight text-[var(--ink)]">
          {cert.title}
        </p>
        <p className="mt-1.5 text-xs text-[var(--muted)]">{cert.issuer}</p>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-[11px] text-[var(--muted)]">
        <span>{compact ? 'Certificate image ready to attach' : 'No certificate image attached yet'}</span>
        {compact && (
          <span className="font-mono text-[10px] text-[var(--ink-soft)] whitespace-nowrap shrink-0">
            View details
          </span>
        )}
      </div>
    </div>
  );
};

export const CredentialsSection: React.FC<CredentialsSectionProps> = ({
  experiences,
  skillCategories,
  certifications,
  achievements,
  onSelectSkill,
}) => {
  const [activeCert, setActiveCert] = useState<CertificationItem | null>(null);

  const orderedCerts = useMemo(
    () => getDisplayableCertificates(certifications),
    [certifications]
  );

  useEffect(() => {
    if (!activeCert) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveCert(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeCert]);

  return (
    <div className="mx-auto max-w-[1160px] px-5 py-16 sm:px-8 sm:py-24">
      {/* 1. EXPERIENCE */}
      <section id="experience" aria-labelledby="experience-heading" className="scroll-mt-24">
        <div className="flex flex-col gap-4 border-b border-[var(--border)] pb-6 md:flex-row md:items-end md:justify-between md:gap-8">
          <div className="min-w-0">
            <EyebrowReveal>
              <p className="font-mono text-[11px] text-[var(--accent)]">Experience</p>
            </EyebrowReveal>
            <h2
              id="experience-heading"
              className="font-serif-editorial mt-2 text-4xl leading-[1.06] text-[var(--ink)] sm:text-5xl"
            >
              <RevealLine delay={0.06}>
                Where I&apos;ve <em className="italic text-[var(--accent)]">built &amp; led.</em>
              </RevealLine>
            </h2>
          </div>
          <p className="max-w-sm shrink-0 text-sm leading-relaxed text-[var(--muted)] md:text-right">
            Ventures, engineering builds, and leadership commitments shaping how I deliver practical systems.
          </p>
        </div>

        <ol className="divide-y divide-[var(--border)] border-b border-[var(--border)]">
          {experiences.map((item, idx) => (
            <li key={item.id} className="py-7">
              <Reveal delay={idx * 0.05} y={14}>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:gap-8">
                  <div className="md:col-span-3">
                    <p className="font-mono text-xs tabular-nums text-[var(--accent)]">
                      {item.period}
                    </p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {item.type}
                      {item.isCurrent ? ' · Current' : ''}
                    </p>
                  </div>

                  <div className="min-w-0 md:col-span-9">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="font-serif-editorial text-2xl text-[var(--ink)] sm:text-3xl">
                        {item.role}
                      </h3>
                      <span className="text-xs font-medium text-[var(--ink-soft)]">
                        {item.organization}
                      </span>
                    </div>
                    <p className="mt-2.5 max-w-[68ch] text-sm leading-relaxed text-[var(--muted)]">
                      {item.summary}
                    </p>
                    {item.highlights.length > 0 && (
                      <ul className="mt-3.5 space-y-1.5 text-xs leading-relaxed text-[var(--ink-soft)]">
                        {item.highlights.map((point) => (
                          <li key={point} className="flex items-start gap-2.5">
                            <span aria-hidden="true" className="text-[var(--accent)]">
                              —
                            </span>
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      {/* 2. SKILLS */}
      <section id="skills" aria-labelledby="skills-heading" className="mt-24 scroll-mt-24">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between md:gap-8">
          <div className="min-w-0">
            <EyebrowReveal>
              <p className="font-mono text-[11px] text-[var(--accent)]">Skills</p>
            </EyebrowReveal>
            <h2
              id="skills-heading"
              className="font-serif-editorial mt-2 text-4xl leading-[1.06] text-[var(--ink)] sm:text-5xl"
            >
              <RevealLine delay={0.06}>
                Core stack &amp; <em className="italic text-[var(--accent)]">capabilities.</em>
              </RevealLine>
            </h2>
          </div>
          {onSelectSkill && (
            <p className="max-w-xs shrink-0 text-xs leading-relaxed text-[var(--muted)] md:text-right">
              Select any skill to explore matching projects in Work
            </p>
          )}
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
          {skillCategories.map((category, idx) => (
            <Reveal key={category.id} delay={idx * 0.06} y={18}>
              <SpotlightCard className="flex h-full flex-col p-6 sm:p-7">
                <div className="border-b border-[var(--border)] pb-4">
                  <p className="font-mono text-[10.5px] tabular-nums text-[var(--accent)]">
                    0{idx + 1}
                  </p>
                  <h3 className="font-serif-editorial mt-1.5 text-3xl text-[var(--ink)]">
                    {category.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                    {category.summary}
                  </p>
                </div>

                <ul className="mt-4 divide-y divide-[var(--border)]/70">
                  {category.skills.map((skill) => (
                    <li key={skill.name} className="py-2.5">
                      {onSelectSkill ? (
                        <button
                          type="button"
                          onClick={() => onSelectSkill(skill.name)}
                          className="group flex w-full items-start justify-between gap-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                        >
                          <span>
                            <span className="block text-sm font-medium text-[var(--ink)] transition-colors group-hover:text-[var(--accent)]">
                              {skill.name}
                            </span>
                            <span className="mt-0.5 block text-xs text-[var(--muted)]">
                              {skill.context}
                            </span>
                          </span>
                          <ArrowUpRight
                            aria-hidden="true"
                            className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--muted)] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent)]"
                          />
                        </button>
                      ) : (
                        <div>
                          <p className="text-sm font-medium text-[var(--ink)]">{skill.name}</p>
                          <p className="mt-0.5 text-xs text-[var(--muted)]">{skill.context}</p>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </SpotlightCard>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 3. CERTIFICATIONS */}
      <section
        id="certifications"
        aria-labelledby="certifications-heading"
        className="mt-24 scroll-mt-24"
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between md:gap-8">
          <div className="min-w-0">
            <EyebrowReveal>
              <p className="font-mono text-[11px] text-[var(--accent)]">Certifications</p>
            </EyebrowReveal>
            <h2
              id="certifications-heading"
              className="font-serif-editorial mt-2 text-4xl leading-[1.06] text-[var(--ink)] sm:text-5xl"
            >
              <RevealLine delay={0.06}>
                Credentials &amp; <em className="italic text-[var(--accent)]">training.</em>
              </RevealLine>
            </h2>
          </div>
          <p className="max-w-xs shrink-0 text-sm leading-relaxed text-[var(--muted)] md:text-right">
            Click any certificate card to inspect it at full size.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
          {orderedCerts.map((cert, idx) => {
            const hasImg = hasCertificateImage(cert);
            return (
              <Reveal key={cert.id} delay={idx * 0.06} y={18}>
                <button
                  type="button"
                  onClick={() => setActiveCert(cert)}
                  aria-label={`Open certificate preview for ${cert.title}`}
                  className="group flex h-full w-full flex-col overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  style={{ boxShadow: 'var(--shadow)' }}
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-[var(--border)] bg-[var(--bg-elevated)]">
                    <CertificateArtwork
                      cert={cert}
                      className={
                        hasImg
                          ? 'h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]'
                          : ''
                      }
                    />
                    {hasImg && (
                      <span
                        aria-hidden="true"
                        className="absolute right-3 bottom-3 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-black/65 text-white opacity-90 transition-opacity group-hover:opacity-100"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5 sm:p-6">
                    <div>
                      <p className="text-xs text-[var(--muted)]">
                        <span>{cert.category}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="tabular-nums">{cert.dateLabel}</span>
                      </p>
                      <h3 className="font-serif-editorial mt-2 text-2xl leading-snug text-[var(--ink)] transition-colors group-hover:text-[var(--accent)]">
                        {cert.title}
                      </h3>
                      <p className="mt-1 text-xs font-medium text-[var(--ink-soft)]">
                        {cert.issuer}
                      </p>
                      <p className="mt-2.5 text-xs leading-relaxed text-[var(--muted)]">
                        {cert.summary}
                      </p>
                    </div>

                    <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)]">
                      <span>{hasImg ? 'View certificate' : 'Preview slot'}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </div>
                </button>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* 4. ACHIEVEMENTS */}
      <section
        id="achievements"
        aria-labelledby="achievements-heading"
        className="mt-24 scroll-mt-24"
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between md:gap-8">
          <div className="min-w-0">
            <EyebrowReveal>
              <p className="font-mono text-[11px] text-[var(--accent)]">Achievements</p>
            </EyebrowReveal>
            <h2
              id="achievements-heading"
              className="font-serif-editorial mt-2 text-4xl leading-[1.06] text-[var(--ink)] sm:text-5xl"
            >
              <RevealLine delay={0.06}>
                Milestones <em className="italic text-[var(--accent)]">so far.</em>
              </RevealLine>
            </h2>
          </div>
          <p className="max-w-xs shrink-0 text-sm leading-relaxed text-[var(--muted)] md:text-right">
            Key launches, ventures, and discipline markers across my journey.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {achievements.map((item, idx) => (
            <Reveal key={item.id} delay={idx * 0.06} y={18}>
              <SpotlightCard className="flex h-full flex-col justify-between p-6">
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-serif-editorial text-4xl tabular-nums text-[var(--accent)]">
                      {item.number}
                    </span>
                    <span className="font-mono text-[10.5px] tabular-nums text-[var(--muted)]">
                      {item.timeframe}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold leading-snug text-[var(--ink)]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
                    {item.summary}
                  </p>
                </div>

                <p className="mt-5 border-t border-[var(--border)] pt-3 font-mono text-[11px] text-[var(--ink-soft)]">
                  {item.metric}
                </p>
              </SpotlightCard>
            </Reveal>
          ))}
        </div>
      </section>

      {/* CERTIFICATE FULLSCREEN LIGHTBOX MODAL */}
      <AnimatePresence>
        {activeCert && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setActiveCert(null)}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm sm:p-8"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="certificate-modal-title"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.22, ease: EASE_SMOOTH }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-3xl overflow-hidden rounded-[24px] border border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-6 py-4">
                <div>
                  <p className="text-xs text-[var(--muted)]">
                    <span>{activeCert.category}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{activeCert.issuer}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">{activeCert.dateLabel}</span>
                  </p>
                  <h3
                    id="certificate-modal-title"
                    className="font-serif-editorial mt-1 text-2xl text-[var(--ink)] sm:text-3xl"
                  >
                    {activeCert.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveCert(null)}
                  aria-label="Close certificate preview"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="max-h-[66vh] overflow-auto bg-[var(--bg)] p-4 sm:p-6">
                <div className="mx-auto aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)]">
                  <CertificateArtwork
                    cert={activeCert}
                    compact={false}
                    className={
                      hasCertificateImage(activeCert)
                        ? 'h-full w-full object-contain'
                        : ''
                    }
                  />
                </div>
              </div>

              <div className="flex flex-col gap-3 border-t border-[var(--border)] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="max-w-xl text-xs leading-relaxed text-[var(--muted)]">
                  {activeCert.summary}
                  {activeCert.credentialId ? ` · ID: ${activeCert.credentialId}` : ''}
                </p>
                {activeCert.verifyUrl && isSafeAssetUrl(activeCert.verifyUrl) && (
                  <a
                    href={activeCert.verifyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-pill-solid inline-flex h-10 shrink-0 items-center gap-1.5 px-4 text-xs font-medium whitespace-nowrap"
                  >
                    <span>Verify credential</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
