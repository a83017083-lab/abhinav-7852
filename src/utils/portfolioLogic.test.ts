import test from 'node:test';
import assert from 'node:assert/strict';
import { ABOUT_CONTENT, LEARNING_JOURNEY_AREAS, PROJECTS } from '../data/portfolio';
import {
  buildMailtoHref,
  filterLearningAreas,
  filterProjects,
  getLearningJourneyStats,
  getRelatedProjectsBySkill,
  validateContactForm,
  validatePortfolioIntegrity,
} from './portfolioLogic';

test('portfolio data integrity satisfies all strict personal brand and honesty constraints', () => {
  const result = validatePortfolioIntegrity();
  assert.deepEqual(result.issues, []);
  assert.equal(result.passed, true);
});

test('filterProjects filters accurately by category and optional skill', () => {
  assert.equal(filterProjects(PROJECTS, 'All').length, 11);
  assert.equal(filterProjects(PROJECTS, 'Web Application').length, 1);
  assert.equal(filterProjects(PROJECTS, 'Web Application')[0].id, 'zaplink');
  assert.equal(filterProjects(PROJECTS, 'AI Agents').length, 4);
  assert.equal(filterProjects(PROJECTS, 'Automation').length, 5);
  assert.equal(filterProjects(PROJECTS, 'Experiments').length, 1);

  const n8nAutomation = filterProjects(PROJECTS, 'Automation', 'n8n');
  assert.ok(n8nAutomation.length >= 4);
});

test('getRelatedProjectsBySkill finds relevant projects for n8n and AI APIs', () => {
  const n8nProjects = getRelatedProjectsBySkill(PROJECTS, 'n8n');
  assert.ok(n8nProjects.length >= 5);

  const aiApiProjects = getRelatedProjectsBySkill(PROJECTS, 'AI APIs');
  assert.ok(aiApiProjects.some((p) => p.id === 'ai-customer-support-agent'));
  assert.ok(aiApiProjects.some((p) => p.id === 'whatsapp-ai-agent'));
});

test('validateContactForm rejects empty and invalid inputs with specific messages', () => {
  const invalid = validateContactForm({
    name: 'A',
    email: 'not-an-email',
    phone: '123',
    company: '',
    subject: 'Hi',
    budget: '',
    message: 'Too short',
  });

  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.name);
  assert.ok(invalid.errors.email);
  assert.ok(invalid.errors.phone);
  assert.ok(invalid.errors.subject);
  assert.ok(invalid.errors.message);
});

test('validateContactForm accepts valid input and buildMailtoHref formats query cleanly', () => {
  const valid = validateContactForm({
    name: 'Priya Sharma',
    email: 'priya@example.com',
    phone: '+91 98765 43210',
    company: 'Acme Ventures',
    subject: 'AI Automation Collaboration',
    budget: '₹35,000 – ₹75,000',
    message: 'We would like to discuss building an AI support workflow for our team.',
  });

  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});

  const href = buildMailtoHref(
    'a83017083@gmail.com',
    'AI Automation Collaboration',
    'Hello Abhinav'
  );
  assert.equal(
    href,
    'mailto:a83017083@gmail.com?subject=AI%20Automation%20Collaboration&body=Hello%20Abhinav'
  );
});

test('LEARNING_JOURNEY_AREAS preserves exact 7 sections, dates, skills, and date status filters', () => {
  assert.equal(LEARNING_JOURNEY_AREAS.length, 7);

  const stats = getLearningJourneyStats(LEARNING_JOURNEY_AREAS);
  assert.deepEqual(stats, { total: 7, confirmed: 5, unavailable: 2 });

  const confirmed = filterLearningAreas(LEARNING_JOURNEY_AREAS, 'confirmed');
  const unavailable = filterLearningAreas(LEARNING_JOURNEY_AREAS, 'unavailable');
  assert.deepEqual(
    confirmed.map((a) => [a.number, a.title, a.dateLabel]),
    [
      ['01', 'n8n Automation', '22-09-2026 onwards'],
      ['02', 'AI Agents Development', '22-09-2026 onwards'],
      ['03', 'AI & Prompt Engineering', '07-12-2026'],
      ['05', 'Web Development', '24-11-2026'],
      ['07', 'Startup & Product Building', '12-11-2026 onwards'],
    ]
  );
  assert.deepEqual(
    unavailable.map((a) => [a.number, a.title, a.dateLabel]),
    [
      ['04', 'Python & Backend Development', 'Date Not Available'],
      ['06', 'Database & Integrations', 'Date Not Available'],
    ]
  );

  assert.deepEqual(LEARNING_JOURNEY_AREAS[0].skills, [
    'Workflow Automation',
    'Webhooks',
    'HTTP Requests',
    'Google Drive, Gmail & API Integrations',
  ]);
  assert.deepEqual(LEARNING_JOURNEY_AREAS[1].skills, [
    'WhatsApp AI Agents',
    'AI Chatbots',
    'Multi-modal AI Agents',
  ]);
  assert.deepEqual(LEARNING_JOURNEY_AREAS[2].skills, [
    'Gemini API',
    'System Prompts',
    'XML Prompt Engineering',
    'AI Video Analysis',
  ]);
  assert.deepEqual(LEARNING_JOURNEY_AREAS[3].skills, [
    'Python',
    'FastAPI',
    'Node.js',
    'Express.js',
    'API Development',
  ]);
  assert.deepEqual(LEARNING_JOURNEY_AREAS[4].skills, [
    'HTML',
    'CSS',
    'JavaScript',
    'React',
    'Vite',
    'Vercel Deployment',
  ]);
  assert.deepEqual(LEARNING_JOURNEY_AREAS[5].skills, [
    'Supabase',
    'PostgreSQL',
    'Airtable',
    'Google Sheets',
  ]);
  assert.deepEqual(LEARNING_JOURNEY_AREAS[6].skills, [
    'SaaS Development',
    'MVP Planning',
    'Client Projects',
    'Business Automation Systems',
  ]);
});

test('ABOUT_CONTENT.journey reflects exact user-specified timing for Python ML, S³AI+, and Vectorai.tech', () => {
  const pythonStop = ABOUT_CONTENT.journey.find((s) => s.id === 'python-fullstack-aiml');
  const startupStop = ABOUT_CONTENT.journey.find((s) => s.id === 's3ai-vectorai');
  assert.ok(pythonStop);
  assert.ok(startupStop);
  assert.match(pythonStop.dateRange, /LAST 2 MONTHS/i);
  assert.match(pythonStop.summary, /last 2 months/i);
  assert.equal(startupStop.dateRange, '2026 – NOW');
  assert.match(startupStop.summary, /2026.*S³AI\+/);
  assert.match(startupStop.summary, /last 4 months.*Vectorai\.tech/i);
});

test('SOCIAL_PROFILE_CARDS exposes Instagram, LinkedIn, and GitHub profile cards cleanly', async () => {
  const { SOCIAL_PROFILE_CARDS } = await import('../data/portfolio');
  assert.equal(SOCIAL_PROFILE_CARDS.length, 3);
  assert.deepEqual(
    SOCIAL_PROFILE_CARDS.map((c) => c.id),
    ['instagram', 'linkedin', 'github']
  );
  const github = SOCIAL_PROFILE_CARDS.find((c) => c.id === 'github');
  assert.ok(github);
  assert.equal(github.handle, 'a83017083-lab');
  assert.deepEqual(
    github.metrics.map((m) => m.label),
    ['Repos', 'Followers', 'Following']
  );
});





