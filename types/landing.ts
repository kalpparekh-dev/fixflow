export type IconName =
  | "qr"
  | "spark"
  | "clock"
  | "chart"
  | "chat"
  | "route"
  | "eye"
  | "layers"
  | "reporter"
  | "technician"
  | "admin"
  | "check"
  | "building";

export interface NavLink {
  label: string;
  href: string;
}

export interface SampleTicketTimelineStep {
  label: string;
  timestamp: string;
  completed: boolean;
  current?: boolean;
}

export interface SampleTicketPreview {
  id: string;
  location: string;
  facilityType: string;
  title: string;
  category: string;
  priority: "High" | "Medium" | "Routine";
  assignedTo: string;
  status: string;
  eta: string;
  timeline: SampleTicketTimelineStep[];
}

export interface ProblemItem {
  id: string;
  icon: IconName;
  title: string;
  description: string;
  impact: string;
}

export interface WorkflowStep {
  stepNumber: string;
  title: string;
  description: string;
  detail: string;
  icon: IconName;
}

export interface FeatureItem {
  id: string;
  badge: string;
  title: string;
  description: string;
  highlights: string[];
  icon: IconName;
}

export interface RoleItem {
  id: string;
  role: string;
  audience: string;
  summary: string;
  capabilities: string[];
  icon: IconName;
}
