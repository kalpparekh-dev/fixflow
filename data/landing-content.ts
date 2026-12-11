import type {
  FeatureItem,
  NavLink,
  ProblemItem,
  RoleItem,
  SampleTicketPreview,
  WorkflowStep,
} from "@/types/landing";

export const NAV_LINKS: NavLink[] = [
  { label: "The Problem", href: "#problem" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "Features", href: "#features" },
  { label: "User Roles", href: "#roles" },
];

export const FACILITY_TYPES: string[] = [
  "Colleges & Universities",
  "Student Hostels",
  "Apartment Societies",
  "Corporate Offices",
];

export const SAMPLE_TICKET: SampleTicketPreview = {
  id: "FF-2048",
  location: "Block B · Room 314",
  facilityType: "Maple Residency Hostel",
  title: "Overhead pipe leak near bathroom sink",
  category: "Plumbing · Auto-classified",
  priority: "High",
  assignedTo: "R. Menon (Plumbing Team)",
  status: "Technician En Route",
  eta: "Est. resolution in 45 mins",
  timeline: [
    {
      label: "Reported via Room QR Code",
      timestamp: "09:12 AM",
      completed: true,
    },
    {
      label: "AI tagged Plumbing & High Priority",
      timestamp: "09:12 AM",
      completed: true,
    },
    {
      label: "Assigned to R. Menon",
      timestamp: "09:18 AM",
      completed: true,
      current: true,
    },
    {
      label: "Resolution & Resident Sign-off",
      timestamp: "Pending",
      completed: false,
    },
  ],
};

export const PROBLEM_ITEMS: ProblemItem[] = [
  {
    id: "scattered-channels",
    icon: "chat",
    title: "Scattered Reporting Channels",
    description:
      "Complaints arrive across WhatsApp groups, handwritten registers, verbal calls, and buried emails—making critical requests easy to miss.",
    impact: "Unlogged requests & duplicate reports",
  },
  {
    id: "manual-triage",
    icon: "route",
    title: "Slow Manual Triage",
    description:
      "Facility coordinators spend hours reading vague messages, guessing the exact building or room, and forwarding tickets to the wrong team.",
    impact: "Delayed technician dispatch",
  },
  {
    id: "zero-visibility",
    icon: "eye",
    title: "Zero Status Transparency",
    description:
      "Residents, students, and employees have no way to know whether their complaint was seen, assigned, or resolved—leading to repeated follow-ups.",
    impact: "Frustrated occupants & admin overload",
  },
  {
    id: "no-insights",
    icon: "layers",
    title: "No Recurring Pattern Data",
    description:
      "Without structured history, managers cannot spot aging water lines, chronic HVAC floors, or SLA bottlenecks across buildings.",
    impact: "Reactive firefighting instead of prevention",
  },
];

export const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    stepNumber: "01",
    title: "Scan & Report",
    description:
      "Occupants scan a room or corridor QR code—or submit from web or mobile—with location pre-filled and optional photo context.",
    detail: "Under 20 seconds to submit",
    icon: "qr",
  },
  {
    stepNumber: "02",
    title: "AI Classifies & Routes",
    description:
      "FixFlow categorizes the trade (plumbing, electrical, IT, HVAC), sets urgency, and routes the ticket directly to the right team.",
    detail: "Zero manual sorting",
    icon: "spark",
  },
  {
    stepNumber: "03",
    title: "Track in Real Time",
    description:
      "Technicians pick up the job with full location details while reporters and managers see live status changes at every step.",
    detail: "Transparent live timeline",
    icon: "clock",
  },
  {
    stepNumber: "04",
    title: "Close & Learn",
    description:
      "Completed repairs are verified with closure notes, feeding resolution-time metrics and recurring hotspot analytics.",
    detail: "Measurable SLA compliance",
    icon: "chart",
  },
];

export const FEATURE_ITEMS: FeatureItem[] = [
  {
    id: "ai-classification",
    badge: "Gemini-Powered Triage",
    title: "AI Complaint Classification",
    description:
      "Turn unstructured resident descriptions into clean, actionable tickets. Automatically detect trade category, urgency level, and likely root asset.",
    highlights: [
      "Trade & department tagging",
      "Urgency detection for safety issues",
      "Duplicate complaint clustering",
    ],
    icon: "spark",
  },
  {
    id: "qr-reporting",
    badge: "Zero-Friction Intake",
    title: "QR Code Location Reporting",
    description:
      "Place unique QR codes in hostel rooms, classrooms, elevators, and office wings so anyone can report an issue without typing complex addresses.",
    highlights: [
      "Auto-populated block, floor & room",
      "Works on any mobile camera",
      "Photo attachment support",
    ],
    icon: "qr",
  },
  {
    id: "real-time-tracking",
    badge: "Live Accountability",
    title: "Real-Time Status Tracking",
    description:
      "Replace endless follow-up messages with an end-to-end timeline showing intake, assignment, in-progress work, and verified completion.",
    highlights: [
      "Step-by-step ticket milestones",
      "Clear technician ownership",
      "Shared web & mobile visibility",
    ],
    icon: "clock",
  },
  {
    id: "analytics",
    badge: "Operational Clarity",
    title: "Facility Analytics & SLAs",
    description:
      "Understand building health at a glance. Track average turnaround time, team workload balance, and recurring faults by block or asset.",
    highlights: [
      "Resolution SLA monitoring",
      "Hotspot & repeat-issue detection",
      "Department performance trends",
    ],
    icon: "chart",
  },
];

export const ROLE_ITEMS: RoleItem[] = [
  {
    id: "reporters",
    role: "Residents, Students & Staff",
    audience: "Issue Reporters",
    summary:
      "Report facility issues effortlessly in seconds and stay informed from submission to resolution without chasing anyone.",
    capabilities: [
      "Scan location QR codes or file via web and mobile",
      "Describe the issue in plain language with photos",
      "Follow real-time progress and verify completed work",
    ],
    icon: "reporter",
  },
  {
    id: "technicians",
    role: "Maintenance Technicians",
    audience: "Field Execution Team",
    summary:
      "Start every shift with a clear, prioritized queue of verified jobs—complete with exact room details and issue context.",
    capabilities: [
      "View prioritized tasks grouped by block and trade",
      "Access exact location tags and problem descriptions",
      "Update job status and closure notes on the move",
    ],
    icon: "technician",
  },
  {
    id: "admins",
    role: "Facility Admins & Wardens",
    audience: "Operations & Management",
    summary:
      "Oversee entire campuses, hostels, apartment societies, or offices from one structured command view.",
    capabilities: [
      "Monitor open backlogs, escalations, and SLA targets",
      "Balance workload across internal and vendor teams",
      "Identify recurring infrastructure faults with analytics",
    ],
    icon: "admin",
  },
];
