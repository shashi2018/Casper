export interface ToolResult<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface AccountInfo {
  accountId: string;
  accountType: string;
  accountSubtype: string;
  mask: string;
  institutionName: string;
  // name and balance are KMS-encrypted in Firestore; omitted from this read-only server
}

export interface TransactionInfo {
  id: string;
  date: string;
  amount: number;
  currency: string;
  category: string | null;
  accountId: string;
  pending: boolean;
  // merchant name is KMS-encrypted; omitted from this read-only server
}

export interface AnomalyInfo {
  id: string;
  transactionId: string;
  description: string;
  score: number;
  deviation: number;
}

export interface CategoryResult {
  category: string;
  confidence: number;
}
