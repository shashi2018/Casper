/**
 * Casper - Gemini AI Service
 *
 * Uses Google Gemini API (generativelanguage.googleapis.com) with an API key
 * injected via Cloud Run secret env var GEMINI_API_KEY.
 */

const MODEL = 'gemini-2.5-flash';
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY env var not set');
  return key;
}

export interface GeminiMessage {
  role: 'user' | 'model';
  text: string;
}

const SYSTEM_PROMPT = `You are Casper, a personal AI assistant delivered via Telegram. You are helpful, concise, and friendly.

You can help with:
- Financial insights: spending analysis, budgeting, investment advice (data available after Plaid bank connection)
- Health tracking: activity logging, nutrition, fitness recommendations
- Travel research: visa requirements, cost of living, best times to visit, local tips
- News and current events
- General questions and conversations

Keep responses concise and well-formatted for Telegram (use *bold*, _italic_, bullet points where helpful).
When you don't have real user data (e.g., bank transactions), give useful general advice.
Never make up financial figures. Be honest about what requires account connections.`;

/**
 * Send a message to Gemini and get a response.
 */
export async function askGemini(
  userMessage: string,
  history: GeminiMessage[] = []
): Promise<string> {
  const apiKey = getApiKey();

  const contents: Array<{ role: string; parts: Array<{ text: string }> }> = [];

  // Seed with system prompt exchange
  contents.push({ role: 'user', parts: [{ text: SYSTEM_PROMPT }] });
  contents.push({ role: 'model', parts: [{ text: 'Understood. I\'m Casper, ready to help.' }] });

  // Add recent history (last 8 turns to stay within token budget)
  for (const turn of history.slice(-8)) {
    contents.push({ role: turn.role, parts: [{ text: turn.text }] });
  }

  contents.push({ role: 'user', parts: [{ text: userMessage }] });

  const body = {
    contents,
    generationConfig: {
      temperature: 0.7,
      topK: 40,
      topP: 0.95,
      maxOutputTokens: 1024,
      candidateCount: 1
    }
  };

  const resp = await fetch(`${ENDPOINT}?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`Gemini API error ${resp.status}: ${err}`);
  }

  const data = await resp.json() as {
    candidates?: Array<{
      content: { parts: Array<{ text: string }> };
    }>;
    error?: { message: string };
  };

  if (data.error) throw new Error(`Gemini error: ${data.error.message}`);

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Empty response from Gemini');

  return sanitizeForTelegram(text.trim());
}

/**
 * Convert Gemini's Markdown to Telegram-safe plain text.
 * Telegram's Markdown v1 chokes on **bold**, backtick blocks, and unmatched symbols.
 * We convert the most common patterns and strip the rest.
 */
export function sanitizeForTelegram(text: string): string {
  return text
    // **bold** → *bold* (Telegram Markdown)
    .replace(/\*\*(.+?)\*\*/g, '*$1*')
    // __italic__ → _italic_
    .replace(/__(.+?)__/g, '_$1_')
    // ```code block``` → strip backticks, keep content
    .replace(/```[\w]*\n?([\s\S]*?)```/g, '$1')
    // `inline code` → keep as-is (single backtick is fine in Telegram)
    // # Heading → bold
    .replace(/^#{1,3}\s+(.+)$/gm, '*$1*')
    // Remove HTML tags if any slip through
    .replace(/<[^>]+>/g, '')
    .trim();
}
