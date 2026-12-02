/**
 * Pure layout and text for the certificate PNG (R10, design-system.md "Certificate").
 * No DOM access: the renderer in `render/certificate.ts` draws what this module describes.
 */
import type { Answer1, Answer2 } from './endings';
import type { Strings } from './i18n';

/** Certificate width in pixels. */
export const CERT_WIDTH = 1080;
/** Certificate height in pixels. */
export const CERT_HEIGHT = 1350;
/** Portrait edge length in pixels. */
export const CERT_PORTRAIT = 760;
/** Inset of the outer border line from the canvas edge. */
export const CERT_BORDER_OUTER = 28;
/** Inset of the inner border line from the canvas edge. */
export const CERT_BORDER_INNER = 40;
/** File name of the downloaded certificate (R10.1). */
export const CERT_FILENAME = 'am-i-still-me-certificate.png';

/** Identifier of a block on the certificate, in top-to-bottom order. */
export type CertBlockId =
  | 'heading'
  | 'portrait'
  | 'remaining'
  | 'answers'
  | 'title'
  | 'date'
  | 'footer';

/** A rectangle on the certificate. Text blocks are centered on `x + w / 2`. */
export interface CertBlock {
  readonly id: CertBlockId;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Block rectangles of the certificate, ordered from top to bottom.
 * Text blocks span the area inside the inner border so they can be centered and shrunk to fit.
 */
export function certificateLayout(): readonly CertBlock[] {
  const margin = 96;
  const textW = CERT_WIDTH - margin * 2;
  const text = (id: CertBlockId, y: number, h: number): CertBlock => ({ id, x: margin, y, w: textW, h });
  return [
    text('heading', 92, 36),
    { id: 'portrait', x: (CERT_WIDTH - CERT_PORTRAIT) / 2, y: 156, w: CERT_PORTRAIT, h: CERT_PORTRAIT },
    text('remaining', 962, 30),
    text('answers', 1010, 30),
    text('title', 1070, 76),
    text('date', 1172, 30),
    text('footer', 1244, 30),
  ];
}

/** The text lines of the certificate. */
export interface CertificateLines {
  readonly heading: string;
  readonly remaining: string;
  readonly answers: string;
  readonly title: string;
  readonly date: string;
  readonly footer: string;
}

/**
 * Build the certificate text. Always claims 0 original parts remaining (the ritual replaces all of them).
 * @param strings UI strings of the active locale
 * @param answer1 yes / no
 * @param answer2 ghost / reassembled / neither / both
 * @param gridSize N of the N×N grid
 * @param endingTitle title of the ending reached
 * @param dateText the already formatted date
 */
export function certificateLines(
  strings: Strings,
  answer1: Answer1,
  answer2: Answer2,
  gridSize: number,
  endingTitle: string,
  dateText: string,
): CertificateLines {
  const a1 = answer1 === 'yes' ? strings.question1_yes : strings.question1_no;
  const a2Names: Record<Answer2, string> = {
    ghost: strings.ship_answer_ghost,
    reassembled: strings.ship_answer_reassembled,
    neither: strings.ship_answer_neither,
    both: strings.ship_answer_both,
  };
  return {
    heading: strings.cert_heading.toUpperCase(),
    remaining: `${strings.cert_remaining} 0 / ${gridSize * gridSize}`,
    answers: `${strings.cert_still_you} ${a1.toUpperCase()} \u00b7 ${strings.cert_which} ${a2Names[answer2].toUpperCase()}`,
    title: endingTitle,
    date: dateText,
    footer: strings.cert_footer,
  };
}
