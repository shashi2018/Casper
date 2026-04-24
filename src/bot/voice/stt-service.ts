/**
 * Speech-to-Text Service Wrapper
 *
 * Wraps Google Cloud Speech-to-Text V2 streaming recognition into a Transform
 * stream that accepts raw binary audio chunks and emits typed transcript events.
 *
 * @module @casper/bot/voice/stt-service
 */

import { Transform, TransformCallback } from 'stream';
import { SpeechClient } from '@google-cloud/speech';
import { logError } from '../utils/logger';

const PROJECT_ID = process.env.GOOGLE_CLOUD_PROJECT || 'casper-2369';

/** Transcript event payload emitted by SttStream. */
export interface TranscriptEvent {
  isFinal: boolean;
  text: string;
}

/**
 * Transform stream that accepts binary audio chunks and emits `transcript`
 * events as Google Cloud Speech-to-Text V2 returns results.
 *
 * Emits:
 *   - `transcript` — `{ isFinal: boolean, text: string }`
 *   - `error`      — on stream or API errors
 */
export class SttStream extends Transform {
  private readonly recognizeStream: ReturnType<SpeechClient['streamingRecognize']>;

  constructor(client: SpeechClient) {
    super({ readableObjectMode: true });

    this.recognizeStream = client.streamingRecognize({
      config: {
        languageCode: 'en-US',
        encoding: 'LINEAR16',
        sampleRateHertz: 16000,
        audioChannelCount: 1,
      },
      interimResults: true,
      singleUtterance: true,
    });

    this.recognizeStream.on('data', (response) => {
      const result = response.results?.[0];
      if (!result) return;

      const alternative = result.alternatives?.[0];
      if (!alternative?.transcript) return;

      const event: TranscriptEvent = {
        isFinal: result.isFinal ?? false,
        text: alternative.transcript,
      };

      // TODO: Post-process final transcripts with Vertex AI intent classification.
      // Wire in src/ml/ NLP pipeline here once the STT result is final:
      //   if (event.isFinal) {
      //     const intent = await classifyIntent(event.text);   // src/ml/nlp/intent-classifier
      //     const sentiment = await analyzeSentiment(event.text); // src/ml/nlp/sentiment
      //     this.emit('transcript', { ...event, intent, sentiment });
      //   }

      this.emit('transcript', event);
    });

    this.recognizeStream.on('error', (err: Error) => {
      logError('STT stream error', err);
      this.emit('error', err);
    });

    this.recognizeStream.on('end', () => {
      this.push(null);
    });
  }

  _transform(chunk: Buffer, _encoding: BufferEncoding, callback: TransformCallback): void {
    try {
      const accepted = this.recognizeStream.write(chunk);
      // Respect backpressure
      if (!accepted) {
        this.recognizeStream.once('drain', callback);
      } else {
        callback();
      }
    } catch (err) {
      callback(err as Error);
    }
  }

  _flush(callback: TransformCallback): void {
    try {
      this.recognizeStream.end();
      callback();
    } catch (err) {
      callback(err as Error);
    }
  }
}

/**
 * Create a new STT Transform stream connected to Google Cloud Speech-to-Text V2.
 *
 * @returns A Transform stream that accepts binary audio chunks and emits
 *          `transcript` events with `{ isFinal: boolean, text: string }`.
 */
export function createSttStream(): SttStream {
  const client = new SpeechClient({ projectId: PROJECT_ID });
  return new SttStream(client);
}
