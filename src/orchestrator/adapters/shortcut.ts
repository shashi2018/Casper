import { AdapterOutput } from './types';
import { stripMarkdown } from './markdown';

function toSpeak(text: string): string {
  // For speech: also collapse multiple blank lines to a single newline
  return stripMarkdown(text).replace(/\n{2,}/g, '\n').trim();
}

function toShow(text: string): string {
  // For display: keep paragraph breaks but strip markdown syntax
  return stripMarkdown(text);
}

export function adaptForShortcut(text: string): AdapterOutput {
  return {
    speak: toSpeak(text),
    show: toShow(text),
  };
}
