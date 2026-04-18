/**
 * Casper Google Integration - Gmail API Service
 * 
 * Implements Gmail API integration for email analysis including
 * reading, parsing, metadata extraction, and email classification.
 * 
 * @module @casper/integrations/google/services/gmail
 */

import { BaseGoogleService } from './base';
import { TokenManager } from '../oauth/token-manager';
import {
  GmailMessage,
  GmailMessageHeaders,
  GmailAttachment,
  GmailListParams,
  GmailListResponse,
  EmailAnalysisResult,
  EmailCategory,
  EmailAnalysisOptions,
  GoogleServiceType,
  GoogleApiResponse,
  GoogleScope
} from '../types';
import { getLogger } from '../../../bot/utils/logger';

// Shim for Buffer
declare const Buffer: {
  from(data: string, encoding?: string): { toString(encoding: string): string };
};

/**
 * Gmail API Service
 * 
 * Provides methods for interacting with the Gmail API including:
 * - Listing and fetching emails
 * - Email parsing and metadata extraction
 * - Email analysis and classification
 * - Label management
 */
export class GmailService extends BaseGoogleService {
  constructor(tokenManager: TokenManager) {
    super(GoogleServiceType.GMAIL, tokenManager);
  }

  /**
   * List emails matching query
   */
  async listEmails(
    userId: string,
    params: GmailListParams = {}
  ): Promise<GmailListResponse> {
    const queryParams: Record<string, string> = {};
    
    if (params.maxResults) queryParams.maxResults = params.maxResults.toString();
    if (params.pageToken) queryParams.pageToken = params.pageToken;
    if (params.query) queryParams.q = params.query;
    if (params.labelIds?.length) queryParams.labelIds = params.labelIds.join(',');
    if (params.includeSpamTrash !== undefined) queryParams.includeSpamTrash = params.includeSpamTrash.toString();

    const response = await this.makeRequest<GmailListResponse>('/users/me/messages/list', {
      userId,
      queryParams
    });

    return response.data;
  }

  /**
   * Get a specific email by ID
   */
  async getEmail(userId: string, messageId: string, format: 'full' | 'metadata' | 'minimal' | 'raw' = 'full'): Promise<GmailMessage> {
    const response = await this.makeRequest<Record<string, unknown>>(`/users/me/messages/${messageId}`, {
      userId,
      queryParams: { format }
    });

    return this.parseGmailMessage(response.data);
  }

