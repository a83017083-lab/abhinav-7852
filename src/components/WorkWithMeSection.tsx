import React from 'react';
import { ArrowRight, Check, Clock } from 'lucide-react';
import { SERVICE_OFFERINGS, type ServiceOffering } from '../data/portfolio';
import {
  EyebrowReveal,
  MagneticWrap,
  Reveal,
  RevealLine,
  ScrollParallax,
  SlotRollText,
  SpotlightCard,
} from './MotionPrimitives';

interface WorkWithMeSectionProps {
  services?: ServiceOffering[];
  availabilityText?: string;
  onStartBuild: (serviceTitle?: string) => void;
}

export const WorkWithMeSection: React.FC<WorkWithMeSectionProps> = ({
  services,
  availabilityText = '2 slots open for January',
  onStartBuild,
}) => {
  const list = services && services.length > 0 ? services : SERVICE_OFFERINGS;

  return (
    <section
      id="work-with-me"
      className="mx-auto max-w-[1160px] px-5 py-16 sm:px-8 sm:py-24"
      aria-labelledby="work-with-me-heading"
    >
      <div className="mx-auto max-w-2xl text-center">
        <EyebrowReveal>
          <div className="inline-flex flex-wrap items-center justify-center gap-2.5">
            <span className="font-mono text-[10.5px] text-[var(--accent)] uppercase">
              Work with me
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1 font-mono text-[10px] tracking-[0.1em] text-[var(--ink-soft)] uppercase">
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-[var(--accent)] opacity-70" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--accent)]" />
              </span>
              <span>{availabilityText}</span>
            </span>
          </div>
        </EyebrowReveal>

        <h2
          id="work-with-me-heading"
          className="font-serif-editorial mt-3 text-4xl leading-[1.06] text-[var(--ink)] sm:text-6xl"
        >
          <RevealLine delay={0.08}>
            Fixed-scope builds.{' '}
            <em className="italic text-[var(--accent)]">Clear outcomes.</em>
          </RevealLine>
        </h2>

        <Reveal delay={0.16} y={14}>
          <p className="mt-4 text-sm leading-relaxed text-[var(--muted)] sm:text-base">
            Three focused ways to ship AI agents, workflow automations, or production web tools
            without months of agency overhead.
          </p>
        </Reveal>
      </div>

      <ScrollParallax offset={16} className="mt-12">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {list.map((service, idx) => {
            const isHighlighted = idx === 0;
            return (
              <Reveal key={service.id} delay={idx * 0.08} y={24} className="h-full">
                <SpotlightCard
                  className={`flex h-full flex-col justify-between p-7 ${
                    isHighlighted ? 'border-[var(--accent)]/45' : ''
                  }`}
                >
                  <div className="flex h-full flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-mono text-[10px] tracking-[0.16em] text-[var(--accent)] uppercase">
                          {service.number || `0${idx + 1}`} · {service.popular ? 'Most Requested' : 'Fixed Scope'}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--muted)]">
                          <Clock className="h-2.5 w-2.5 text-[var(--accent)]" />
                          <span>{service.turnaround}</span>
                        </span>
                      </div>

                      <h3 className="font-serif-editorial font-tracking-hover mt-4 text-3xl leading-[1.1] text-[var(--ink)]">
                        {service.title}
                      </h3>

                      <p className="mt-3 font-serif-editorial text-2xl leading-[1.18] text-[var(--accent)]">
                        {service.priceRange}
                      </p>

                      <p className="mt-3 text-xs leading-relaxed text-[var(--muted)] sm:text-sm">
                        {service.summary}
                      </p>

                      <ul className="mt-5 space-y-2.5 border-t border-[var(--border)] pt-4">
                        {service.includes.map((item) => (
                          <li
                            key={item}
                            className="flex items-start gap-2.5 text-xs leading-relaxed text-[var(--ink-soft)]"
                          >
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-7 pt-2">
                      <MagneticWrap className="block w-full">
                        <button
                          type="button"
                          onClick={() => onStartBuild(service.title)}
                          className={`group flex h-11 w-full items-center justify-center gap-2 text-xs font-medium ${
                            isHighlighted ? 'btn-pill-solid' : 'btn-pill-ghost'
                          }`}
                        >
                          <SlotRollText>Start this build</SlotRollText>
                          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                        </button>
                      </MagneticWrap>
                    </div>
                  </div>
                </SpotlightCard>
              </Reveal>
            );
          })}
        </div>
      </ScrollParallax>
    </section>
  );
};
