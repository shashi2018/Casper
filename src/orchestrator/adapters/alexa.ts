import { stripMarkdown } from './markdown';

const SSML_MAX_CHARS = 8000;

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function toSsmlSpeech(text: string): string {
  return stripMarkdown(text)
    .replace(/\n{2,}/g, ' ')
    .replace(/\n/g, ' ')
    .trim();
}

export function adaptForAlexa(text: string): string {
  const speech = escapeXml(toSsmlSpeech(text));
  const wrapped = `<speak>${speech}</speak>`;

  if (wrapped.length <= SSML_MAX_CHARS) {
    return wrapped;
  }

  // Trim to fit within budget: account for <speak> tags (15 chars overhead).
  // After slicing, strip any partial XML entity that would produce invalid SSML.
  const budget = SSML_MAX_CHARS - 15;
  const trimmed = speech.slice(0, budget).replace(/&[^;]*$/, '');
  return `<speak>${trimmed}</speak>`;
}
