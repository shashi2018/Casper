export interface ToolResult<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface AccountInfo {
  accountId: string;
  name: string;
  type: string;
  balanceCurrent: number | null;
  balanceAvailable: number | null;
  currency: string;
}

export interface TransactionInfo {
  id: string;
  date: string;
  amount: number;
  description: string;
  category: string | null;
  accountId: string;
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
