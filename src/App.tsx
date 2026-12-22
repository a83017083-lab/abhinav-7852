import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  MotionConfig,
  motion,
} from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Calendar,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  Mail,
  MessageSquare,
  Mic,
  Play,
  Sparkles,
  Workflow,
  X,
  Zap,
} from 'lucide-react';
import {
  PERSONAL_PROFILE,
  STOCK_IMAGES,
  type ProjectItem,
} from './data/portfolio';
import {
  type SiteContent,
} from './data/siteContent';
import {
  fetchPublishedContentWithFallback,
  readCachedPublishedContent,
  resolveMediaUrl,
  resolvePublicApiUrl,
} from './utils/publicApi';
import {
  filterProjects,
  validateContactForm,
  type ContactFormValues,
} from './utils/portfolioLogic';
import type { ClientEstimateBreakdown } from './utils/clientEstimator';
import { LoadingScreen } from './components/LoadingScreen';
import { Navbar } from './components/Navbar';
import { S3AiLogo, VectoraLogo, ZapLinkLogo } from './components/BrandMarks';
import { ZapLinkLiveFrame } from './components/ProjectVisuals';
import { ProjectDetailModal } from './components/ProjectDetailModal';
import { ProjectCoverflowSlider } from './components/ProjectCoverflowSlider';
import { InteractiveSkylineFooter } from './components/InteractiveSkylineFooter';
import { TrainWindowJourney } from './components/TrainWindowJourney';
import { SocialProfileCards } from './components/SocialProfileCards';
import { SystemsAndNotesSection } from './components/SystemsAndNotesSection';
import {
  AmbientCursorGlow,
  CountUpStat,
  DoubleEditorialMarquee,
  EASE_SMOOTH,
  EyebrowReveal,
  MagneticWrap,
  Reveal,
  RevealLine,
  ScrollParallax,
  SlotRollText,
  SpotlightCard,
  Tilt3D,
} from './components/MotionPrimitives';

type PageRoute = 'home' | 'about' | 'work' | 'now' | 'contact';

const ROUTE_PATHS: Record<PageRoute, string> = {
  home: '/',
  about: '/about',
  work: '/work',
  now: '/now',
  contact: '/contact',
};

function parseLocationState(): { page: PageRoute } {
  if (typeof window === 'undefined') return { page: 'home' };
  const rawPath = window.location.pathname.replace(/\/+$/, '');
  const lower = rawPath.toLowerCase();
  if (lower === '/about') return { page: 'about' };
  if (lower === '/work') return { page: 'work' };
  if (lower === '/now') return { page: 'now' };
  if (lower === '/contact') return { page: 'contact' };

  const rawHash = window.location.hash.replace(/^#/, '').toLowerCase();
  if (
    rawHash === 'about' ||
    rawHash === 'work' ||
    rawHash === 'now' ||
    rawHash === 'contact'
  ) {
    return { page: rawHash };
  }
  return { page: 'home' };
}

function resolveInitialTheme(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem('portfolio_theme');
    if (saved === 'light') return false;
    if (saved === 'dark') return true;
  } catch {
    // Ignore storage errors
  }
  return window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)').matches : true;
}

const CAPABILITY_ICON_MAP = {
  MessageSquare,
  Mic,
  Bot,
  Mail,
  Workflow,
  Globe,
} as const;





const TRACK_LABELS: Record<string, string> = {
  whatsapp_ai_agent: 'WhatsApp AI Agent',
  voice_ai_agent: 'AI Voice Agent',
  business_automation: 'Business Workflow Automation',
  customer_support_ai: 'AI Customer Support',
  web_application: 'Live Web Application',
  other: 'Custom AI / Collaboration',
};

interface DecisionEvaluation {
  readyForBuild: boolean;
  readyProbability: number | null;
  readyConfidence: number | null;
  recommendedTrack: string;
  trackConfidence: number | null;
  impactScorePercent: number | null;
  impactLabel: string | null;
  impactConfidence: number | null;
}

function shouldSkipIntro(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1') return true;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  if (pathname !== '/' && pathname !== '/home') return true;
  try {
    if (window.sessionStorage.getItem('portfolio_intro_seen') === '1') return true;
    window.sessionStorage.setItem('portfolio_intro_seen', '1');
  } catch {
    // Ignore storage errors
  }
  return false;
}

