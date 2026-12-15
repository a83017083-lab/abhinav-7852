import React from 'react';
import { Quote } from 'lucide-react';
import { TESTIMONIALS, type TestimonialItem } from '../data/portfolio';
import { EyebrowReveal, Reveal, RevealLine, ScrollParallax, SpotlightCard } from './MotionPrimitives';

interface TestimonialsSectionProps {
  testimonials?: TestimonialItem[];
}

export const TestimonialsSection: React.FC<TestimonialsSectionProps> = ({ testimonials }) => {
  const items = testimonials && testimonials.length > 0 ? testimonials : TESTIMONIALS;

  return (
    <section
      id="testimonials"
      className="mx-auto max-w-[1160px] px-5 py-16 sm:px-8 sm:py-24"
      aria-labelledby="testimonials-heading"
    >
      <div className="mx-auto max-w-2xl text-center">
        <EyebrowReveal>
          <p className="font-mono text-[10.5px] text-[var(--accent)] uppercase">
            Kind words
          </p>
        </EyebrowReveal>
        <h2
          id="testimonials-heading"
          className="font-serif-editorial mt-3 text-4xl leading-[1.06] text-[var(--ink)] sm:text-6xl"
        >
          <RevealLine delay={0.08}>
            What collaborators <em className="italic text-[var(--accent)]">say.</em>
          </RevealLine>
        </h2>
        <Reveal delay={0.14} y={14}>
          <p className="mt-4 text-sm leading-relaxed text-[var(--muted)] sm:text-base">
            Notes from founders and operators who put these AI systems and web apps into daily use.
          </p>
        </Reveal>
      </div>

      <ScrollParallax offset={14} className="mt-12">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {items.map((item, idx) => (
            <Reveal key={item.id} delay={idx * 0.08} y={22} className="h-full">
              <SpotlightCard className="flex h-full flex-col justify-between p-7">
                <figure className="flex h-full flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Quote className="h-5 w-5 text-[var(--accent)] opacity-80" aria-hidden="true" />
                      {item.isPlaceholder && (
                        <span className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono text-[9px] tracking-[0.1em] text-[var(--muted)] uppercase">
                          Sample Quote
                        </span>
                      )}
                    </div>
                    <blockquote className="mt-4 text-sm leading-relaxed text-[var(--ink-soft)]">
                      &ldquo;{item.quote}&rdquo;
                    </blockquote>
                  </div>

                  <figcaption className="mt-6 border-t border-[var(--border)] pt-4">
                    <p className="text-sm font-semibold text-[var(--ink)]">{item.name}</p>
                    <p className="mt-0.5 font-mono text-[10.5px] tracking-[0.08em] text-[var(--muted)]">
                      {item.role} · {item.company}
                    </p>
                  </figcaption>
                </figure>
              </SpotlightCard>
            </Reveal>
          ))}
        </div>
      </ScrollParallax>
    </section>
  );
};
