export interface Project {
  id: string;
  name: string;
  description: string | null;
  status: string;
  languages: string[];
  frameworks: string[];
  total_files: number;
  total_dirs: number;
  size_bytes: number;
  last_scan_at: string | null;
  created_at: string;
  updated_at: string;
}