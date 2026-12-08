export const NARRATOR_VOICE_NAME = 'Puck';
export const NARRATOR_PROSODY_VERSION = 'v3-consistent-narrator';

/**
 * Satu model suara untuk seluruh video. Eksportir memakai model ini di semua
 * bab. Kalau satu bab gagal, seluruh video dibuat ulang dengan model cadangan
 * supaya warna suara tidak pernah tercampur.
 */
export const NARRATOR_TTS_MODEL = 'gemini-3.8-flash-lite-tts';

export const NARRATOR_VOICE_STYLE =
  'Natural, warm, relaxed young Indonesian male tour guide chatting casually with a friend. Speak in authentic everyday Indonesian conversational cadence with soft natural breath pauses between sentences, gentle smiling warmth, varied human pitch, unhurried storytelling rhythm, and zero robotic or formal announcer stiffness.';

export interface SpokenNarrationVariants {
  /** Flagship TTS script with natural <breath> cues and Indonesian pronunciation polish */
  flagshipText: string;
  /** Clean fallback script without markup tags for backup models */
  fallbackText: string;
}

/**
 * Converts clean subtitle prose into a natural human-spoken Indonesian script
 * while keeping displayed subtitles completely untouched.
 */
export function buildNaturalSpokenNarration(cleanText: string): SpokenNarrationVariants {
  const normalized = cleanText.trim().replace(/\s+/g, ' ');
  if (!normalized) {
    return { flagshipText: '', fallbackText: '' };
  }

  // Mask common Indonesian abbreviations so sentence splits do not break mid-phrase
  const masked = normalized.replace(
    /\b(No|PP|Kep|Perda|dl|dll|dsb|hal|th)\./gi,
    '$1__DOT__',
  );

  // Polish Indonesian acronyms so TTS reads them naturally letter-by-letter
  const polished = masked
    .replace(/\bKTP\b/g, 'K-T-P')
    .replace(/\bPP\b/g, 'P-P');

  // Split sentences and weave soft <breath> cues at natural human breathing points
  const sentences = polished
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.replace(/__DOT__/g, '.').trim())
    .filter(Boolean);

  const flagshipText = sentences
    .map((sentence, idx) => {
      // Soften em-dashes into natural conversational phrasing pauses
      const withPause = sentence.replace(/\s*—\s*/g, ', ');
      return idx < sentences.length - 1 ? `${withPause} <breath>` : withPause;
    })
    .join(' ');

  const fallbackText = flagshipText.replace(/\s*<breath>\s*/g, ' ').replace(/\s+/g, ' ').trim();

  return { flagshipText, fallbackText };
}
