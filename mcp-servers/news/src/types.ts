export interface NewsArticleInfo {
  id: string;
  headline: string;
  source: string;
  url: string;
  summary: string | null;
  publishedAt: string; // ISO timestamp
}
