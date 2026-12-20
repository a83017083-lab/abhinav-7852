import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDisplayableCertificates,
  getSafeResumeUrl,
  hasCertificateImage,
  isSafeAssetUrl,
  resolveQuickJumpRoute,
} from './credentialsLogic';
import type { CertificationItem } from '../data/portfolio';

test('isSafeAssetUrl accepts relative and http(s) URLs and rejects unsafe schemes', () => {
  assert.equal(isSafeAssetUrl('/assets/Abhinav-Kumar-Resume.pdf'), true);
  assert.equal(isSafeAssetUrl('https://example.com/cert.png'), true);
  assert.equal(isSafeAssetUrl('http://example.com/cert.png'), true);
  assert.equal(isSafeAssetUrl('//evil.com/cert.png'), false);
  assert.equal(isSafeAssetUrl('javascript:alert(1)'), false);
  assert.equal(isSafeAssetUrl(''), false);
  assert.equal(isSafeAssetUrl(undefined), false);
});

test('getSafeResumeUrl blocks legacy placeholder and unsafe URLs', () => {
  assert.equal(
    getSafeResumeUrl('/assets/Abhinav-Kumar-Resume-PLACEHOLDER.pdf'),
    '/assets/Abhinav-Kumar-Resume.pdf'
  );
  assert.equal(getSafeResumeUrl('javascript:void(0)'), '/assets/Abhinav-Kumar-Resume.pdf');
  assert.equal(
    getSafeResumeUrl('https://cdn.example.com/abhinav-resume.pdf'),
    'https://cdn.example.com/abhinav-resume.pdf'
  );
  assert.equal(getSafeResumeUrl('', ''), null);
});

test('getDisplayableCertificates filters blank entries and places certificates with images first', () => {
  const sample: CertificationItem[] = [
    {
      id: 'c1',
      title: 'Pending Cert',
      issuer: 'Issuer A',
      dateLabel: '2025',
      category: 'Foundations',
      summary: 'Pending image',
      imageUrl: '',
    },
    {
      id: '',
      title: 'Invalid Entry',
      issuer: 'Issuer B',
      dateLabel: '2025',
      category: 'Other',
      summary: 'Missing ID',
    },
    {
      id: 'c2',
      title: 'Uploaded Cert',
      issuer: 'Issuer C',
      dateLabel: '2026',
      category: 'AI',
      summary: 'Has real image',
      imageUrl: '/assets/aistudio/uploaded-cert.png',
    },
  ];

  const result = getDisplayableCertificates(sample);
  assert.equal(result.length, 2);
  assert.equal(result[0].id, 'c2');
  assert.equal(hasCertificateImage(result[0]), true);
  assert.equal(result[1].id, 'c1');
  assert.equal(hasCertificateImage(result[1]), false);
});

test('resolveQuickJumpRoute maps new sections and removes legacy notes page', () => {
  assert.deepEqual(resolveQuickJumpRoute('experience'), { page: 'home', sectionId: 'experience' });
  assert.deepEqual(resolveQuickJumpRoute('skills'), { page: 'home', sectionId: 'skills' });
  assert.deepEqual(resolveQuickJumpRoute('certifications'), { page: 'home', sectionId: 'certifications' });
  assert.deepEqual(resolveQuickJumpRoute('achievements'), { page: 'home', sectionId: 'achievements' });
  assert.deepEqual(resolveQuickJumpRoute('resume'), { page: 'home', sectionId: 'resume-download' });
  assert.deepEqual(resolveQuickJumpRoute('notes'), { page: 'work' });
  assert.deepEqual(resolveQuickJumpRoute('contact'), { page: 'contact' });
  assert.deepEqual(resolveQuickJumpRoute(''), { page: 'home' });
});
