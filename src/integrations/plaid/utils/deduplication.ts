/**
 * Casper Plaid Integration - Transaction Deduplication
 * 
 * Logic for detecting and filtering duplicate transactions.
 * 
 * @module @casper/integrations/plaid/utils/deduplication
 */

import { PlaidTransaction } from '../types';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Deduplication key generator
 * Creates a unique key based on transaction properties
 */
export function generateDeduplicationKey(transaction: PlaidTransaction): string {
  const parts = [
    transaction.transaction_id,
    transaction.account_id,
    transaction.amount.toString(),
    transaction.date,
    transaction.name?.toLowerCase().trim()
  ];
  
  return parts.join('|');
}

/**
 * Generate a fuzzy match key for transactions without unique IDs
 */
export function generateFuzzyMatchKey(transaction: PlaidTransaction): string {
  const amount = Math.abs(transaction.amount).toFixed(2);
  const date = transaction.date;
  const name = (transaction.name || '').toLowerCase().trim().substring(0, 20);
  
  return `${amount}|${date}|${name}`;
}

/**
 * Check if two transactions are duplicates
 */
export function isDuplicateTransaction(
  transaction1: PlaidTransaction,
  transaction2: PlaidTransaction
): boolean {
  // Exact match by transaction ID
  if (transaction1.transaction_id === transaction2.transaction_id) {
    return true;
  }

  // Match by amount, date, and name (fuzzy match)
  const amountMatch = Math.abs(transaction1.amount) === Math.abs(transaction2.amount);
  const dateMatch = transaction1.date === transaction2.date;
  const nameMatch = (transaction1.name || '').toLowerCase().trim() === 
                    (transaction2.name || '').toLowerCase().trim();
  const accountMatch = transaction1.account_id === transaction2.account_id;

  return amountMatch && dateMatch && nameMatch && accountMatch;
}

/**
 * Deduplicate a list of transactions
 * 
 * @param transactions - Transactions to deduplicate
 * @param existingTransactionIds - Set of already stored transaction IDs
 * @returns Deduplicated transactions
 */
export function deduplicateTransactions(
  transactions: PlaidTransaction[],
  existingTransactionIds: Set<string> = new Set()
): { unique: PlaidTransaction[]; duplicates: PlaidTransaction[] } {
  const logger = getLogger();
  const unique: PlaidTransaction[] = [];
  const duplicates: PlaidTransaction[] = [];
  const seenKeys = new Set<string>();

  for (const transaction of transactions) {
    const dedupKey = generateDeduplicationKey(transaction);
    
    // Check if transaction ID already exists
    if (existingTransactionIds.has(transaction.transaction_id)) {
      duplicates.push(transaction);
      continue;
    }

    // Check if we've seen this dedup key
    if (seenKeys.has(dedupKey)) {
      duplicates.push(transaction);
      continue;
    }

    seenKeys.add(dedupKey);
    unique.push(transaction);
  }

  logger.info('Transaction deduplication completed', {
    total: transactions.length,
    unique: unique.length,
    duplicates: duplicates.length
  });

  return { unique, duplicates };
}

/**
 * Check if a transaction is pending
 */
export function isPendingTransaction(transaction: PlaidTransaction): boolean {
  return transaction.pending === true;
}

/**
 * Check if a pending transaction has been posted
 */
export function isPostedTransaction(
  pendingTransaction: PlaidTransaction,
  postedTransactions: PlaidTransaction[]
): PlaidTransaction | null {
  if (!pendingTransaction.pending_transaction_id) {
    return null;
  }

  return postedTransactions.find(t => 
    t.transaction_id === pendingTransaction.pending_transaction_id
  ) || null;
}

/**
 * Merge pending and posted transactions
 * Removes pending transactions that have been posted
 */
export function mergePendingAndPosted(
  pendingTransactions: PlaidTransaction[],
  postedTransactions: PlaidTransaction[]
): PlaidTransaction[] {
  const postedIds = new Set(
    postedTransactions.map(t => t.transaction_id)
  );

  // Filter out pending transactions that have been posted
  const activePending = pendingTransactions.filter(t => 
    !postedIds.has(t.transaction_id) && 
    !postedTransactions.some(pt => pt.transaction_id === t.pending_transaction_id)
  );

  return [...postedTransactions, ...activePending];
}

/**
 * Get transaction hash for storage comparison
 */
export function getTransactionHash(transaction: PlaidTransaction): string {
  const keyData = {
    id: transaction.transaction_id,
    amount: transaction.amount,
    date: transaction.date,
    name: transaction.name
  };
  
  // Simple hash function
  const str = JSON.stringify(keyData);
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return hash.toString(36);
}

/**
 * Build a set of existing transaction IDs from stored data
 */
export function buildExistingTransactionIds(
  storedTransactions: Array<{ transactionId: string }>
): Set<string> {
  return new Set(storedTransactions.map(t => t.transactionId));
}
