export interface TravelAlertInfo {
  id: string;
  description: string;
  subject: string;
  snippet: string;
  matchedKeyword: string;
  ts: string; // ISO timestamp
  status: string;
}

export interface PendingProposalInfo {
  id: string;
  domain: string;
  description: string;
  urgency: string;
  ts: string; // ISO timestamp
}
