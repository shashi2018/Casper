/**
 * Casper Transaction Categorization Engine - Text Processor
 * 
 * Text processing utilities for transaction descriptions and merchant names.
 * Handles tokenization, normalization, stop word removal, and feature extraction.
 * 
 * @module @casper/financial/categorization/utils/text-processor
 */

/**
 * Common English stop words to filter out
 */
const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
  'of', 'with', 'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been',
  'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
  'could', 'should', 'may', 'might', 'shall', 'can', 'need', 'dare',
  'ought', 'used', 'it', 'its', 'this', 'that', 'these', 'those', 'i',
  'me', 'my', 'mine', 'we', 'us', 'our', 'ours', 'you', 'your', 'yours',
  'he', 'him', 'his', 'she', 'her', 'hers', 'they', 'them', 'their',
  'theirs', 'what', 'which', 'who', 'whom', 'whose', 'where', 'when',
  'why', 'how', 'all', 'each', 'every', 'both', 'few', 'more', 'most',
  'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own', 'same',
  'so', 'than', 'too', 'very', 'just', 'don', 'now', 'about', 'above',
  'after', 'again', 'against', 'any', 'because', 'before', 'below',
  'between', 'during', 'further', 'into', 'once', 'out', 'over', 'under',
  'until', 'up', 'while', 'down', 'off', 'through', 'as'
]);

/**
 * Common financial transaction prefixes/suffixes to clean
 */
const TRANSACTION_CLEANUP_PATTERNS = [
  /^pos\s+/i,                    // POS purchases
  /^purchase\s+/i,               // Purchase prefix
  /^payment\s*/i,                // Payment prefix
  /\s*payment$/i,                // Payment suffix
  /\s*online$/i,                 // Online suffix
  /\s*web$/i,                    // Web suffix
  /\s*mobile$/i,                 // Mobile suffix
  /\s*card$/i,                   // Card suffix
  /\s*debit$/i,                  // Debit suffix
  /\s*credit$/i,                 // Credit suffix
  /^\d+\s*/,                     // Leading numbers
  /\s*\d+$/,                     // Trailing numbers
  /\s*#\d+$/i,                   // Trailing reference numbers
  /\s*ref[:\s]*\w+$/i,          // Reference numbers
  /\s*id[:\s]*\w+$/i,           // ID numbers
  /\s*txn[:\s]*\w+$/i,          // Transaction IDs
  /\s*\*\*+\s*/,                 // Asterisks
  /\s*www\./i,                   // www prefix
  /\.com\s*/i,                   // .com suffix
];

/**
 * Normalize text for processing
 * 
 * @param text - Input text to normalize
 * @param options - Normalization options
 * @returns Normalized text
 */
export function normalizeText(
  text: string,
  options: {
    lowercase?: boolean;
    trim?: boolean;
    removeExtraSpaces?: boolean;
    removeSpecialChars?: boolean;
  } = {}
): string {
  const {
    lowercase = true,
    trim = true,
    removeExtraSpaces = true,
    removeSpecialChars = false
  } = options;

  let result = text;

  if (lowercase) {
    result = result.toLowerCase();
  }

  if (removeSpecialChars) {
    result = result.replace(/[^a-zA-Z0-9\s]/g, ' ');
  }

  if (removeExtraSpaces) {
    result = result.replace(/\s+/g, ' ');
  }

  if (trim) {
    result = result.trim();
  }

  return result;
}

/**
 * Clean transaction description for better categorization
 * 
 * @param description - Raw transaction description
 * @returns Cleaned description
 */
export function cleanTransactionDescription(description: string): string {
  let cleaned = description;

  // Apply cleanup patterns
  for (const pattern of TRANSACTION_CLEANUP_PATTERNS) {
    cleaned = cleaned.replace(pattern, ' ');
  }

  // Normalize
  cleaned = normalizeText(cleaned, {
    lowercase: true,
    trim: true,
    removeExtraSpaces: true,
    removeSpecialChars: true
  });

  return cleaned;
}

