export interface HealthGoalInfo {
  id: string;
  title: string;
  category: string;
  targetDate: string | null; // ISO date
  progressPercent: number;
  onTrack: boolean;
}

export interface CalendarEventInfo {
  id: string;
  summary: string;
  start: string; // ISO timestamp
  end: string;   // ISO timestamp
  attendees: string[];
  location: string | null;
}
