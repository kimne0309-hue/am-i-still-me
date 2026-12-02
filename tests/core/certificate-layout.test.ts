import { describe, expect, it } from 'vitest';
import {
  CERT_BORDER_INNER,
  CERT_FILENAME,
  CERT_HEIGHT,
  CERT_PORTRAIT,
  CERT_WIDTH,
  certificateLayout,
  certificateLines,
} from '../../src/core/certificate-layout';
import { ENDINGS } from '../../src/core/endings';
import { EN } from '../../src/core/i18n';

describe('certificateLayout', () => {
  const blocks = certificateLayout();

  it('keeps every block inside the inner border, in top-to-bottom order without overlap', () => {
    let prevBottom = CERT_BORDER_INNER;
    for (const b of blocks) {
      expect(b.x).toBeGreaterThanOrEqual(CERT_BORDER_INNER);
      expect(b.x + b.w).toBeLessThanOrEqual(CERT_WIDTH - CERT_BORDER_INNER);
      expect(b.y).toBeGreaterThanOrEqual(prevBottom);
      prevBottom = b.y + b.h;
    }
    expect(prevBottom).toBeLessThanOrEqual(CERT_HEIGHT - CERT_BORDER_INNER);
  });

  it('places the portrait at exactly 760x760, horizontally centered', () => {
    const p = blocks.find((b) => b.id === 'portrait');
    expect(p).toBeDefined();
    expect(p?.w).toBe(CERT_PORTRAIT);
    expect(p?.h).toBe(CERT_PORTRAIT);
    expect((p?.x ?? 0) * 2 + CERT_PORTRAIT).toBe(CERT_WIDTH);
  });

  it('uses the required order of blocks', () => {
    expect(blocks.map((b) => b.id)).toEqual([
      'heading',
      'portrait',
      'remaining',
      'answers',
      'title',
      'date',
      'footer',
    ]);
  });
});

describe('certificateLines', () => {
  it('reports 0 / N² remaining parts', () => {
    expect(certificateLines(EN, 'yes', 'ghost', 6, 'T', 'D').remaining).toBe(
      'Original parts remaining: 0 / 36',
    );
    expect(certificateLines(EN, 'yes', 'ghost', 4, 'T', 'D').remaining).toBe(
      'Original parts remaining: 0 / 16',
    );
  });

  it('builds the answers line for all 8 endings', () => {
    const names = { ghost: 'THE GHOST', reassembled: 'THE REASSEMBLED', neither: 'NEITHER', both: 'BOTH' };
    expect(ENDINGS).toHaveLength(8);
    for (const e of ENDINGS) {
      const lines = certificateLines(EN, e.answer1, e.answer2, 6, e.title, '1 January 2026');
      const yn = e.answer1 === 'yes' ? 'YES' : 'NO';
      expect(lines.answers).toBe(`Still you? ${yn} \u00b7 Which one? ${names[e.answer2]}`);
      expect(lines.title).toBe(e.title);
    }
  });

  it('uses the heading and footer from the spec', () => {
    const l = certificateLines(EN, 'no', 'both', 8, 'T', 'D');
    expect(l.heading).toBe('CERTIFICATE OF IDENTITY');
    expect(l.footer).toBe('Am I Still Me? \u2014 Kiroween 2026');
  });

  it('has the required file name', () => {
    expect(CERT_FILENAME).toBe('am-i-still-me-certificate.png');
  });
});
