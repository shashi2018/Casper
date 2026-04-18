/**
 * News Deduplication Service
 * Identifies and removes duplicate articles across different sources
 */

import { NewsArticle, DedupCluster } from '../../types';
import { DEDUP_CONFIG } from '../../config';
import { normalizeText, jaccardSimilarity } from '../../utils/helpers';

/**
 * News Deduplicator class
 */
export class NewsDeduplicator {
  private processedArticles: Map<string, NewsArticle> = new Map();
  private clusters: Map<string, DedupCluster> = new Map();

  /**
   * Deduplicate a batch of articles
   */
  deduplicateBatch(articles: NewsArticle[]): NewsArticle[] {
    const uniqueArticles: NewsArticle[] = [];
    const seenHashes = new Set<string>();

    for (const article of articles) {
      const hash = this.generateArticleHash(article);
      
      if (!seenHashes.has(hash)) {
        seenHashes.add(hash);
        uniqueArticles.push(article);
        this.processedArticles.set(hash, article);
      }
    }

    return uniqueArticles;
  }

  /**
   * Check if an article is a duplicate
   */
  isDuplicate(article: NewsArticle): boolean {
    const hash = this.generateArticleHash(article);
    return this.processedArticles.has(hash);
  }

  /**
   * Find similar articles using content similarity
   */
  findSimilarArticles(article: NewsArticle, threshold: number = DEDUP_CONFIG.similarityThreshold): NewsArticle[] {
    const similar: NewsArticle[] = [];

    for (const [, processedArticle] of this.processedArticles) {
      const similarity = this.calculateSimilarity(article, processedArticle);
      if (similarity >= threshold) {
        similar.push(processedArticle);
      }
    }

    return similar;
  }

  /**
   * Create deduplication clusters
   */
  createClusters(articles: NewsArticle[]): DedupCluster[] {
    const clusters: DedupCluster[] = [];
    const assigned = new Set<string>();

    for (const article of articles) {
      if (assigned.has(article.id)) continue;

      const cluster: DedupCluster = {
        id: `cluster_${article.id}`,
        representative: article,
        duplicates: [],
        similarityScore: 1,
        topic: this.extractTopic(article),
      };

      assigned.add(article.id);

      for (const otherArticle of articles) {
        if (otherArticle.id === article.id || assigned.has(otherArticle.id)) continue;

        const similarity = this.calculateSimilarity(article, otherArticle);
        if (similarity >= DEDUP_CONFIG.similarityThreshold) {
          cluster.duplicates.push(otherArticle);
          assigned.add(otherArticle.id);
        }
      }

      if (cluster.duplicates.length > 0) {
        clusters.push(cluster);
      }
    }

    return clusters;
  }

  /**
   * Calculate similarity between two articles
   */
  private calculateSimilarity(article1: NewsArticle, article2: NewsArticle): number {
    // Check time window
    const timeDiff = Math.abs(article1.publishedAt.getTime() - article2.publishedAt.getTime());
    if (timeDiff > DEDUP_CONFIG.timeWindowMs) {
      return 0;
    }

    // Title similarity (weighted)
    const titleSimilarity = jaccardSimilarity(
      normalizeText(article1.title),
      normalizeText(article2.title)
    );

    // Content similarity (weighted)
    const content1 = normalizeText(article1.description || article1.content || '').slice(0, 500);
    const content2 = normalizeText(article2.description || article2.content || '').slice(0, 500);
    const contentSimilarity = jaccardSimilarity(content1, content2);

    // Source similarity (same source = higher chance of duplicate)
    const sourceSimilarity = article1.source.id === article2.source.id ? 1 : 0;

    // Weighted combination
    const similarity = 
      titleSimilarity * DEDUP_CONFIG.titleWeight +
      contentSimilarity * DEDUP_CONFIG.contentWeight +
      sourceSimilarity * DEDUP_CONFIG.sourceWeight;

    return similarity;
  }

  /**
   * Generate a hash for an article based on normalized content
   */
  private generateArticleHash(article: NewsArticle): string {
    const normalizedTitle = normalizeText(article.title);
    const normalizedUrl = normalizeText(article.url);
    return `${normalizedTitle}:${normalizedUrl}`;
  }

  /**
   * Extract topic from article
   */
  private extractTopic(article: NewsArticle): string {
    // Use first few words of title as topic
    const words = article.title.split(' ').slice(0, 5);
    return words.join(' ');
  }

  /**
   * Clear processed articles (for memory management)
   */
  clear(): void {
    this.processedArticles.clear();
    this.clusters.clear();
  }

  /**
   * Get statistics
   */
  getStats(): { totalProcessed: number; totalClusters: number } {
    return {
      totalProcessed: this.processedArticles.size,
      totalClusters: this.clusters.size,
    };
  }
}
