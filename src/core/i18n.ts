/** All UI strings (EN; JA/KO stretch). */

/** Complete set of UI strings for one locale. */
export interface Strings {
  // Landing
  /** "A HAUNTED MIRROR" */
  landing_eyebrow: string;
  /** "Am I Still Me?" */
  landing_hero: string;
  /** "If every part of you were replaced, would you still be you?" */
  landing_subtitle: string;
  /** "Begin the ritual" */
  landing_begin: string;
  /** "Your face never leaves this device." */
  landing_privacy: string;

  // Offering
  /** "Make an offering" */
  offering_title: string;
  /** "Offer a photograph" */
  offering_upload_title: string;
  /** "Upload a portrait from your device" */
  offering_upload_desc: string;
  /** "Look into the mirror" */
  offering_webcam_title: string;
  /** "Take a photo with your camera" */
  offering_webcam_desc: string;
  /** "Back" */
  offering_back: string;
  /** "Or drop a photograph anywhere" */
  offering_drop_hint: string;

  // Framing
  /** "Frame your reflection" */
  framing_title: string;
  /** "Begin" */
  framing_begin: string;
  /** "4 × 4" */
  framing_size_4: string;
  /** "A Whisper" */
  framing_size_4_sub: string;
  /** "6 × 6" */
  framing_size_6: string;
  /** "A Haunting" */
  framing_size_6_sub: string;
  /** "8 × 8" */
  framing_size_8: string;
  /** "A Possession" */
  framing_size_8_sub: string;
  /** "Number of pieces" (radiogroup label) */
  framing_sizes_label: string;
  /** "Zoom" (slider label) */
  framing_zoom: string;
  /** Accessible label of the pan/zoom surface */
  framing_surface: string;
  /** Accessible label of the portrait canvas while framing */
  framing_portrait_label: string;

  // Preparing
  /** "The mirror is listening…" (quiet loading line) */
  preparing_line: string;

  // Ritual
  /** "ORIGINAL PARTS REMAINING" */
  ritual_counter_label: string;
  /** "Replace a piece" */
  ritual_replace: string;
  /** "Auto" */
  ritual_auto: string;
  /** "Sound" */
  ritual_sound: string;
  /** Portrait canvas label; `{n}` = parts remaining, `{total}` = N². */
  ritual_portrait_label: string;
  /** Accessible name of the AUTO / SOUND toggles group. */
  ritual_toggles_label: string;
  /** Log line after a replacement; `{k}` = piece number, `{r}` = row, `{c}` = column (all 1-based). */
  ritual_log_piece: string;
  /** Screen-reader announcement; `{n}` = parts remaining, `{total}` = N². */
  ritual_announce: string;

  // Question 1
  /** "Every part of you has been replaced. Are you still you?" */
  question1_text: string;
  /** "Yes" */
  question1_yes: string;
  /** "No" */
  question1_no: string;

  // Second Ship
  /** "But the mirror kept every piece it took." */
  ship_intro: string;
  /** "THE GHOST" */
  ship_ghost_label: string;
  /** "THE REASSEMBLED" */
  ship_reassembled_label: string;
  /** "Which one is you?" */
  ship_question: string;
  /** "The Ghost" */
  ship_answer_ghost: string;
  /** "The Reassembled" */
  ship_answer_reassembled: string;
  /** "Neither" */
  ship_answer_neither: string;
  /** "Both" */
  ship_answer_both: string;

  // Verdict
  /** "Download Certificate" */
  verdict_download: string;
  /** "Restore me" */
  verdict_restore: string;
  /** "Begin again" */
  verdict_restart: string;

  // Certificate
  /** "Certificate of Identity" */
  cert_heading: string;
  /** "Original parts remaining:" (followed by "0 / N²") */
  cert_remaining: string;
  /** "Still you?" */
  cert_still_you: string;
  /** "Which one?" */
  cert_which: string;
  /** "Am I Still Me? — Kiroween 2026" */
  cert_footer: string;

  // Restore (T8)
  /** "The mirror gives back what it took…" */
  restore_log: string;
  /** "Restored. But are you the same one who began?" */
  restore_done: string;

  // Leave dialog
  /** "✕ Leave" */
  leave_button: string;
  /** "Leave the mirror?" */
  leave_title: string;
  /** "Your reflection will be forgotten." */
  leave_body: string;
  /** "Stay" */
  leave_stay: string;
  /** "Leave" */
  leave_confirm: string;

  // Errors / toasts
  /** "The mirror cannot see this. Try another image." */
  error_bad_file: string;
  /** "The mirror cannot see this. (too large)" */
  error_too_large: string;
  /** "The mirror cannot open its eye. Camera access was denied." */
  error_camera_denied: string;
  /** "The mirror finds no eye to open. No camera was found." */
  error_camera_missing: string;
  /** "The mirror cannot open its eye. Try again, or offer a photograph." */
  error_camera_generic: string;
  /** "Capture" */
  webcam_capture: string;
  /** "Cancel" */
  webcam_cancel: string;
  /** "The mirror is waking…" */
  webcam_starting: string;
  /** "Your reflection, live" (video label) */
  webcam_preview_label: string;
  /** "Capturing in" (screen reader, followed by the digit) */
  webcam_countdown_sr: string;
  /** "Captured." (screen reader) */
  webcam_captured_sr: string;
  /** "The mirror clouded over. Try again." */
  error_prepare: string;
  /** "The ritual was interrupted." */
  error_ritual: string;
  /** "Long-press to save." */
  error_download: string;

