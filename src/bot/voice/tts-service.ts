import { Readable } from 'stream';
import { TextToSpeechClient, protos } from '@google-cloud/text-to-speech';
import { logError } from '../utils/logger';

const PROJECT_ID = process.env.GOOGLE_CLOUD_PROJECT || 'casper-2369';
const DEFAULT_VOICE = process.env.CASPER_TTS_VOICE || 'en-US-Chirp3-HD-Achernar';
const FALLBACK_VOICE = 'en-US-Neural2-F';
const AUDIO_ENCODING: protos.google.cloud.texttospeech.v1.AudioEncoding =
  protos.google.cloud.texttospeech.v1.AudioEncoding.MP3;
export const TTS_MIME_TYPE = 'audio/mpeg';

let clientCache: TextToSpeechClient | null = null;

function getClient(): TextToSpeechClient {
  if (!clientCache) {
    clientCache = new TextToSpeechClient({ projectId: PROJECT_ID });
  }
  return clientCache;
}

export interface TtsChunk {
  mimeType: string;
  data: Buffer;
}

/**
 * Synthesize `text` to audio using Google Cloud TTS (Chirp 3 HD by default).
 * Returns a Readable stream that emits `TtsChunk` objects.
 * Falls back to Neural2 if Chirp 3 HD fails.
 */
export function createTtsStream(text: string, voice = DEFAULT_VOICE): Readable {
  const readable = new Readable({ objectMode: true, read() {} });

  synthesize(text, voice)
    .then((data) => {
      readable.push({ mimeType: TTS_MIME_TYPE, data } as TtsChunk);
      readable.push(null);
    })
    .catch(async (err: Error) => {
      if (voice !== FALLBACK_VOICE) {
        logError('TTS Chirp3 HD failed, retrying with Neural2', err);
        try {
          const data = await synthesize(text, FALLBACK_VOICE);
          readable.push({ mimeType: TTS_MIME_TYPE, data } as TtsChunk);
          readable.push(null);
          return;
        } catch (fallbackErr: unknown) {
          logError('TTS fallback also failed', fallbackErr as Error);
        }
      }
      readable.destroy(err);
    });

  return readable;
}

async function synthesize(text: string, voiceName: string): Promise<Buffer> {
  const client = getClient();
  const [response] = await client.synthesizeSpeech({
    input: { text },
    voice: {
      languageCode: 'en-US',
      name: voiceName,
    },
    audioConfig: {
      audioEncoding: AUDIO_ENCODING,
      speakingRate: 1.0,
    },
  });

  const content = response.audioContent;
  if (!content) throw new Error('TTS returned empty audio content');
  return Buffer.isBuffer(content) ? content : Buffer.from(content as Uint8Array);
}
