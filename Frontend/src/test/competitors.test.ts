import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { COMPETITORS, DEFINE_AI_PROFILE } from '../data/competitors';

const EXPECTED_COMPETITORS = [
  'HireVue',
  'Paradox (Olivia)',
  'Karat',
  'Ribbon.ai',
  'HeyMilo AI',
  'micro1 (Zara)',
  'Sapia.ai',
  'Talview',
];

describe('competitors data completeness & COMPETITOR_RESEARCH.md alignment', () => {
  const localReport = path.resolve(process.cwd(), 'COMPETITOR_RESEARCH.md');
  const reportPath = fs.existsSync(localReport)
    ? localReport
    : path.resolve(process.cwd(), '..', 'COMPETITOR_RESEARCH.md');

  it('contains Define.ai benchmark profile with Native TTS support', () => {
    expect(DEFINE_AI_PROFILE.name).toBe('Define.ai');
    expect(DEFINE_AI_PROFILE.candidateTtsSupport).toBe('Native');
    expect(DEFINE_AI_PROFILE.adaptiveFollowUps).toBe(true);
    expect(DEFINE_AI_PROFILE.explainableRubricOnly).toBe(true);
  });

  it('covers all 8 required AI hiring competitors with valid https sourceUrls', () => {
    expect(COMPETITORS).toHaveLength(8);
    const names = COMPETITORS.map((c) => c.name);
    for (const expectedName of EXPECTED_COMPETITORS) {
      expect(names).toContain(expectedName);
    }

    for (const comp of COMPETITORS) {
      expect(comp.id.trim().length).toBeGreaterThan(0);
      expect(comp.tagline.trim().length).toBeGreaterThan(0);
      expect(comp.interactionMode.trim().length).toBeGreaterThan(0);
      expect(comp.pricingSummary.trim().length).toBeGreaterThan(0);
      expect(comp.targetSegment.trim().length).toBeGreaterThan(0);
      expect(comp.keyStrength.trim().length).toBeGreaterThan(0);
      expect(comp.keyGapVsDefine.trim().length).toBeGreaterThan(0);
      expect(() => new URL(comp.sourceUrl)).not.toThrow();
      expect(comp.sourceUrl.startsWith('https://')).toBe(true);
    }
  });

  it('aligns 1:1 with standalone COMPETITOR_RESEARCH.md report', () => {
    expect(fs.existsSync(reportPath)).toBe(true);
    const reportContent = fs.readFileSync(reportPath, 'utf-8');
    expect(reportContent.length).toBeGreaterThan(1000);

    for (const comp of COMPETITORS) {
      expect(reportContent).toContain(comp.name);
      expect(reportContent).toContain(comp.sourceUrl);
      expect(reportContent).toContain(comp.category);
    }

    // Verify key 2025-2026 market facts are aligned across report and data
    expect(reportContent).toContain('Workday');
    expect(
      COMPETITORS.find((c) => c.id === 'paradox')?.keyStrength
    ).toContain('Workday');

    expect(reportContent).toContain('Realm');
    expect(
      COMPETITORS.find((c) => c.id === 'micro1')?.pricingSummary
    ).toContain('Realm');

    expect(reportContent).toContain('$499/mo');
    expect(
      COMPETITORS.find((c) => c.id === 'ribbon')?.pricingSummary
    ).toContain('$499/mo');

    expect(reportContent).toContain('$159/mo');
    expect(
      COMPETITORS.find((c) => c.id === 'heymilo')?.pricingSummary
    ).toContain('$159/mo');
  });
});