/**
 * Tokenize text into words
 * 
 * @param text - Input text
 * @param options - Tokenization options
 * @returns Array of tokens
 */
export function tokenize(
  text: string,
  options: {
    removeStopWords?: boolean;
    minLength?: number;
    maxLength?: number;
  } = {}
): string[] {
  const {
    removeStopWords = true,
    minLength = 2,
    maxLength = 30
  } = options;

  // Clean and normalize
  const cleaned = normalizeText(text, {
    lowercase: true,
    removeSpecialChars: true
  });

  // Split into tokens
  const tokens = cleaned.split(/\s+/);

  // Filter tokens
  return tokens.filter(token => {
    // Length filter
    if (token.length < minLength || token.length > maxLength) {
      return false;
    }

    // Stop word filter
    if (removeStopWords && STOP_WORDS.has(token)) {
      return false;
    }

    // Must contain at least one letter
    if (!/[a-zA-Z]/.test(token)) {
      return false;
    }

    return true;
  });
}

/**
 * Extract n-grams from text
 * 
 * @param text - Input text
 * @param n - N-gram size
 * @param options - Tokenization options
 * @returns Array of n-grams
 */
export function extractNgrams(
  text: string,
  n: number = 2,
  options: {
    removeStopWords?: boolean;
  } = {}
): string[] {
  const tokens = tokenize(text, options);
  const ngrams: string[] = [];

  for (let i = 0; i <= tokens.length - n; i++) {
    ngrams.push(tokens.slice(i, i + n).join(' '));
  }

  return ngrams;
}

/**
 * Extract unigrams and bigrams from text
 * 
 * @param text - Input text
 * @returns Array of features (unigrams and bigrams)
 */
export function extractFeatures(text: string): string[] {
  const unigrams = extractNgrams(text, 1);
  const bigrams = extractNgrams(text, 2);
  return [...unigrams, ...bigrams];
}

/**
 * Build vocabulary from a collection of texts
 * 
 * @param texts - Array of texts
 * @param minFrequency - Minimum word frequency to include
 * @returns Map of word to index
 */
export function buildVocabulary(
  texts: string[],
  minFrequency: number = 2
): Map<string, number> {
  const frequency = new Map<string, number>();

  for (const text of texts) {
    const tokens = tokenize(text);
    const uniqueTokens = new Set(tokens);

    for (const token of uniqueTokens) {
      frequency.set(token, (frequency.get(token) || 0) + 1);
    }
  }

  const vocabulary = new Map<string, number>();
  let index = 0;

  for (const [word, count] of frequency.entries()) {
    if (count >= minFrequency) {
      vocabulary.set(word, index++);
    }
  }

  return vocabulary;
}

/**
 * Calculate term frequency (TF) for a document
 * 
 * @param tokens - Document tokens
 * @param vocabulary - Word vocabulary
 * @returns Term frequency vector
 */
export function calculateTermFrequency(
  tokens: string[],
  vocabulary: Map<string, number>
): number[] {
  const tf = new Array(vocabulary.size).fill(0);
  const tokenCount = tokens.length || 1;

  for (const token of tokens) {
    const index = vocabulary.get(token);
    if (index !== undefined) {
      tf[index]++;
    }
  }

  // Normalize by token count
  return tf.map(count => count / tokenCount);
}

/**
 * Calculate inverse document frequency (IDF)
 * 
 * @param documents - Array of token arrays
 * @param vocabulary - Word vocabulary
 * @returns IDF vector
 */