  // Misc
  /** "Sound" */
  mute_label: string;
  /** Visible label of the persistent mute button when sound is on: "Sound on" */
  mute_on: string;
  /** Visible label of the persistent mute button when muted: "Sound off" */
  mute_off: string;
  /** "seed" */
  seed_label: string;
}

/** English strings. */
export const EN: Strings = {
  // Landing
  landing_eyebrow: 'A HAUNTED MIRROR',
  landing_hero: 'Am I Still Me?',
  landing_subtitle:
    'If every part of you were replaced, would you still be you?',
  landing_begin: 'Begin the ritual',
  landing_privacy: 'Your face never leaves this device.',

  // Offering
  offering_title: 'Make an offering',
  offering_upload_title: 'Offer a photograph',
  offering_upload_desc: 'Upload a portrait from your device',
  offering_webcam_title: 'Look into the mirror',
  offering_webcam_desc: 'Take a photo with your camera',
  offering_back: 'Back',
  offering_drop_hint: 'Or drop a photograph anywhere',

  // Framing
  framing_title: 'Frame your reflection',
  framing_begin: 'Begin',
  framing_size_4: '4 × 4',
  framing_size_4_sub: 'A Whisper',
  framing_size_6: '6 × 6',
  framing_size_6_sub: 'A Haunting',
  framing_size_8: '8 × 8',
  framing_size_8_sub: 'A Possession',
  framing_sizes_label: 'Number of pieces',
  framing_zoom: 'Zoom',
  framing_surface: 'Reposition your photograph. Arrow keys move it, plus and minus zoom.',
  framing_portrait_label: 'Your portrait, framed in a grid',

  // Preparing
  preparing_line: 'The mirror is listening…',

  // Ritual
  ritual_counter_label: 'ORIGINAL PARTS REMAINING',
  ritual_replace: 'Replace a piece',
  ritual_auto: 'Auto',
  ritual_sound: 'Sound',
  ritual_portrait_label: 'Your portrait, {n} of {total} original parts remaining',
  ritual_toggles_label: 'Ritual options',
  ritual_log_piece: 'Piece {k} · row {r}, column {c} · replaced.',
  ritual_announce: '{n} of {total} original parts remaining',

  // Question 1
  question1_text:
    'Every part of you has been replaced. Are you still you?',
  question1_yes: 'Yes',
  question1_no: 'No',

  // Second Ship
  ship_intro: 'But the mirror kept every piece it took.',
  ship_ghost_label: 'THE GHOST',
  ship_reassembled_label: 'THE REASSEMBLED',
  ship_question: 'Which one is you?',
  ship_answer_ghost: 'The Ghost',
  ship_answer_reassembled: 'The Reassembled',
  ship_answer_neither: 'Neither',
  ship_answer_both: 'Both',

  // Verdict
  verdict_download: 'Download Certificate',
  verdict_restore: 'Restore me',
  verdict_restart: 'Begin again',

  // Certificate
  cert_heading: 'Certificate of Identity',
  cert_remaining: 'Original parts remaining:',
  cert_still_you: 'Still you?',
  cert_which: 'Which one?',
  cert_footer: 'Am I Still Me? \u2014 Kiroween 2026',

  // Restore (T8)
  restore_log: 'The mirror gives back what it took\u2026',
  restore_done: 'Restored. But are you the same one who began?',

  // Leave dialog
  leave_button: '\u2715 Leave',
  leave_title: 'Leave the mirror?',
  leave_body: 'Your reflection will be forgotten.',
  leave_stay: 'Stay',
  leave_confirm: 'Leave',

  // Errors / toasts
  error_bad_file: 'The mirror cannot see this. Try another image.',
  error_too_large: 'The mirror cannot see this. (too large)',
  error_camera_denied:
    'The mirror cannot open its eye. Camera access was denied.',
  error_camera_missing: 'The mirror finds no eye to open. No camera was found.',
  error_camera_generic: 'The mirror cannot open its eye. Try again, or offer a photograph.',
  webcam_capture: 'Capture',
  webcam_cancel: 'Cancel',
  webcam_starting: 'The mirror is waking\u2026',
  webcam_preview_label: 'Your reflection, live',
  webcam_countdown_sr: 'Capturing in',
  webcam_captured_sr: 'Captured.',
  error_prepare: 'The mirror clouded over. Try again.',
  error_ritual: 'The ritual was interrupted.',
  error_download: 'Long-press to save.',

  // Misc
  mute_label: 'Sound',
  mute_on: 'Sound on',
  mute_off: 'Sound off',
  seed_label: 'seed',
};

/**
 * Get strings for a locale. Only 'en' is supported for now;
 * any other value falls back to EN.
 */
export function getStrings(locale?: string): Strings {
  void locale; // JA/KO stretch — always EN for now
  return EN;
}
