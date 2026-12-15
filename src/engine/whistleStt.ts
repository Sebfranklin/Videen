import type {
  AudioSource,
  SpeechLanguage,
  TranscriptWord,
  TranscriptionResult,
  Whistle,
} from 'cactus-needle';
import type { CaptionItem } from '../types/studio';

let whistlePromise: Promise<Whistle> | null = null;

async function getWhistle(): Promise<Whistle> {
  if (!whistlePromise) {
    whistlePromise = import('cactus-needle/browser').then((m) => m.createWhistle());
  }
  return whistlePromise;
}

export async function transcribeAudioWithTimestamps(
  audio: AudioSource,
  options?: { language?: SpeechLanguage }
): Promise<TranscriptionResult> {
  const whistle = await getWhistle();
  return whistle.transcribe(audio, {
    language: options?.language,
    wordTimestamps: true,
  });
}

export function wordsToCaptionItems(
  words: TranscriptWord[],
  maxWordsPerLine = 5
): CaptionItem[] {
  const items: CaptionItem[] = [];
  for (let i = 0; i < words.length; i += maxWordsPerLine) {
    const chunk = words.slice(i, i + maxWordsPerLine);
    if (!chunk.length) continue;
    items.push({
      id: `cap_${Date.now()}_${i}`,
      start: Number(chunk[0].start.toFixed(2)),
      end: Number(chunk[chunk.length - 1].end.toFixed(2)),
      text: chunk.map((w) => w.word.trim()).join(' '),
    });
  }
  return items;
}