export function calculateIDF(
  documents: string[][],
  vocabulary: Map<string, number>
): number[] {
  const documentFrequency = new Map<string, number>();
  const totalDocuments = documents.length || 1;

  // Count document frequency for each word
  for (const tokens of documents) {
    const uniqueTokens = new Set(tokens);
    for (const token of uniqueTokens) {
      if (vocabulary.has(token)) {
        documentFrequency.set(token, (documentFrequency.get(token) || 0) + 1);
      }
    }
  }

  // Calculate IDF
  const idf: number[] = [];
  for (let i = 0; i < vocabulary.size; i++) {
    const word = [...vocabulary.entries()].find(([, idx]) => idx === i)?.[0];
    const df = word ? (documentFrequency.get(word) || 0) : 0;
    // Smooth IDF: log((N + 1) / (df + 1)) + 1
    idf.push(Math.log((totalDocuments + 1) / (df + 1)) + 1);
  }

  return idf;
}

/**
 * Calculate TF-IDF vector for a document
 * 
 * @param tokens - Document tokens
 * @param vocabulary - Word vocabulary
 * @param idfValues - Pre-computed IDF values
 * @returns TF-IDF vector
 */
export function calculateTFIDF(
  tokens: string[],
  vocabulary: Map<string, number>,
  idfValues: number[]
): number[] {
  const tf = calculateTermFrequency(tokens, vocabulary);
  return tf.map((tfValue, i) => tfValue * (idfValues[i] || 1));
}

/**
 * Extract merchant name from transaction description
 * 
 * @param description - Transaction description
 * @returns Extracted merchant name or null
 */
export function extractMerchantName(description: string): string | null {
  const cleaned = cleanTransactionDescription(description);
  const tokens = tokenize(cleaned, { removeStopWords: false });

  // Look for potential merchant patterns
  // Common merchant indicators: words at the beginning, capitalized words
  const originalTokens = description.split(/\s+/);
  
  // Try to find merchant-like patterns
  const merchantPatterns = [
    /^([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)*)/,  // Capitalized words
    /^([A-Z][a-zA-Z]+(?:\s+\w+)*)/,              // Starts with capital
  ];

  for (const pattern of merchantPatterns) {
    const match = description.match(pattern);
    if (match && match[1] && match[1].length > 2) {
      return match[1].trim();
    }
  }

  // Fall back to first few meaningful tokens
  if (tokens.length > 0) {
    return tokens.slice(0, 3).join(' ');
  }

  return null;
}

/**
 * Check if text matches any of the patterns
 * 
 * @param text - Text to check
 * @param patterns - Array of patterns (strings or regex)
 * @param caseInsensitive - Whether to ignore case
 * @returns True if any pattern matches
 */
export function matchesAnyPattern(
  text: string,
  patterns: Array<string | RegExp>,
  caseInsensitive: boolean = true
): boolean {
  const searchText = caseInsensitive ? text.toLowerCase() : text;

  for (const pattern of patterns) {
    if (typeof pattern === 'string') {
      const searchPattern = caseInsensitive ? pattern.toLowerCase() : pattern;
      if (searchText.includes(searchPattern)) {
        return true;
      }
    } else {
      if (pattern.test(text)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Calculate text similarity between two strings
 * 
 * @param text1 - First text
 * @param text2 - Second text
 * @returns Similarity score (0-1)
 */
export function calculateTextSimilarity(text1: string, text2: string): number {
  const tokens1 = new Set(tokenize(text1));
  const tokens2 = new Set(tokenize(text2));

  // Jaccard similarity
  const intersection = new Set([...tokens1].filter(t => tokens2.has(t)));
  const union = new Set([...tokens1, ...tokens2]);

  return union.size > 0 ? intersection.size / union.size : 0;
}

/**
 * Get word frequency distribution from text
 * 
 * @param text - Input text
 * @returns Map of word to frequency
 */
export function getWordFrequency(text: string): Map<string, number> {
  const tokens = tokenize(text, { removeStopWords: false });
  const frequency = new Map<string, number>();

  for (const token of tokens) {
    frequency.set(token, (frequency.get(token) || 0) + 1);
  }

  return frequency;
}
