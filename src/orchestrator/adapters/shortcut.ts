import { AdapterOutput } from './types';

function stripMarkdown(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, (match) => {
      // Extract the raw code text from fences for speak/show
      return match.replace(/```[^\n]*\n?/g, '').replace(/```/g, '').trim();
    })
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .trim();
}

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