  /**
   * Get multiple emails and parse them
   */
  async getEmails(userId: string, messageIds: string[]): Promise<GmailMessage[]> {
    const emails: GmailMessage[] = [];
    
    for (const messageId of messageIds) {
      try {
        const email = await this.getEmail(userId, messageId);
        emails.push(email);
      } catch (error) {
        this.logger.warn(`Failed to fetch email ${messageId}`, {
          userId,
          messageId,
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }

    return emails;
  }

  /**
   * Analyze emails for insights
   */
  async analyzeEmails(
    userId: string,
    options: EmailAnalysisOptions = {}
  ): Promise<EmailAnalysisResult[]> {
    const {
      maxEmails = 50,
      startDate,
      endDate,
      labelFilter,
      includeAttachments = false,
      performSentimentAnalysis = false,
      extractEntities = false,
      detectActionItems = false
    } = options;

    // Build query
    const queryParts: string[] = [];
    if (startDate) queryParts.push(`after:${Math.floor(startDate.getTime() / 1000)}`);
    if (endDate) queryParts.push(`before:${Math.floor(endDate.getTime() / 1000)}`);
    
    const query = queryParts.join(' ') || undefined;

    // Fetch emails
    const listResponse = await this.listEmails(userId, {
      maxResults: maxEmails,
      query,
      labelIds: labelFilter
    });

    if (!listResponse.messages?.length) {
      return [];
    }

    // Fetch full email details
    const emails = await this.getEmails(userId, listResponse.messages.map(m => m.id));

    // Analyze each email
    const results: EmailAnalysisResult[] = [];
    
    for (const email of emails) {
      const analysis = await this.analyzeEmail(email, {
        includeAttachments,
        performSentimentAnalysis,
        extractEntities,
        detectActionItems
      });
      results.push(analysis);
    }

    return results;
  }

  /**
   * Analyze a single email
   */
  private async analyzeEmail(
    email: GmailMessage,
    options: {
      includeAttachments: boolean;
      performSentimentAnalysis: boolean;
      extractEntities: boolean;
      detectActionItems: boolean;
    }
  ): Promise<EmailAnalysisResult> {
    const result: EmailAnalysisResult = {
      messageId: email.id,
      sender: email.headers.from,
      recipient: email.headers.to,
      subject: email.headers.subject,
      analyzedAt: new Date()
    };

    // Categorize email based on labels
    result.category = this.categorizeEmail(email.labels);

    // Calculate priority score
    result.priorityScore = this.calculatePriorityScore(email);

    // Perform sentiment analysis if requested
    if (options.performSentimentAnalysis && email.body) {
      result.sentiment = this.analyzeSentiment(email.body);
    }

    // Extract entities if requested
    if (options.extractEntities && email.body) {
      result.entities = this.extractEntities(email.body);
    }

    // Detect action items if requested
    if (options.detectActionItems && email.body) {
      result.actionItems = this.detectActionItems(email.body);
    }

    return result;
  }

  /**
   * Categorize email based on labels
   */
  private categorizeEmail(labels?: string[]): EmailCategory {
    if (!labels?.length) return EmailCategory.PRIMARY;

    const labelSet = new Set(labels);

    if (labelSet.has('CATEGORY_SOCIAL')) return EmailCategory.SOCIAL;
    if (labelSet.has('CATEGORY_PROMOTIONS')) return EmailCategory.PROMOTIONS;
    if (labelSet.has('CATEGORY_UPDATES')) return EmailCategory.UPDATES;
    if (labelSet.has('CATEGORY_FORUMS')) return EmailCategory.FORUMS;
    if (labelSet.has('SPAM')) return EmailCategory.SPAM;
    if (labelSet.has('TRASH')) return EmailCategory.TRASH;

    return EmailCategory.PRIMARY;
  }

  /**
   * Calculate priority score for an email
   */
  private calculatePriorityScore(email: GmailMessage): number {
    let score = 50; // Base score

    // Important label boosts score
    if (email.labels?.includes('IMPORTANT')) {
      score += 30;
    }

    // Starred emails get high priority
    if (email.labels?.includes('STARRED')) {
      score += 20;
    }

    // Inbox emails are more important than archived
    if (email.labels?.includes('INBOX')) {
      score += 10;
    }

    // Unread emails might be more important
    if (email.labels?.includes('UNREAD')) {
      score += 5;
    }

    // Check sender importance (simplified)
    const fromEmail = email.headers.from.toLowerCase();
    if (fromEmail.includes('@') && !fromEmail.includes('noreply') && !fromEmail.includes('no-reply')) {
      score += 5;
    }

    // Subject line analysis
    const subject = email.headers.subject.toLowerCase();
    if (subject.includes('urgent') || subject.includes('important') || subject.includes('action required')) {
      score += 15;
    }

    // Clamp score to 0-100
    return Math.max(0, Math.min(100, score));
  }

  /**
   * Simple sentiment analysis (placeholder - would use ML in production)
   */
  private analyzeSentiment(text: string): 'positive' | 'negative' | 'neutral' {
    const lowerText = text.toLowerCase();
    
    const positiveWords = ['great', 'good', 'excellent', 'happy', 'thanks', 'thank you', 'appreciate', 'wonderful', 'amazing'];
    const negativeWords = ['bad', 'terrible', 'awful', 'angry', 'hate', 'disappointed', 'unfortunately', 'problem', 'issue'];

    let positiveCount = 0;
    let negativeCount = 0;

    for (const word of positiveWords) {
      if (lowerText.includes(word)) positiveCount++;
    }

    for (const word of negativeWords) {
      if (lowerText.includes(word)) negativeCount++;
    }

    if (positiveCount > negativeCount) return 'positive';
    if (negativeCount > positiveCount) return 'negative';
    return 'neutral';
  }

  /**
   * Extract entities from email body (simplified)
   */
  private extractEntities(text: string): string[] {
    const entities: string[] = [];

    // Extract email addresses
    const emailRegex = /[\w.-]+@[\w.-]+\.\w+/g;
    const emails = text.match(emailRegex);
    if (emails) entities.push(...emails);

    // Extract URLs
    const urlRegex = /https?:\/\/[^\s<>"{}|\\^`[\]]+/g;
    const urls = text.match(urlRegex);
    if (urls) entities.push(...urls);

    // Extract dates (simplified)
    const dateRegex = /\b\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}\b/g;
    const dates = text.match(dateRegex);
    if (dates) entities.push(...dates);

    return [...new Set(entities)]; // Deduplicate
  }

  /**
   * Detect action items in email body
   */
  private detectActionItems(text: string): string[] {
    const actionItems: string[] = [];
    const lines = text.split('\n');

    const actionPatterns = [
      /^please\s+/i,
      /^could you\s+/i,
      /^can you\s+/i,
      /^action\s*item/i,
      /^to[-\s]*do/i,
      /^need to\s+/i,
      /^should\s+/i,
      /^don't forget/i,
      /^remember to/i
    ];

    for (const line of lines) {
      const trimmedLine = line.trim();
      for (const pattern of actionPatterns) {
        if (pattern.test(trimmedLine)) {
          actionItems.push(trimmedLine);
          break;
        }
      }
    }

    return actionItems;
  }

  /**
   * Parse Gmail API response into GmailMessage
   */
  private parseGmailMessage(data: Record<string, unknown>): GmailMessage {
    const headers: Record<string, string> = {};
    const payload = data.payload as Record<string, unknown> | undefined;
    
    if (payload?.headers) {
      for (const header of (payload.headers as Record<string, string>[])) {
        headers[header.name?.toLowerCase()] = header.value || '';
      }
    }

    const messageHeaders: GmailMessageHeaders = {
      from: headers['from'] || '',
      to: headers['to'] || '',
      cc: headers['cc'],
      bcc: headers['bcc'],
      subject: headers['subject'] || '',
      date: headers['date'] || '',
      messageId: headers['message-id'] || '',
      inReplyTo: headers['in-reply-to'],
      references: headers['references']
    };

    // Extract body
    let body: string | undefined;
    let htmlBody: string | undefined;

    if (payload) {
      body = this.extractBodyFromPayload(payload);
      if (body?.includes('<')) {
        htmlBody = body;
        body = this.stripHtml(body);
      }
    }

    // Extract attachments
    const attachments: GmailAttachment[] = [];
    if (payload) {
      this.extractAttachments(payload, attachments);
    }

    return {
      id: data.id as string,
      threadId: data.threadId as string,
      labels: data.labelIds as string[] | undefined,
      snippet: data.snippet as string | undefined,
      headers: messageHeaders,
      body,
      htmlBody,
      attachments: attachments.length > 0 ? attachments : undefined,
      internalDate: new Date(parseInt(data.internalDate as string, 10)),
      raw: data.raw as string | undefined
    };
  }

  /**
   * Extract body text from payload
   */
  private extractBodyFromPayload(payload: Record<string, unknown>, depth: number = 0): string | undefined {
    if (depth > 10) return undefined; // Prevent infinite recursion

    // Check for direct body
    const body = payload.body as Record<string, string> | undefined;
    if (body?.data) {
      try {
        return Buffer.from(body.data, 'base64').toString('utf-8');
      } catch {
        return body.data;
      }
    }

    // Check parts
    const parts = payload.parts as Record<string, unknown>[] | undefined;
    if (parts) {
      for (const part of parts) {
        const mimeType = part.mimeType as string | undefined;
        
        // Prefer text/plain over text/html
        if (mimeType === 'text/plain') {
          const partBody = part.body as Record<string, string> | undefined;
          if (partBody?.data) {
            try {
              return Buffer.from(partBody.data, 'base64').toString('utf-8');
            } catch {
              return partBody.data;
            }
          }
        }
        
        // Recurse into nested parts
        const nestedBody = this.extractBodyFromPayload(part, depth + 1);
        if (nestedBody) return nestedBody;
      }
    }

    return undefined;
  }

  /**
   * Extract attachments from payload
   */
  private extractAttachments(payload: Record<string, unknown>, attachments: GmailAttachment[], depth: number = 0): void {
    if (depth > 10) return;

    const parts = payload.parts as Record<string, unknown>[] | undefined;
    if (parts) {
      for (const part of parts) {
        const filename = part.filename as string | undefined;
        const body = part.body as Record<string, unknown> | undefined;
        
        if (filename && body?.attachmentId) {
          const mimeType = (part.mimeType as string) || 'application/octet-stream';
          const partBody = part.body as Record<string, unknown> | undefined;
          const size = (partBody?.size as number) || 0;
          
          attachments.push({
            filename,
            mimeType,
            size,
            attachmentId: body.attachmentId as string
          });
        }

        // Recurse into nested parts
        this.extractAttachments(part, attachments, depth + 1);
      }
    }
  }

  /**
   * Strip HTML tags from text
   */
  private stripHtml(html: string): string {
    return html
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"')
      .replace(/'/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Get email labels
   */
  async getLabels(userId: string): Promise<{ id: string; name: string; type: string }[]> {
    const response = await this.makeRequest<{ labels: Array<{ id: string; name: string; type: string }> }>('/users/me/labels', {
      userId
    });

    return response.data.labels || [];
  }

  /**
   * Modify email labels
   */
  async modifyLabels(
    userId: string,
    messageId: string,
    options: { addLabelIds?: string[]; removeLabelIds?: string[] }
  ): Promise<void> {
    await this.makeRequest(`/users/me/messages/${messageId}/modify`, {
      userId,
      method: 'POST',
      body: {
        addLabelIds: options.addLabelIds,
        removeLabelIds: options.removeLabelIds
      }
    });
  }

  /**
   * Delete an email
   */
  async deleteEmail(userId: string, messageId: string): Promise<void> {
    await this.makeRequest(`/users/me/messages/${messageId}`, {
      userId,
      method: 'DELETE'
    });
  }

  /**
   * Get user's Gmail profile
   */
  async getProfile(userId: string): Promise<{ emailAddress: string; historyId: string; messagesTotal: number; threadsTotal: number }> {
    const response = await this.makeRequest<{ emailAddress: string; historyId: string; messagesTotal: number; threadsTotal: number }>('/users/me/profile', {
      userId
    });

    return response.data;
  }

  /**
   * Check if user has required Gmail scopes
   */
  async checkRequiredScopes(userId: string): Promise<{ hasRequiredScopes: boolean; missingScopes: GoogleScope[] }> {
    const metadata = await this.tokenManager.getTokenMetadata(userId, GoogleServiceType.GMAIL);
    
    if (!metadata) {
      return { hasRequiredScopes: false, missingScopes: [GoogleScope.GMAIL_READONLY] };
    }

    const requiredScopes = [GoogleScope.GMAIL_READONLY];
    const missingScopes = requiredScopes.filter(scope => !metadata.scopes?.includes(scope));

    return {
      hasRequiredScopes: missingScopes.length === 0,
      missingScopes
    };
  }
}
