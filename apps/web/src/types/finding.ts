export type FindingSeverity = "critical" | "high" | "medium" | "low";
export type FindingStatus = "open" | "resolved" | "ignored";

export interface Finding {
  id: string;
  scan_id: string;
  rule_id: string;
  category: string;
  severity: FindingSeverity;
  title: string;
  file: string;
  line: number;
  description: string;
  recommendation: string;
  source: string;
  status: FindingStatus;
  evidence_masked: string | null;
  created_at: string;
  updated_at: string;
}