export default function App() {
  const initialLoc = useMemo(() => parseLocationState(), []);
  const [siteContent, setSiteContent] = useState<SiteContent>(() => readCachedPublishedContent());
  const [isLoading, setIsLoading] = useState<boolean>(() => !shouldSkipIntro());
  const [isDark, setIsDark] = useState<boolean>(() => resolveInitialTheme());
  const [currentPage, setCurrentPage] = useState<PageRoute>(initialLoc.page);
  const [activeSkillFilter, setActiveSkillFilter] = useState<string | null>(null);
  const [activeProject, setActiveProject] = useState<ProjectItem | null>(null);
  const [showLiveZapLinkEmbed, setShowLiveZapLinkEmbed] = useState(false);

  // Hydrate published content with health-check and silent fallback to last published snapshot
  useEffect(() => {
    let active = true;
    fetchPublishedContentWithFallback().then(({ content }) => {
      if (!active) return;
      setSiteContent(content);
    });
    return () => {
      active = false;
    };
  }, []);

  // Contact form + Gemini Decision 1 evaluator state
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [formValues, setFormValues] = useState<ContactFormValues>({
    name: '',
    email: '',
    phone: '',
    company: '',
    subject: '',
    budget: '',
    message: '',
  });
  const [formErrors, setFormErrors] = useState<Partial<Record<keyof ContactFormValues, string>>>({});
  const [formValidated, setFormValidated] = useState(false);

  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evaluationError, setEvaluationError] = useState<string | null>(null);
  const [evaluationResult, setEvaluationResult] = useState<DecisionEvaluation | null>(null);

  // Inquiry submission state
  const [isSavingCloud, setIsSavingCloud] = useState(false);
  const [cloudSavedId, setCloudSavedId] = useState<string | null>(null);
  const [cloudSaveError, setCloudSaveError] = useState<string | null>(null);

  const allSkills = useMemo(
    () => siteContent.skillCategories.flatMap((cat) => cat.skills.map((s) => s.name)),
    [siteContent.skillCategories]
  );

  // Sync Dark/Light mode on <html>, persist user choice, and update theme-color meta
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('portfolio_theme', isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#0B0B0D' : '#F4F1EA');
    }
  }, [isDark]);

  // Sync unique browser title, meta description, OG/Twitter tags, and canonical URL per route
  useEffect(() => {
    const routeTitles: Record<PageRoute, string> = {
      home: siteContent.seo.homeTitle || 'Abhinav Kumar Studio — AI Systems, Agents & Ventures',
      about: siteContent.seo.aboutTitle || 'About · Abhinav Kumar Studio',
      work: siteContent.seo.workTitle || 'Work · Abhinav Kumar Studio — AI Agents, Automations & ZapLink',
      now: siteContent.seo.nowTitle || 'Now · Abhinav Kumar Studio — VECTORA AI & S³AI+',
      contact: siteContent.seo.contactTitle || 'Contact · Abhinav Kumar Studio — Start a Build',
    };

    const routeDescriptions: Record<PageRoute, string> = {
      home:
        siteContent.seo.homeDescription ||
        siteContent.seo.metaDescription ||
        'Abhinav Kumar Studio builds AI agents, n8n workflow automations, voice systems, and live web tools like ZapLink.',
      about:
        siteContent.seo.aboutDescription ||
        'Learn about Abhinav Kumar — journey from NCC and BCC to Python full-stack AI development and VECTORA AI.',
      work:
        siteContent.seo.workDescription ||
        'Explore 11 shipped AI agents, business automation pipelines, interactive system blueprints, and ZapLink live on Vercel.',
      now:
        siteContent.seo.nowDescription ||
        'What Abhinav Kumar Studio is building right now: VECTORA AI (Vectorai.tech), S³AI+, services, and practical AI builds.',
      contact:
        siteContent.seo.contactDescription ||
        'Work with Abhinav Kumar Studio on WhatsApp AI agents, business workflow automation, or custom AI web apps.',
    };

    const nextTitle = routeTitles[currentPage];
    const nextDesc = routeDescriptions[currentPage];
    const nextOgImage = resolveMediaUrl(siteContent.seo.ogImage || '/assets/og/og-portfolio.png');
    const canonicalPath = ROUTE_PATHS[currentPage];
    const canonicalUrl = `${window.location.origin}${canonicalPath}`;

    document.title = nextTitle;

    const upsertMeta = (selector: string, attrName: 'name' | 'property', attrVal: string, content: string) => {
      let el = document.querySelector(selector);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attrName, attrVal);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    upsertMeta('meta[name="description"]', 'name', 'description', nextDesc);
    upsertMeta('meta[property="og:title"]', 'property', 'og:title', nextTitle);
    upsertMeta('meta[property="og:description"]', 'property', 'og:description', nextDesc);
    upsertMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
    upsertMeta('meta[property="og:image"]', 'property', 'og:image', nextOgImage);
    upsertMeta('meta[name="twitter:title"]', 'name', 'twitter:title', nextTitle);
    upsertMeta('meta[name="twitter:description"]', 'name', 'twitter:description', nextDesc);
    upsertMeta('meta[name="twitter:image"]', 'name', 'twitter:image', nextOgImage);

    let canonicalEl = document.querySelector('link[rel="canonical"]');
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.setAttribute('href', canonicalUrl);
  }, [currentPage, siteContent.seo]);

  // Listen to browser Back / Forward navigation
  useEffect(() => {
    const handlePopState = () => {
      const loc = parseLocationState();
      setCurrentPage(loc.page);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const isChapterPublished = useCallback(
    (chapter: 'about' | 'work' | 'now') =>
      (siteContent.chapters?.[chapter]?.publishState ?? 'published') === 'published',
    [siteContent.chapters]
  );

  // If the current chapter is unpublished (draft/scheduled), fall back cleanly to home
  useEffect(() => {
    if (
      (currentPage === 'about' && !isChapterPublished('about')) ||
      (currentPage === 'work' && !isChapterPublished('work')) ||
      (currentPage === 'now' && !isChapterPublished('now'))
    ) {
      setCurrentPage('home');
      if (window.location.pathname !== '/') {
        window.history.replaceState({ page: 'home' }, '', `/${window.location.search}`);
      }
    }
  }, [currentPage, isChapterPublished]);

  // Multi-page smooth route navigation
  const navigateToPage = useCallback((target: string) => {
    const requested: PageRoute =
      target === 'about' ||
      target === 'work' ||
      target === 'now' ||
      target === 'contact'
        ? target
        : 'home';
    const nextRoute: PageRoute =
      (requested === 'about' && !isChapterPublished('about')) ||
      (requested === 'work' && !isChapterPublished('work')) ||
      (requested === 'now' && !isChapterPublished('now'))
        ? 'home'
        : requested;

    setCurrentPage((prev) => {
      const nextUrl = ROUTE_PATHS[nextRoute];
      const currentSearch = window.location.search;
      if (window.location.pathname !== nextUrl) {
        window.history.pushState({ page: nextRoute }, '', `${nextUrl}${currentSearch}`);
      }
      if (prev === nextRoute) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return prev;
      }
      return nextRoute;
    });
  }, [isChapterPublished]);

  const handleJumpToSection = useCallback(
    (sectionId: string) => {
      const scrollNow = () => {
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      };

      if (sectionId === 'resume-download') {
        scrollNow();
        return;
      }

      if (currentPage !== 'home') {
        navigateToPage('home');
        window.setTimeout(scrollNow, 380);
      } else {
        scrollNow();
      }
    },
    [currentPage, navigateToPage]
  );

  const handleApplyClientEstimate = useCallback(
    (estimate: ClientEstimateBreakdown) => {
      setFormValues((prev) => ({
        ...prev,
        subject: estimate.track.title,
        budget: estimate.formattedTotal,
        message: estimate.briefSummary,
      }));
      setFormErrors({});
      setFormValidated(false);
      navigateToPage('contact');
    },
    [navigateToPage]
  );

  const sliderProjects = useMemo(() => {
    const filtered = filterProjects(siteContent.projects, 'All', activeSkillFilter);
    return filtered.length > 0 ? filtered : siteContent.projects;
  }, [activeSkillFilter, siteContent.projects]);

  const featuredZapLink = siteContent.projects.find((p) => p.id === 'zaplink');

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(siteContent.profile.email);
      setCopiedEmail(true);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = siteContent.profile.email;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedEmail(true);
    }
    window.setTimeout(() => setCopiedEmail(false), 2200);
  };

  const handleFieldChange = (field: keyof ContactFormValues, value: string) => {
    setFormValues((prev) => ({ ...prev, [field]: value }));
    if (formErrors[field]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (formValidated) setFormValidated(false);
  };

  const handleFormSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCloudSaveError(null);
    setCloudSavedId(null);

    const res = validateContactForm(formValues);
    if (!res.valid) {
      setFormErrors(res.errors);
      setFormValidated(false);
      return;
    }

    // Blueprint-synchronized volumetric bounds
    const cleanName = formValues.name.trim().slice(0, 100);
    const cleanEmail = formValues.email.trim().slice(0, 160);
    const cleanPhone = formValues.phone.trim().slice(0, 32);
    const cleanCompany = formValues.company.trim().slice(0, 120);
    const cleanNeed = formValues.subject.trim().slice(0, 140);
    const cleanBudget = formValues.budget.trim().slice(0, 80);
    const cleanMessage = formValues.message.trim().slice(0, 2000);

    setFormErrors({});
    setFormValidated(true);
    setIsSavingCloud(true);

    // Deliver validated inquiry to the shared backend inbox & CRM leads pipeline
    try {
      const inquiryRes = await fetch(resolvePublicApiUrl('/api/inquiries'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          company: cleanCompany,
          subject: cleanNeed,
          budget: cleanBudget,
          message: cleanMessage,
          ...(evaluationResult
            ? {
                aiTrack: evaluationResult.recommendedTrack,
                aiImpactScore: evaluationResult.impactScorePercent ?? undefined,
                aiReady: Boolean(evaluationResult.readyForBuild),
              }
            : {}),
        }),
      });
      if (inquiryRes.ok) {
        const saved = (await inquiryRes.json()) as { id?: string };
        if (saved.id) {
          setCloudSavedId(saved.id);
        } else {
          setFormValidated(false);
          setCloudSaveError('Could not save inquiry right now. Please try again in a moment.');
        }
      } else {
        setFormValidated(false);
        const errBody = (await inquiryRes.json().catch(() => ({}))) as { error?: string };
        setCloudSaveError(errBody.error || 'Could not save inquiry right now. Please try again in a moment.');
      }
    } catch {
      setFormValidated(false);
      setCloudSaveError('Network error while sending your inquiry. Please try again in a moment.');
    } finally {
      setIsSavingCloud(false);
    }
  };

  // Real Gemini Decision 1 evaluation via /api/evaluate-inquiry
  const handleEvaluateFit = async () => {
    const brief = formValues.message.trim();
    if (brief.length < 8) {
      setEvaluationError('Write a brief description of your workflow or idea in the Message box first.');
      setEvaluationResult(null);
      return;
    }

    setIsEvaluating(true);
    setEvaluationError(null);
    try {
      const res = await fetch(resolvePublicApiUrl('/api/evaluate-inquiry'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: formValues.subject.trim(),
          message: brief,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEvaluationError(data.error || 'Could not score this brief right now.');
        setEvaluationResult(null);
      } else {
        setEvaluationResult(data as DecisionEvaluation);
      }
    } catch {
      setEvaluationError('Network error while connecting to the AI evaluator.');
      setEvaluationResult(null);
    } finally {
      setIsEvaluating(false);
    }
  };

  const heroSectionRef = useRef<HTMLElement | null>(null);
  const portraitSrc = resolveMediaUrl(siteContent.profile.portraitUrl);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">
        <AmbientCursorGlow />

        <AnimatePresence>
          {isLoading && <LoadingScreen onComplete={() => setIsLoading(false)} />}
        </AnimatePresence>

        {siteContent.sectionVisibility.announcementEnabled &&
          siteContent.sectionVisibility.announcementText.trim() && (
            <div className="border-b border-[var(--accent)]/30 bg-[var(--accent-soft)] px-4 py-2 text-center font-mono text-[11px] tracking-[0.08em] text-[var(--ink)]">
              {siteContent.sectionVisibility.announcementText}
            </div>
          )}

        <Navbar
          activeSection={currentPage}
          onNavigate={navigateToPage}
          isDark={isDark}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          portraitUrl={siteContent.profile.portraitUrl}
          name={siteContent.profile.name}
        />

        <main id="main" className="editorial-aura min-h-[75vh]">
          <AnimatePresence
            mode="wait"
            onExitComplete={() => {
              window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
            }}
          >
            {/* =================================================================
                PAGE 00 — HOME (/)
                Split Portrait Hero (Mobile-First Headline -> Portrait -> Stats) +
                3D Tilt & Vertical Scroll Motion + Double Marquee + Three Chapters +
                Work With Me + Testimonials + Social Profile Cards
            ================================================================== */}
            {currentPage === 'home' && (
              <motion.div
                key="page-home"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.34, ease: EASE_SMOOTH }}
              >
                <section
                  ref={heroSectionRef}
                  id="home"
                  className="relative mx-auto max-w-[1160px] px-5 pt-24 pb-10 sm:px-8 sm:pt-32 sm:pb-16"
                >
                  <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
                    {/* Mobile First (order-1), Desktop Right (lg:order-2): Oversized Instrument Serif Hero Copy */}
                    <ScrollParallax offset={18} className="order-1 lg:order-2 lg:col-span-7">
                      <h1 className="font-serif-editorial text-[42px] leading-[1.03] text-[var(--ink)] sm:text-[62px] lg:text-[72px]">
                        <RevealLine delay={0.08}>{siteContent.profile.heroTitle}</RevealLine>
                        <RevealLine delay={0.18}>
                          <em className="italic text-[var(--accent)]">
                            {siteContent.profile.heroAccent}
                          </em>
                        </RevealLine>
                      </h1>

                      <Reveal delay={0.26} y={18}>
                        <p className="mt-5 max-w-[540px] text-base leading-relaxed text-[var(--muted)] sm:text-lg">
                          {siteContent.profile.heroIntro}
                        </p>
                      </Reveal>

                      <Reveal delay={0.34} y={16}>
                        <div className="mt-7 flex flex-wrap items-center gap-3">
                          <MagneticWrap>
                            <a
                              href="/work"
                              onClick={(e) => {
                                e.preventDefault();
                                navigateToPage('work');
                              }}
                              className="group btn-pill-solid inline-flex h-12 items-center gap-2 px-6 text-sm font-medium whitespace-nowrap sm:px-7"
                            >
                              <SlotRollText>See my work</SlotRollText>
                              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                            </a>
                          </MagneticWrap>

                          <MagneticWrap>
                            <a
                              href="/about"
                              onClick={(e) => {
                                e.preventDefault();
                                navigateToPage('about');
                              }}
                              className="group btn-pill-ghost inline-flex h-12 items-center px-6 text-sm font-medium whitespace-nowrap sm:px-7"
                            >
                              <SlotRollText hoverClassName="text-[var(--accent)]">
                                Read my story
                              </SlotRollText>
                            </a>
                          </MagneticWrap>
                        </div>
                      </Reveal>
                    </ScrollParallax>

                    {/* Mobile Second (order-2), Desktop Left (lg:order-1): 3D Tilted Editorial Portrait Card + Orbital Chips */}
                    <ScrollParallax offset={-24} className="order-2 mx-auto w-full max-w-[420px] lg:order-1 lg:col-span-5">
                      <Reveal y={28} duration={0.85}>
                        <Tilt3D maxTilt={7}>
                          <figure className="relative">
                            {/* Subtle gold & sage atmospheric halo (replaces harsh lime-green) */}
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute -inset-4 -z-10 rounded-[36px] opacity-65 blur-2xl"
                              style={{
                                background:
                                  'radial-gradient(60% 55% at 32% 28%, rgba(255,227,138,0.20) 0%, rgba(154,167,154,0.16) 48%, transparent 78%)',
                              }}
                            />

                            <div className="relative overflow-hidden rounded-[28px] border border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl">
                              <img
                                src={portraitSrc}
                                alt={`Studio portrait of ${siteContent.profile.name}`}
                                width={900}
                                height={1125}
                                fetchPriority="high"
                                className="aspect-[4/4.35] w-full object-cover object-top transition-transform duration-700 ease-out hover:scale-[1.03]"
                              />
                              <div
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/65 via-black/20 to-transparent"
                              />
                            </div>

                            {/* Floating Chip 1 — Top Left (orbital vertical bob) */}
                            <div className="animate-float-a absolute -top-3.5 left-5 hidden items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--glass-solid)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] shadow-lg backdrop-blur-md sm:inline-flex">
                              <Globe className="h-3.5 w-3.5 text-[var(--accent)]" />
                              <span>Web Apps</span>
                            </div>

                            {/* Floating Chip 2 — Top Right (orbital vertical bob) */}
                            <div className="animate-float-b absolute -right-3 top-10 hidden items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--glass-solid)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] shadow-lg backdrop-blur-md sm:inline-flex">
                              <Bot className="h-3.5 w-3.5 text-[var(--accent)]" />
                              <span>AI Agents</span>
                            </div>

                            {/* Floating Chip 3 — Mid Left (orbital vertical bob) */}
                            <div className="animate-float-c absolute -left-4 top-1/2 hidden items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--glass-solid)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] shadow-lg backdrop-blur-md sm:inline-flex">
                              <Workflow className="h-3.5 w-3.5 text-[var(--accent)]" />
                              <span>Automations</span>
                            </div>

                            {/* Bottom Floating Status Bar Overlay */}
                            <figcaption className="animate-pc-float absolute -bottom-3.5 right-4 left-4 flex items-center justify-between gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--glass-solid)] px-4 py-2 text-xs text-[var(--ink)] shadow-xl backdrop-blur-md sm:left-auto">
                              <span className="inline-flex items-center gap-2">
                                <span className="relative flex h-2 w-2" aria-hidden="true">
                                  <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-[var(--sun)] opacity-75" />
                                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--sun)]" />
                                </span>
                                <span className="font-medium">
                                  <span className="text-[var(--accent)]">
                                    {siteContent.profile.statusBadgePrefix}
                                  </span>{' '}
                                  {siteContent.profile.statusBadgeText}
                                </span>
                              </span>
                              <span className="font-mono text-[10px] tracking-wider text-[var(--muted)] uppercase">
                                {siteContent.profile.statusBadgeTag}
                              </span>
                            </figcaption>
                          </figure>
                        </Tilt3D>
                      </Reveal>
                    </ScrollParallax>
                  </div>

                  {/* 4-Column Honest Snapshot Cards Strip (Unclipped Stat Numbers — Bug #5 Fixed) */}
                  {siteContent.sectionVisibility.showHeroStats && (
                    <ScrollParallax offset={12}>
                      <div
                        className="mt-16 grid grid-cols-2 gap-4 lg:mt-20 lg:grid-cols-4"
                        role="region"
                        aria-label="Portfolio overview"
                      >
                        {[
                          { value: String(siteContent.projects.length), label: 'PROJECTS & SYSTEMS', gold: true },
                          { value: '01', label: 'LIVE WEB APP (ZAPLINK)', gold: false },
                          { value: `0${siteContent.startups.length}`, label: 'VENTURES IN MOTION', gold: true },
                          { value: String(allSkills.length), label: 'CORE TOOLS & APIS', gold: false },
                        ].map((stat, idx) => (
                          <Reveal key={stat.label} delay={idx * 0.08} y={20}>
                            <SpotlightCard className="group p-6 sm:p-7">
                              <p
                                className={`font-serif-editorial overflow-visible pb-1 text-4xl leading-[1.18] tabular-nums transition-transform duration-300 group-hover:-translate-y-0.5 sm:text-5xl ${
                                  stat.gold ? 'text-[var(--accent)]' : 'text-[var(--ink)]'
                                }`}
                              >
                                <CountUpStat value={stat.value} durationMs={900 + idx * 140} />
                              </p>
                              <p className="mt-2 font-mono text-[10.5px] tracking-[0.14em] text-[var(--muted)] uppercase transition-colors duration-300 group-hover:text-[var(--ink-soft)]">
                                {stat.label}
                              </p>
                            </SpotlightCard>
                          </Reveal>
                        ))}
                      </div>
                    </ScrollParallax>
                  )}
                </section>

                {/* Double-Row Counter-Scrolling Editorial Serif Marquee Divider */}
                {siteContent.sectionVisibility.showMarquee && (
                  <DoubleEditorialMarquee
                    topItems={siteContent.marquee.topItems}
                    bottomItems={siteContent.marquee.bottomItems}
                  />
                )}

                {/* THE STORY — Three Chapters. One Idea. (Exact Reference Obsidian + Sage + Sun Triad) */}
                {siteContent.sectionVisibility.showChapters && <section className="chapter-aura mx-auto max-w-[1160px] px-5 py-16 sm:px-8 sm:py-24">
                  <div className="mx-auto max-w-2xl text-center">
                    <EyebrowReveal>
                      <p className="font-mono text-[11px] text-[var(--accent)] uppercase">
                        The story
                      </p>
                    </EyebrowReveal>
                    <h2 className="font-serif-editorial mt-3 text-4xl leading-[1.06] text-[var(--ink)] sm:text-6xl">
                      <RevealLine delay={0.08}>
                        Three chapters.{' '}
                        <em className="italic text-[var(--accent)]">One idea.</em>
                      </RevealLine>
                    </h2>
                    <Reveal delay={0.16} y={16}>
                      <p className="mt-4 text-sm leading-relaxed text-[var(--muted)] sm:text-base">
                        People shouldn&apos;t spend their day on repetitive work a system can handle.
                        Explore who I am, what I&apos;ve built, and what I&apos;m building now.
                      </p>
                    </Reveal>
                  </div>

                  <ScrollParallax offset={14}>
                  <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3">
                    {/* Chapter 01 Card — Exact Reference Obsidian Surface + Sun-Gold 01 + Monochrome Portrait */}
                    {isChapterPublished('about') && (
                    <Reveal delay={0.06} y={24}>
                      <Tilt3D maxTilt={5}>
                        <button
                          type="button"
                          onClick={() => navigateToPage('about')}
                          style={{ boxShadow: 'var(--shadow)' }}
                          className="group relative flex h-[286px] w-full flex-col justify-between overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-7 text-left text-[var(--ink)] transition-all duration-300 hover:-translate-y-1 hover:border-[var(--border-strong)]"
                        >
                          <img
                            src={portraitSrc}
                            alt=""
                            aria-hidden="true"
                            loading="lazy"
                            width={400}
                            height={500}
                            className="pointer-events-none absolute -right-2 top-0 h-full w-[56%] object-cover object-top grayscale opacity-24 transition-all duration-500 group-hover:scale-[1.03] group-hover:opacity-34"
                            style={{
                              maskImage:
                                'linear-gradient(to left, rgba(0,0,0,0.92) 32%, rgba(0,0,0,0) 100%)',
                              WebkitMaskImage:
                                'linear-gradient(to left, rgba(0,0,0,0.92) 32%, rgba(0,0,0,0) 100%)',
                            }}
                          />
                          <div className="relative z-10">
                            <span className="font-serif-editorial inline-block text-5xl text-[var(--accent)] transition-transform duration-300 group-hover:-translate-y-0.5">
                              01
                            </span>
                            <h3 className="font-serif-editorial font-tracking-hover mt-5 italic text-3xl text-[var(--ink)] group-hover:text-[var(--accent)]">
                              About me
                            </h3>
                            <p className="mt-2 max-w-[220px] text-xs leading-relaxed text-[var(--muted)]">
                              Who I am, my journey so far, and why I build practical AI systems.
                            </p>
                          </div>
                          <span className="relative z-10 inline-flex items-center gap-1.5 font-mono text-[10.5px] font-medium tracking-[0.14em] text-[var(--accent)] uppercase">
                            <SlotRollText>Read chapter</SlotRollText>
                            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                          </span>
                        </button>
                      </Tilt3D>
                    </Reveal>
                    )}

                    {/* Chapter 02 Card — Exact Reference Sage-Tinted Surface + Slate-Sage 02 + Monochrome Visual */}
                    {isChapterPublished('work') && (
                    <Reveal delay={0.14} y={24}>
                      <Tilt3D maxTilt={5}>
                        <button
                          type="button"
                          onClick={() => navigateToPage('work')}
                          style={{
                            boxShadow: 'var(--shadow)',
                            background:
                              'linear-gradient(145deg, var(--sage-soft) 0%, var(--surface) 62%, var(--surface) 100%)',
                          }}
                          className="group relative flex h-[286px] w-full flex-col justify-between overflow-hidden rounded-[24px] border border-[var(--border)] p-7 text-left text-[var(--ink)] transition-all duration-300 hover:-translate-y-1 hover:border-[var(--border-strong)]"
                        >
                          <img
                            src={STOCK_IMAGES.darkCode}
                            alt=""
                            aria-hidden="true"
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="pointer-events-none absolute right-0 top-0 h-full w-[60%] object-cover grayscale opacity-24 transition-all duration-500 group-hover:scale-[1.04] group-hover:opacity-34"
                            style={{
                              maskImage:
                                'linear-gradient(to left, rgba(0,0,0,0.92) 35%, rgba(0,0,0,0) 100%)',
                              WebkitMaskImage:
                                'linear-gradient(to left, rgba(0,0,0,0.92) 35%, rgba(0,0,0,0) 100%)',
                            }}
                          />
                          <div className="relative z-10">
                            <span className="font-serif-editorial inline-block text-5xl text-[var(--sage)] transition-transform duration-300 group-hover:-translate-y-0.5">
                              02
                            </span>
                            <h3 className="font-serif-editorial font-tracking-hover mt-5 italic text-3xl text-[var(--ink)] group-hover:text-[var(--accent)]">
                              What I&apos;ve built
                            </h3>
                            <p className="mt-2 max-w-[225px] text-xs leading-relaxed text-[var(--muted)]">
                              3D project showcase, ZapLink live on Vercel &amp; system blueprints.
                            </p>
                          </div>
                          <span className="relative z-10 inline-flex items-center gap-1.5 font-mono text-[10.5px] font-medium tracking-[0.14em] text-[var(--ink-soft)] uppercase">
                            <SlotRollText>Read chapter</SlotRollText>
                            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                          </span>
                        </button>
                      </Tilt3D>
                    </Reveal>
                    )}

                    {/* Chapter 03 Card — Exact Reference Sun-Yellow #FFE38A Card with Dark Ink */}
                    {isChapterPublished('now') && (
                    <Reveal delay={0.22} y={24}>
                      <Tilt3D maxTilt={5}>
                        <button
                          type="button"
                          onClick={() => navigateToPage('now')}
                          style={{ boxShadow: 'var(--shadow)' }}
                          className="group relative flex h-[286px] w-full flex-col justify-between overflow-hidden rounded-[24px] border border-[var(--sun)] bg-[var(--sun)] p-7 text-left text-[var(--on-sun)] transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl hover:shadow-[#FFE38A]/20"
                        >
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute -right-8 top-0 h-full w-[58%] bg-gradient-to-l from-[#1C1D20]/30 via-[#1C1D20]/10 to-transparent"
                          />
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -right-4 top-8 font-sans text-5xl font-extrabold tracking-tight text-[#1C1D20]/[0.12]"
                          >
                            VECTORA
                          </span>
                          <div className="relative z-10">
                            <span className="font-serif-editorial inline-block text-5xl text-[var(--on-sun)] transition-transform duration-300 group-hover:-translate-y-0.5">
                              03
                            </span>
                            <h3 className="font-serif-editorial font-tracking-hover mt-5 italic text-3xl text-[var(--on-sun)]">
                              What I&apos;m building now
                            </h3>
                            <p className="mt-2 max-w-[235px] text-xs leading-relaxed text-[var(--on-sun)]/78">
                              Co-building VECTORA AI (Vectorai.tech), developing S³AI+, and AI tools.
                            </p>
                          </div>
                          <span className="relative z-10 inline-flex items-center gap-1.5 font-mono text-[10.5px] font-medium tracking-[0.14em] text-[var(--on-sun)] uppercase">
                            <SlotRollText>Read chapter</SlotRollText>
                            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                          </span>
                        </button>
                      </Tilt3D>
                    </Reveal>
                    )}
                  </div>
                  </ScrollParallax>
                </section>}

                {/* TESTIMONIALS — Collaborator & Client Feedback (Admin Toggleable) */}
                {siteContent.sectionVisibility.showTestimonials &&
                  (siteContent.testimonials?.length ?? 0) > 0 && (
                    <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
                      <div className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                          <EyebrowReveal>Client &amp; Collaborator Notes</EyebrowReveal>
                          <h2 className="font-serif-editorial mt-2 text-3xl text-[var(--ink)] sm:text-4xl">
                            Words from teams <em className="italic text-[var(--accent)]">I&apos;ve built with.</em>
                          </h2>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                        {(siteContent.testimonials ?? []).map((item, idx) => (
                          <Reveal key={item.id || idx} delay={0.06 * idx} y={16}>
                            <SpotlightCard className="flex h-full flex-col justify-between p-6">
                              <p className="text-sm leading-relaxed text-[var(--ink-soft)]">
                                &ldquo;{item.quote}&rdquo;
                              </p>
                              <div className="mt-6 border-t border-[var(--border)] pt-4">
                                <p className="text-sm font-medium text-[var(--ink)]">{item.name}</p>
                                <p className="mt-0.5 font-mono text-[10.5px] tracking-[0.06em] text-[var(--muted)]">
                                  {[item.role, item.company].filter(Boolean).join(' · ')}
                                </p>
                              </div>
                            </SpotlightCard>
                          </Reveal>
                        ))}
                      </div>
                    </section>
                  )}

                {/* FIND ME ONLINE — Social Media Profile Cards (Reference Website Layout) */}
                {siteContent.sectionVisibility.showSocialCards && (
                  <SocialProfileCards cards={siteContent.socialCards} />
                )}
              </motion.div>
            )}

            {/* =================================================================
                PAGE 01 — ABOUT (/about)
                "Entrepreneur first. Builder always." + Tilted Portrait +
                "Three rules I build by." + Animated Train-Window Journey +
                Toolkit Cloud + Next Chapter Card
            ================================================================== */}
            {currentPage === 'about' && (
              <motion.div
                key="page-about"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.34, ease: EASE_SMOOTH }}
              >
                <section id="about" className="mx-auto max-w-[1160px] px-5 pt-28 pb-24 sm:px-8 sm:pt-36">
                  <div className="mx-auto max-w-2xl text-center">
                    <Reveal y={14}>
                      <p className="inline-flex items-center gap-3 font-mono text-[10.5px] tracking-[0.18em] uppercase">
                        <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-[var(--accent)]">
                          Chapter 01
                        </span>
                        <span className="text-[var(--muted)]">About me</span>
                      </p>
                    </Reveal>

                    <h1 className="font-serif-editorial mt-5 text-5xl leading-[1.02] text-[var(--ink)] sm:text-7xl">
                      <RevealLine delay={0.08}>{siteContent.about.chapterTitle}</RevealLine>
                      <RevealLine delay={0.18}>
                        <em className="italic text-[var(--accent)]">
                          {siteContent.about.chapterAccent}
                        </em>
                      </RevealLine>
                    </h1>

                    <Reveal delay={0.24} y={16}>
                      <p className="mt-5 text-sm leading-relaxed text-[var(--muted)] sm:text-base">
                        {siteContent.about.chapterSubtitle}
                      </p>
                    </Reveal>
                  </div>

                  {/* Tilted 3D Portrait + Bio Split */}
                  <div className="mt-16 grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-14">
                    <ScrollParallax offset={-18} className="mx-auto w-full max-w-[380px] lg:col-span-5">
                      <Reveal y={28}>
                        <Tilt3D maxTilt={6}>
                          <div className="-rotate-2 overflow-hidden rounded-[26px] border border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl transition-transform duration-500 ease-out hover:rotate-0">
                            <img
                              src={portraitSrc}
                              alt={`${siteContent.profile.name} — Entrepreneur and AI Builder`}
                              loading="lazy"
                              width={900}
                              height={1125}
                              className="aspect-[4/4.6] w-full object-cover object-top"
                            />
                          </div>
                        </Tilt3D>
                      </Reveal>
                    </ScrollParallax>

                    <div className="lg:col-span-7">
                      <Reveal y={18}>
                        <p className="text-base leading-relaxed text-[var(--ink)] sm:text-lg">
                          {siteContent.about.lead}
                        </p>
                      </Reveal>

                      <div className="mt-4 space-y-4 text-sm leading-relaxed text-[var(--muted)] sm:text-base">
                        {siteContent.about.paragraphs.map((p, idx) => (
                          <Reveal key={p} delay={0.08 * (idx + 1)} y={16}>
                            <p>{p}</p>
                          </Reveal>
                        ))}
                      </div>

                      {/* 2 Honest Editorial Fact Cards */}
                      <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {siteContent.about.factCards.map((fact, idx) => (
                          <Reveal key={fact.label + idx} delay={0.22 + idx * 0.06} y={16}>
                            <SpotlightCard className="p-5">
                              <p className="font-mono text-[10px] tracking-[0.16em] text-[var(--accent)] uppercase">
                                {fact.label}
                              </p>
                              <p className="mt-1.5 text-sm font-medium text-[var(--ink)]">
                                {fact.title}
                              </p>
                              <p className="mt-0.5 text-xs text-[var(--muted)]">{fact.subtitle}</p>
                            </SpotlightCard>
                          </Reveal>
                        ))}
                      </div>

                      {(siteContent.profile.resumeUrl || PERSONAL_PROFILE.resumeUrl) && (
                        <div className="mt-7 flex flex-wrap items-center gap-3">
                          <a
                            href={resolveMediaUrl(
                              siteContent.profile.resumeUrl || PERSONAL_PROFILE.resumeUrl || ''
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            download
                            className="btn-pill-solid inline-flex h-11 items-center gap-2 px-5 text-xs font-medium"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Download Resume (PDF)</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => navigateToPage('contact')}
                            className="btn-pill-ghost inline-flex h-11 items-center gap-2 px-5 text-xs font-medium"
                          >
                            <span>Discuss a Project</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Three Rules I Build By */}
                  <div className="mt-24">
                    <div className="text-center">
                      <Reveal y={14}>
                        <p className="font-mono text-[10.5px] tracking-[0.18em] text-[var(--accent)] uppercase">
                          Principles
                        </p>
                      </Reveal>
                      <h2 className="font-serif-editorial mt-2 text-4xl text-[var(--ink)] sm:text-5xl">
                        <RevealLine delay={0.08}>
                          Three rules <em className="italic text-[var(--accent)]">I build by.</em>
                        </RevealLine>
                      </h2>
                    </div>

                    <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
                      {siteContent.about.builderRules.map((rule, idx) => (
                        <Reveal key={rule.num} delay={idx * 0.09} y={22}>
                          <SpotlightCard className="h-full p-7">
                            <span className="font-mono text-[11px] text-[var(--muted)]">{rule.num}</span>
                            <h3 className="font-serif-editorial mt-4 text-3xl text-[var(--ink)]">
                              {rule.title}
                            </h3>
                            <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
                              {rule.body}
                            </p>
                          </SpotlightCard>
                        </Reveal>
                      ))}
                    </div>
                  </div>

                  {/* Signature Animated Train-Window Journey ("WHERE / The road so far.") */}
                  {siteContent.sectionVisibility.showTrainJourney && (
                    <TrainWindowJourney
                      stops={siteContent.about.journey}
                      learningAreas={siteContent.learningAreas}
                    />
                  )}

                  {/* Toolkit Cloud ("The tools I reach for.") */}
                  {siteContent.sectionVisibility.showToolkit && (
                    <div className="mt-24 text-center">
                      <Reveal y={14}>
                        <p className="font-mono text-[10.5px] tracking-[0.18em] text-[var(--accent)] uppercase">
                          Toolkit
                        </p>
                      </Reveal>
                      <h2 className="font-serif-editorial mt-2 text-4xl text-[var(--ink)] sm:text-5xl">
                        <RevealLine delay={0.08}>
                          The tools <em className="italic text-[var(--accent)]">I reach for.</em>
                        </RevealLine>
                      </h2>
                      <p className="mt-2 text-xs text-[var(--muted)]">
                        Click any tool to inspect matching projects in Work
                      </p>

                      <Reveal delay={0.14} y={18}>
                        <div className="mx-auto mt-8 flex max-w-[820px] flex-wrap items-center justify-center gap-2.5">
                          {allSkills.map((skill) => {
                            const active = activeSkillFilter === skill;
                            return (
                              <motion.button
                                key={skill}
                                type="button"
                                whileHover={{ y: -2 }}
                                whileTap={{ scale: 0.96 }}
                                onClick={() => {
                                  setActiveSkillFilter(active ? null : skill);
                                  if (!active) navigateToPage('work');
                                }}
                                className={`rounded-full border px-4 py-2 text-xs font-medium transition-colors duration-200 ${
                                  active
                                    ? 'border-[var(--sun)] bg-[var(--sun)] text-[var(--on-sun)]'
                                    : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink-soft)] hover:border-[var(--accent)] hover:text-[var(--ink)]'
                                }`}
                              >
                                {skill}
                              </motion.button>
                            );
                          })}
                        </div>
                      </Reveal>
                    </div>
                  )}

                  {/* Next Chapter Card -> Work */}
                  <div className="mt-24">
                    <button
                      type="button"
                      onClick={() => navigateToPage('work')}
                      className="group flex w-full flex-col items-start justify-between gap-4 rounded-[26px] border border-[var(--border-strong)] bg-[var(--surface)] p-7 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-[var(--accent)] sm:flex-row sm:items-center sm:p-9"
                    >
                      <div>
                        <p className="font-mono text-[10.5px] tracking-[0.18em] text-[var(--accent)] uppercase">
                          Next · Chapter 02
                        </p>
                        <p className="font-serif-editorial mt-2 text-3xl text-[var(--ink)] sm:text-4xl">
                          What I&apos;ve built,{' '}
                          <em className="italic text-[var(--accent)]">and how.</em>
                        </p>
                      </div>
                      <span className="btn-pill-solid inline-flex h-11 shrink-0 items-center gap-2 px-6 text-xs font-medium">
                        <span>Go to Work</span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                      </span>
                    </button>
                  </div>
                </section>
              </motion.div>
            )}

            {/* =================================================================
                PAGE 02 — WORK (/work)
                3D Coverflow Project Slider + Flagship ZapLink Live Frame +
                Interactive System Blueprints & Builder's Field Notes
                (No duplicate project cards grid!)
            ================================================================== */}
            {currentPage === 'work' && (
              <motion.div
                key="page-work"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.34, ease: EASE_SMOOTH }}
              >
                <section id="work" className="mx-auto max-w-[1160px] px-5 pt-28 pb-24 sm:px-8 sm:pt-36">
                  <div className="mx-auto max-w-2xl text-center">
                    <Reveal y={14}>
                      <p className="inline-flex items-center gap-3 font-mono text-[10.5px] tracking-[0.18em] uppercase">
                        <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-[var(--accent)]">
                          Chapter 02
                        </span>
                        <span className="text-[var(--muted)]">What I&apos;ve built</span>
                      </p>
                    </Reveal>

                    <h1 className="font-serif-editorial mt-5 text-5xl leading-[1.02] text-[var(--ink)] sm:text-7xl">
                      <RevealLine delay={0.08}>What I&apos;ve built,</RevealLine>
                      <RevealLine delay={0.18}>
                        <em className="italic text-[var(--accent)]">and how.</em>
                      </RevealLine>
                    </h1>

                    <Reveal delay={0.24} y={16}>
                      <p className="mt-4 text-sm leading-relaxed text-[var(--muted)] sm:text-base">
                        Swipe, drag, or click through the interactive project deck, try ZapLink live,
                        and inspect the system architectures underneath.
                      </p>
                    </Reveal>

                    {activeSkillFilter && (
                      <div className="mt-5 flex justify-center">
                        <button
                          type="button"
                          onClick={() => setActiveSkillFilter(null)}
                          className="inline-flex items-center gap-2 rounded-full border border-[var(--accent)]/55 bg-[var(--accent-soft)] px-4 py-1.5 text-xs font-medium text-[var(--accent)] transition-opacity hover:opacity-85"
                        >
                          <span>
                            Filtered by tool: {activeSkillFilter} ({sliderProjects.length})
                          </span>
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Signature 3D Coverflow Interactive Slider */}
                  <div className="mt-12">
                    <ProjectCoverflowSlider
                      key={activeSkillFilter || 'all-projects'}
                      projects={sliderProjects}
                      onSelectProject={(project) => setActiveProject(project)}
                    />
                  </div>

                  {/* Flagship Live Web App Browser-Frame Showcase — ZapLink */}
                  {siteContent.sectionVisibility.showZapLinkFrame && featuredZapLink && (
                    <Reveal delay={0.1} y={24} className="mt-14">
                      <SpotlightCard interactive={false} className="p-6 sm:p-9">
                        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
                          <div className="lg:col-span-5">
                            <p className="font-mono text-[10.5px] tracking-[0.16em] text-[var(--accent)] uppercase">
                              01 · Live Web App · Deployed on Vercel
                            </p>
                            <div className="mt-3 flex items-center gap-3">
                              <ZapLinkLogo size={38} />
                              <h2 className="font-serif-editorial text-4xl text-[var(--ink)]">
                                {featuredZapLink.title}
                              </h2>
                            </div>
                            <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
                              {featuredZapLink.fullDescription}
                            </p>

                            <div className="mt-6 flex flex-wrap items-center gap-2.5">
                              <a
                                href={featuredZapLink.liveUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn-pill-solid inline-flex h-10 items-center gap-2 px-5 text-xs font-medium whitespace-nowrap"
                              >
                                <span>Visit ZapLink</span>
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>

                              <button
                                type="button"
                                onClick={() => setShowLiveZapLinkEmbed((prev) => !prev)}
                                className="btn-pill-ghost inline-flex h-10 items-center gap-1.5 px-4 text-xs font-medium whitespace-nowrap"
                              >
                                <Play className="h-3 w-3" />
                                <span>{showLiveZapLinkEmbed ? 'Hide Preview' : 'Try Live Here'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setActiveProject(featuredZapLink)}
                                className="inline-flex h-10 items-center gap-1 px-3 text-xs font-medium text-[var(--accent)] transition-opacity hover:opacity-80"
                              >
                                <span>Case Study</span>
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Right macOS Browser Chrome Showcase */}
                          <div className="lg:col-span-7">
                            {showLiveZapLinkEmbed ? (
                              <ZapLinkLiveFrame heightClass="h-[340px] sm:h-[380px]" />
                            ) : (
                              <div className="overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[#09090B] shadow-2xl">
                                <div className="flex items-center justify-between border-b border-white/10 bg-[#121215] px-4 py-2.5">
                                  <div className="flex items-center gap-1.5" aria-hidden="true">
                                    <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F56]" />
                                    <span className="h-2.5 w-2.5 rounded-full bg-[#FFBD2E]" />
                                    <span className="h-2.5 w-2.5 rounded-full bg-[#27C93F]" />
                                  </div>
                                  <span className="font-mono text-[11px] text-[#8D9197]">
                                    zaplink-lemon.vercel.app
                                  </span>
                                  <span className="w-10" aria-hidden="true" />
                                </div>
                                <div className="relative flex min-h-[250px] flex-col items-center justify-center p-8 text-center">
                                  <Zap className="h-8 w-8 text-[#FFE38A]" />
                                  <p className="font-serif-editorial mt-3 text-3xl text-[#F2F4F1] sm:text-4xl">
                                    Shorten links faster,{' '}
                                    <em className="italic text-[#FFE38A]">cleaner.</em>
                                  </p>
                                  <p className="mt-2 max-w-sm text-xs text-[#8D9197]">
                                    Click &ldquo;Try Live Here&rdquo; to load the interactive live
                                    deployment right inside this frame.
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => setShowLiveZapLinkEmbed(true)}
                                    className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#FFE38A] px-5 py-2 text-xs font-semibold text-[#1C1D20] transition-transform hover:scale-[1.03]"
                                  >
                                    <Play className="h-3 w-3" />
                                    <span>Launch Interactive Preview</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </SpotlightCard>
                    </Reveal>
                  )}

                  {/* Interactive System Blueprints + Client Project Estimator */}
                  <SystemsAndNotesSection
                    onSelectProject={(project) => setActiveProject(project)}
                    onApplyEstimate={handleApplyClientEstimate}
                    projects={siteContent.projects}
                    showBlueprints={siteContent.sectionVisibility.showSystemBlueprints}
                    showFieldNotes={false}
                  />

                  {/* Chapter Navigation matching Reference (Previous About me | Next · Chapter 03) */}
                  <nav aria-label="Chapters" className="mt-24 grid grid-cols-1 gap-4 md:grid-cols-12">
                    <button
                      type="button"
                      onClick={() => navigateToPage('about')}
                      style={{ boxShadow: 'var(--shadow)' }}
                      className="group flex flex-col justify-between rounded-[26px] border border-[var(--border)] bg-[var(--surface)] p-7 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-[var(--border-strong)] md:col-span-4"
                    >
                      <p className="font-mono text-[10.5px] tracking-[0.18em] text-[var(--muted)] uppercase">
                        Previous
                      </p>
                      <p className="font-serif-editorial mt-4 text-3xl text-[var(--ink)]">
                        About me
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigateToPage('now')}
                      style={{ boxShadow: 'var(--shadow)' }}
                      className="group flex flex-col items-start justify-between gap-4 rounded-[26px] border border-[var(--border-strong)] bg-[var(--surface)] p-7 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-[var(--accent)] sm:flex-row sm:items-center sm:p-9 md:col-span-8"
                    >
                      <div>
                        <p className="font-mono text-[10.5px] tracking-[0.18em] text-[var(--accent)] uppercase">
                          Next · Chapter 03
                        </p>
                        <p className="font-serif-editorial mt-2 text-3xl text-[var(--ink)] sm:text-4xl">
                          Building{' '}
                          <em className="italic text-[var(--accent)]">VECTORA AI &amp; S³AI+.</em>
                        </p>
                      </div>
                      <span className="btn-pill-solid inline-flex h-11 shrink-0 items-center gap-2 px-6 text-xs font-medium">
                        <span>See What&apos;s Now</span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                      </span>
                    </button>
                  </nav>
                </section>
              </motion.div>
            )}

            {/* =================================================================
                PAGE 03 — NOW (/now)
                "Building VECTORA AI." + S³AI+ + Six Ways + Four Steps
            ================================================================== */}
            {currentPage === 'now' && (
              <motion.div
                key="page-now"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.34, ease: EASE_SMOOTH }}
              >
                <section id="now" className="mx-auto max-w-[1160px] px-5 pt-28 pb-24 sm:px-8 sm:pt-36">
                  <div className="mx-auto max-w-2xl text-center">
                    <Reveal y={14}>
                      <p className="inline-flex items-center gap-3 font-mono text-[10.5px] tracking-[0.18em] uppercase">
                        <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-[var(--accent)]">
                          Chapter 03
                        </span>
                        <span className="text-[var(--muted)]">What I&apos;m doing now</span>
                      </p>
                    </Reveal>

                    <h1 className="font-serif-editorial mt-5 text-5xl leading-[1.02] text-[var(--ink)] sm:text-7xl">
                      <RevealLine delay={0.08}>
                        Building <em className="italic text-[var(--accent)]">VECTORA AI.</em>
                      </RevealLine>
                    </h1>

                    <Reveal delay={0.18} y={16}>
                      <p className="mt-4 text-sm leading-relaxed text-[var(--muted)] sm:text-base">
                        Co-building an AI &amp; automation venture (Vectorai.tech) delivering
                        practical AI agents and business workflow systems, alongside developing S³AI+.
                      </p>
                    </Reveal>
                  </div>

                  {/* Ventures Cards — Warm Olive-Gold Reference Tinted Surface */}
                  <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2">
                    {siteContent.startups.map((startup, idx) => (
                      <Reveal key={startup.id} delay={idx * 0.1} y={24}>
                        <div
                          style={{
                            boxShadow: 'var(--shadow)',
                            background:
                              'linear-gradient(155deg, var(--venture-tint-from) 0%, var(--venture-tint-via) 52%, var(--venture-tint-to) 100%)',
                          }}
                          className="h-full rounded-[24px] border border-[var(--border-strong)] p-7 transition-all duration-300 hover:-translate-y-0.5 hover:border-[var(--accent)]/55 sm:p-8"
                        >
                          <article className="flex h-full flex-col justify-between">
                            <div>
                              <div className="flex items-center gap-4">
                                {startup.id === 'vectora-ai' ? (
                                  <VectoraLogo size={44} />
                                ) : (
                                  <S3AiLogo size={44} />
                                )}
                                <div>
                                  <p className="font-mono text-[10.5px] tracking-wider text-[var(--accent)] uppercase">
                                    {startup.category}
                                  </p>
                                  <h2 className="font-serif-editorial mt-0.5 text-3xl text-[var(--ink)]">
                                    {startup.name}
                                  </h2>
                                </div>
                              </div>

                              <p className="mt-5 border-y border-[var(--border)] py-3 text-xs text-[var(--ink-soft)]">
                                <span className="text-[var(--muted)]">{startup.founderLabel}</span>
                                <span className="mx-2 text-[var(--border-strong)]">·</span>
                                <span>{startup.role}</span>
                              </p>

                              <p className="mt-4 text-sm leading-relaxed text-[var(--muted)]">
                                {startup.description}
                              </p>

                              <ul className="mt-4 space-y-1.5 text-sm text-[var(--ink-soft)]">
                                {startup.services.map((service) => (
                                  <li key={service}>· {service}</li>
                                ))}
                              </ul>
                            </div>

                            <p className="mt-6 border-t border-[var(--border)] pt-4 font-mono text-[11px] text-[var(--muted)]">
                              {startup.websiteStatus}
                            </p>
                          </article>
                        </div>
                      </Reveal>
                    ))}
                  </div>

                  {/* Six Ways We Save You Time */}
                  <div className="mt-20">
                    <div className="text-center">
                      <Reveal y={14}>
                        <p className="font-mono text-[10.5px] tracking-[0.18em] text-[var(--accent)] uppercase">
                          What we build
                        </p>
                      </Reveal>
                      <h2 className="font-serif-editorial mt-2 text-4xl text-[var(--ink)] sm:text-5xl">
                        <RevealLine delay={0.08}>
                          Six ways we <em className="italic text-[var(--accent)]">save you time.</em>
                        </RevealLine>
                      </h2>
                    </div>

                    <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {siteContent.capabilities.map((cap, idx) => {
                        const Icon = CAPABILITY_ICON_MAP[cap.iconName] ?? Bot;
                        return (
                          <Reveal key={cap.id} delay={idx * 0.06} y={20}>
                            <SpotlightCard className="h-full p-6">
                              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent)]">
                                <Icon className="h-4 w-4" />
                              </span>
                              <h3 className="mt-4 text-base font-semibold text-[var(--ink)]">
                                {cap.title}
                              </h3>
                              <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
                                {cap.body}
                              </p>
                            </SpotlightCard>
                          </Reveal>
                        );
                      })}
                    </div>
                  </div>

                  {/* How a Build Runs — Four Steps, No Surprises */}
                  <div className="mt-20">
                    <div className="text-center">
                      <Reveal y={14}>
                        <p className="font-mono text-[10.5px] tracking-[0.18em] text-[var(--accent)] uppercase">
                          How a build runs
                        </p>
                      </Reveal>
                      <h2 className="font-serif-editorial mt-2 text-4xl text-[var(--ink)] sm:text-5xl">
                        <RevealLine delay={0.08}>
                          Four steps, <em className="italic text-[var(--accent)]">no surprises.</em>
                        </RevealLine>
                      </h2>
                    </div>

                    <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      {siteContent.processSteps.map((step, idx) => (
                        <Reveal key={step.num + idx} delay={idx * 0.08} y={20}>
                          <SpotlightCard className="h-full p-6">
                            <span className="font-serif-editorial text-3xl text-[var(--accent)]">
                              {step.num}
                            </span>
                            <h3 className="mt-3 text-base font-semibold text-[var(--ink)]">
                              {step.title}
                            </h3>
                            <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
                              {step.body}
                            </p>
                          </SpotlightCard>
                        </Reveal>
                      ))}
                    </div>
                  </div>

                  {/* Next CTA Card -> Contact (Exact Reference Sun #FFE38A Band) */}
                  <div className="mt-24">
                    <button
                      type="button"
                      onClick={() => navigateToPage('contact')}
                      style={{ boxShadow: 'var(--shadow)' }}
                      className="group flex w-full flex-col items-start justify-between gap-4 rounded-[26px] border border-[var(--sun)] bg-[var(--sun)] p-7 text-left text-[var(--on-sun)] transition-all duration-300 hover:-translate-y-0.5 sm:flex-row sm:items-center sm:p-9"
                    >
                      <div>
                        <p className="font-mono text-[10.5px] tracking-[0.18em] text-[var(--on-sun)]/75 uppercase">
                          Ready to build?
                        </p>
                        <p className="font-serif-editorial mt-2 text-3xl text-[var(--on-sun)] sm:text-4xl">
                          Let&apos;s build <em className="italic">something practical.</em>
                        </p>
                      </div>
                      <span className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-[var(--on-sun)] px-6 text-xs font-medium text-[#FAFBF9]">
                        <span>Let&apos;s talk</span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                      </span>
                    </button>
                  </div>
                </section>
              </motion.div>
            )}

            {/* Notes page removed per user request */}

            {/* =================================================================
                PAGE 05 — CONTACT (/contact)
                Split Panel + Free-Text "What do you need?" Input + Booking Link +
                Cloud Inbox + Gemini Decision 1 Check
            ================================================================== */}
            {currentPage === 'contact' && (
              <motion.div
                key="page-contact"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.34, ease: EASE_SMOOTH }}
              >
                <section id="contact" className="mx-auto max-w-[1160px] px-5 pt-28 pb-24 sm:px-8 sm:pt-36">
                  <div className="rounded-[28px] border border-[var(--border)] bg-[var(--surface)] p-7 sm:p-12">
                      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
                        {/* Left Info & Hairline Channel Rows */}
                        <div className="lg:col-span-5">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <p className="font-mono text-[10.5px] tracking-[0.18em] text-[var(--accent)] uppercase">
                              Contact
                            </p>
                            {(siteContent.profile.availabilityText || siteContent.footer.availabilityText) && (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono text-[9.5px] tracking-[0.08em] text-[var(--ink-soft)] uppercase">
                                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                                <span>
                                  {siteContent.profile.availabilityText || siteContent.footer.availabilityText}
                                </span>
                              </span>
                            )}
                          </div>
                          <h1 className="font-serif-editorial mt-3 text-5xl leading-[1.03] text-[var(--ink)] sm:text-6xl">
                            <RevealLine delay={0.06}>Let&apos;s build</RevealLine>
                            <RevealLine delay={0.14}>
                              <em className="italic text-[var(--accent)]">something.</em>
                            </RevealLine>
                          </h1>
                          <p className="mt-4 text-sm leading-relaxed text-[var(--muted)]">
                            Tell me what manual workflow slows you down, or the AI tool you want to
                            build. Use the AI Fit Check to instantly classify and score your workflow.
                          </p>

                          {/* Direct Quick Actions: Intro Call (when configured), Resume PDF & Copy Email */}
                          <div className="mt-6 flex flex-wrap items-center gap-2.5">
                            {(siteContent.profile.bookingUrl || PERSONAL_PROFILE.bookingUrl) && (
                              <a
                                href={siteContent.profile.bookingUrl || PERSONAL_PROFILE.bookingUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn-pill-solid inline-flex h-11 items-center gap-2 px-5 text-xs font-medium"
                              >
                                <Calendar className="h-3.5 w-3.5" />
                                <span>Book a 15-min Intro Call</span>
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </a>
                            )}
                            {(siteContent.profile.resumeUrl || PERSONAL_PROFILE.resumeUrl) && (
                              <a
                                href={resolveMediaUrl(
                                  siteContent.profile.resumeUrl || PERSONAL_PROFILE.resumeUrl || ''
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                download
                                className="btn-pill-ghost inline-flex h-11 items-center gap-2 px-4 text-xs font-medium"
                              >
                                <Download className="h-3.5 w-3.5" />
                                <span>Download Resume</span>
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={handleCopyEmail}
                              className="btn-pill-ghost inline-flex h-11 items-center gap-2 px-4 text-xs font-medium"
                            >
                              {copiedEmail ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-[var(--accent)]" />
                                  <span>Email Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Copy Email</span>
                                </>
                              )}
                            </button>
                          </div>

                          <ul className="mt-8 divide-y divide-[var(--border)] border-y border-[var(--border)]">
                            <li>
                              <div className="flex items-center justify-between gap-4 py-3.5 text-sm">
                                <span className="flex items-center gap-4 min-w-0">
                                  <span className="w-20 shrink-0 font-mono text-[10px] tracking-[0.14em] text-[var(--muted)] uppercase">
                                    Email
                                  </span>
                                  <span className="truncate text-[var(--ink)]">
                                    {siteContent.profile.email}
                                  </span>
                                </span>
                              </div>
                            </li>
                            {siteContent.profile.socialLinks.map((social) => (
                              <li key={social.id}>
                                <a
                                  href={social.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="group flex items-center justify-between gap-4 py-3.5 text-sm transition-colors hover:text-[var(--accent)]"
                                >
                                  <span className="flex items-center gap-4 min-w-0">
                                    <span className="w-20 shrink-0 font-mono text-[10px] tracking-[0.14em] text-[var(--muted)] uppercase">
                                      {social.label}
                                    </span>
                                    <span className="truncate text-[var(--ink)] group-hover:text-[var(--accent)]">
                                      {social.handle}
                                    </span>
                                  </span>
                                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent)]" />
                                </a>
                              </li>
                            ))}
                          </ul>
                        </div>

                        {/* Right Interactive Form Card — 7 CRM-Synced Fields */}
                        <div className="rounded-[22px] border border-[var(--border)] bg-[var(--bg-elevated)] p-6 sm:p-7 lg:col-span-7">
                          <form onSubmit={handleFormSubmit} noValidate>
                            {/* Row 1: Client Name & Email */}
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                              <div>
                                <label
                                  htmlFor="contact-name"
                                  className="block font-mono text-[10px] tracking-[0.14em] text-[var(--muted)] uppercase"
                                >
                                  Client Name *
                                </label>
                                <input
                                  id="contact-name"
                                  name="name"
                                  type="text"
                                  autoComplete="name"
                                  maxLength={100}
                                  value={formValues.name}
                                  onChange={(e) => handleFieldChange('name', e.target.value)}
                                  placeholder="Full name"
                                  className={`mt-1.5 w-full rounded-xl border bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]/60 focus:border-[var(--accent)] focus:outline-none ${
                                    formErrors.name ? 'border-red-500/70' : 'border-[var(--border-strong)]'
                                  }`}
                                />
                                {formErrors.name && (
                                  <p className="mt-1 text-xs text-red-400">{formErrors.name}</p>
                                )}
                              </div>

                              <div>
                                <label
                                  htmlFor="contact-email"
                                  className="block font-mono text-[10px] tracking-[0.14em] text-[var(--muted)] uppercase"
                                >
                                  Email *
                                </label>
                                <input
                                  id="contact-email"
                                  name="email"
                                  type="email"
                                  autoComplete="email"
                                  maxLength={160}
                                  value={formValues.email}
                                  onChange={(e) => handleFieldChange('email', e.target.value)}
                                  placeholder="you@company.com"
                                  className={`mt-1.5 w-full rounded-xl border bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]/60 focus:border-[var(--accent)] focus:outline-none ${
                                    formErrors.email ? 'border-red-500/70' : 'border-[var(--border-strong)]'
                                  }`}
                                />
                                {formErrors.email && (
                                  <p className="mt-1 text-xs text-red-400">{formErrors.email}</p>
                                )}
                              </div>
                            </div>

                            {/* Row 2: Phone & Company */}
                            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                              <div>
                                <label
                                  htmlFor="contact-phone"
                                  className="block font-mono text-[10px] tracking-[0.14em] text-[var(--muted)] uppercase"
                                >
                                  Phone
                                </label>
                                <input
                                  id="contact-phone"
                                  name="phone"
                                  type="tel"
                                  autoComplete="tel"
                                  maxLength={24}
                                  value={formValues.phone}
                                  onChange={(e) => handleFieldChange('phone', e.target.value)}
                                  placeholder="+91 98765 43210"
                                  className={`mt-1.5 w-full rounded-xl border bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]/60 focus:border-[var(--accent)] focus:outline-none ${
                                    formErrors.phone ? 'border-red-500/70' : 'border-[var(--border-strong)]'
                                  }`}
                                />
                                {formErrors.phone && (
                                  <p className="mt-1 text-xs text-red-400">{formErrors.phone}</p>
                                )}
                              </div>

                              <div>
                                <label
                                  htmlFor="contact-company"
                                  className="block font-mono text-[10px] tracking-[0.14em] text-[var(--muted)] uppercase"
                                >
                                  Company
                                </label>
                                <input
                                  id="contact-company"
                                  name="company"
                                  type="text"
                                  autoComplete="organization"
                                  maxLength={120}
                                  value={formValues.company}
                                  onChange={(e) => handleFieldChange('company', e.target.value)}
                                  placeholder="Company or startup name"
                                  className={`mt-1.5 w-full rounded-xl border bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]/60 focus:border-[var(--accent)] focus:outline-none ${
                                    formErrors.company ? 'border-red-500/70' : 'border-[var(--border-strong)]'
                                  }`}
                                />
                                {formErrors.company && (
                                  <p className="mt-1 text-xs text-red-400">{formErrors.company}</p>
                                )}
                              </div>
                            </div>

                            {/* Row 3: Service Requirement & Budget */}
                            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                              <div>
                                <label
                                  htmlFor="contact-need"
                                  className="block font-mono text-[10px] tracking-[0.14em] text-[var(--muted)] uppercase"
                                >
                                  Service Requirement *
                                </label>
                                <input
                                  id="contact-need"
                                  name="need"
                                  type="text"
                                  list="contact-service-options"
                                  maxLength={140}
                                  value={formValues.subject}
                                  onChange={(e) => handleFieldChange('subject', e.target.value)}
                                  placeholder="e.g. AI Agent, n8n Workflow"
                                  className={`mt-1.5 w-full rounded-xl border bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]/60 focus:border-[var(--accent)] focus:outline-none ${
                                    formErrors.subject ? 'border-red-500/70' : 'border-[var(--border-strong)]'
                                  }`}
                                />
                                <datalist id="contact-service-options">
                                  <option value="WhatsApp AI Agent" />
                                  <option value="Voice AI Agent" />
                                  <option value="n8n Workflow Automation" />
                                  <option value="AI Customer Support Bot" />
                                  <option value="Custom Web App / SaaS MVP" />
                                  <option value="CRM & API Integration" />
                                </datalist>
                                {formErrors.subject && (
                                  <p className="mt-1 text-xs text-red-400">{formErrors.subject}</p>
                                )}
                              </div>

                              <div>
                                <label
                                  htmlFor="contact-budget"
                                  className="block font-mono text-[10px] tracking-[0.14em] text-[var(--muted)] uppercase"
                                >
                                  Budget
                                </label>
                                <input
                                  id="contact-budget"
                                  name="budget"
                                  type="text"
                                  list="contact-budget-options"
                                  maxLength={80}
                                  value={formValues.budget}
                                  onChange={(e) => handleFieldChange('budget', e.target.value)}
                                  placeholder="Select or enter budget"
                                  className={`mt-1.5 w-full rounded-xl border bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]/60 focus:border-[var(--accent)] focus:outline-none ${
                                    formErrors.budget ? 'border-red-500/70' : 'border-[var(--border-strong)]'
                                  }`}
                                />
                                <datalist id="contact-budget-options">
                                  <option value="Under ₹15,000" />
                                  <option value="₹15,000 – ₹35,000" />
                                  <option value="₹35,000 – ₹75,000" />
                                  <option value="₹75,000 – ₹1,50,000" />
                                  <option value="₹1,50,000+" />
                                  <option value="Not sure yet" />
                                </datalist>
                                {formErrors.budget && (
                                  <p className="mt-1 text-xs text-red-400">{formErrors.budget}</p>
                                )}
                              </div>
                            </div>

                            {/* Row 4: Message */}
                            <div className="mt-4">
                              <label
                                htmlFor="contact-message"
                                className="block font-mono text-[10px] tracking-[0.14em] text-[var(--muted)] uppercase"
                              >
                                Message *
                              </label>
                              <textarea
                                id="contact-message"
                                name="message"
                                rows={5}
                                value={formValues.message}
                                onChange={(e) => handleFieldChange('message', e.target.value)}
                                placeholder="e.g. We handle 150 customer inquiries manually across WhatsApp and Sheets every week..."
                                className={`mt-1.5 w-full rounded-xl border bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]/60 focus:border-[var(--accent)] focus:outline-none ${
                                  formErrors.message ? 'border-red-500/70' : 'border-[var(--border-strong)]'
                                }`}
                              />
                              {formErrors.message && (
                                <p className="mt-1 text-xs text-red-400">{formErrors.message}</p>
                              )}
                            </div>

                            <div className="mt-5 flex flex-wrap items-center gap-3">
                              <button
                                type="submit"
                                disabled={isSavingCloud}
                                className="btn-pill-solid inline-flex h-11 items-center gap-2 px-6 text-xs font-medium disabled:opacity-60"
                              >
                                {isSavingCloud ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <ArrowUpRight className="h-3.5 w-3.5" />
                                )}
                                <span>
                                  {isSavingCloud ? 'Sending...' : 'Send message'}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={handleEvaluateFit}
                                disabled={isEvaluating}
                                className="btn-pill-ghost inline-flex h-11 items-center gap-2 px-5 text-xs font-medium disabled:opacity-60"
                              >
                                {isEvaluating ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
                                ) : (
                                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                                )}
                                <span>{isEvaluating ? 'Scoring brief...' : 'Score Automation Fit'}</span>
                              </button>
                            </div>

                            {/* Gemini Decision 1 Live Evaluation Result */}
                            <AnimatePresence>
                              {evaluationError && (
                                <motion.p
                                  role="alert"
                                  initial={{ opacity: 0, y: 6 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0, y: -6 }}
                                  className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300"
                                >
                                  {evaluationError}
                                </motion.p>
                              )}

                              {evaluationResult && (
                                <motion.div
                                  role="status"
                                  initial={{ opacity: 0, y: 10 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0, y: -6 }}
                                  className="mt-5 rounded-2xl border border-[var(--accent)]/35 bg-[var(--surface)] p-4"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] text-[var(--accent)] uppercase">
                                      <Sparkles className="h-3 w-3" />
                                      <span>Calibrated Automation Fit Check</span>
                                    </span>
                                    <span className="font-mono text-[11px] text-[var(--ink)] tabular-nums">
                                      {evaluationResult.readyForBuild ? 'Ready to build' : 'Needs more detail'}
                                    </span>
                                  </div>

                                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                                    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                                      <p className="font-mono text-[9.5px] text-[var(--muted)] uppercase">
                                        Recommended Track
                                      </p>
                                      <p className="mt-1 text-xs font-medium text-[var(--ink)]">
                                        {TRACK_LABELS[evaluationResult.recommendedTrack] ||
                                          evaluationResult.recommendedTrack}
                                      </p>
                                    </div>

                                    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                                      <p className="font-mono text-[9.5px] text-[var(--muted)] uppercase">
                                        Impact Score
                                      </p>
                                      <p className="mt-1 font-mono text-sm font-semibold text-[var(--accent)] tabular-nums">
                                        {evaluationResult.impactScorePercent !== null
                                          ? `${evaluationResult.impactScorePercent}/100`
                                          : '—'}
                                      </p>
                                    </div>

                                    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                                      <p className="font-mono text-[9.5px] text-[var(--muted)] uppercase">
                                        Readiness Probability
                                      </p>
                                      <p className="mt-1 font-mono text-sm font-semibold text-[var(--ink)] tabular-nums">
                                        {evaluationResult.readyProbability !== null
                                          ? `${Math.round(evaluationResult.readyProbability * 100)}%`
                                          : '—'}
                                      </p>
                                    </div>
                                  </div>

                                  {evaluationResult.impactLabel && (
                                    <p className="mt-3 text-xs text-[var(--muted)]">
                                      {evaluationResult.impactLabel}
                                    </p>
                                  )}
                                </motion.div>
                              )}
                            </AnimatePresence>

                            {/* Validated Cloud / Mailto Confirmation Card */}
                            <AnimatePresence>
                              {cloudSaveError && (
                                <motion.p
                                  role="alert"
                                  initial={{ opacity: 0, y: 6 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0, y: -6 }}
                                  className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300"
                                >
                                  {cloudSaveError}
                                </motion.p>
                              )}

                              {formValidated && cloudSavedId && (
                                <motion.div
                                  role="status"
                                  initial={{ opacity: 0, y: 10 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0, y: -6 }}
                                  className="mt-5 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-4"
                                >
                                  <p className="flex items-center gap-2 text-xs text-[var(--ink)]">
                                    <Check className="h-4 w-4 text-[var(--accent)]" />
                                    <span>Inquiry received — Abhinav will follow up directly.</span>
                                  </p>
                                  <div className="mt-3 flex flex-wrap items-center gap-3">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setFormValues({
                                          name: '',
                                          email: '',
                                          phone: '',
                                          company: '',
                                          subject: '',
                                          budget: '',
                                          message: '',
                                        });
                                        setFormValidated(false);
                                        setCloudSavedId(null);
                                        setCloudSaveError(null);
                                      }}
                                      className="text-xs text-[var(--muted)] hover:text-[var(--ink)]"
                                    >
                                      Clear
                                    </button>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </form>
                        </div>
                      </div>
                    </div>
                </section>
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Signature Editorial Footer + Interactive Cursor-Lit Skyline Illustration */}
        <InteractiveSkylineFooter
          onNavigate={navigateToPage}
          onJumpToSection={handleJumpToSection}
          onCopyEmail={handleCopyEmail}
          copiedEmail={copiedEmail}
          siteContent={siteContent}
        />

        {/* Reusable Full-Detail Project Modal */}
        <ProjectDetailModal project={activeProject} onClose={() => setActiveProject(null)} />
      </div>
    </MotionConfig>
  );
}
