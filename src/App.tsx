import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  LayoutDashboard, Building2, Users, UserCheck, ShieldAlert, CalendarClock,
  BarChart3, Bell, Settings, Search, Calendar, ChevronDown, Menu, X,
  Plus, Upload, Download, Phone, MessageSquare, Clock, Filter, ArrowUpDown,
  ChevronLeft, ChevronRight, MoreVertical, Edit3, Trash2, CheckCircle2,
  AlertTriangle, XCircle, PhoneOff, WifiOff, UserPlus, RefreshCw, FileText,
  MapPin, Briefcase, Award, TrendingUp, Sliders, Shield, Mail, ExternalLink,
  Check, AlertCircle, Layers, ArrowRight, Eye, Sparkles, LogOut,
  Trees, Compass, Hexagon, Crown, ChevronsUpDown
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend
} from 'recharts';
import { motion, AnimatePresence } from 'framer-motion';
import readXlsxFile from 'read-excel-file/browser';

// ============================================================================
// 1. TYPES & INTERFACES (MULTI-PROJECT ISOLATED DATA ARCHITECTURE)
// ============================================================================

export type LeadStatus =
  | 'Interested'
  | 'Not Interested'
  | 'New / Not Contacted'
  | 'Not Picked'
  | 'Cannot Reach'
  | 'Busy'
  | 'Next Follow-up'
  | 'Visit Schedule'
  | 'Visit Done'
  | 'Lead Closed';

export type AvailabilityStatus = 'Active' | 'Absent' | 'On Leave' | 'Deactivated';

export type UserRole = 'Admin' | 'Team Leader' | 'Sales Executive';

export type ProjectStatus = 'Active' | 'Pre-Launch' | 'Completed' | 'On Hold';

export type ProjectIconKey = 'trees' | 'compass' | 'hexagon' | 'building';

export type DateRangePreset =
  | 'Today'
  | 'Yesterday'
  | 'This Week'
  | 'Last Week'
  | 'This Month'
  | 'Last Month'
  | 'Last 3 Months'
  | 'Last 6 Months'
  | 'This Year'
  | 'Custom Range';

export interface Project {
  id: string;
  name: string;
  location: string;
  developer: string;
  propertyType: string;
  priceRange: string;
  status: ProjectStatus;
  distributionMode: 'Round Robin' | 'Load Balanced' | 'Manual';
  slaMinutes: number;
  createdAt: string;
  iconKey: ProjectIconKey;
  accentGradient: string;
}

export interface ProjectMembership {
  projectId: string;
  role: UserRole;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  phone: string;
  availability: AvailabilityStatus;
  memberships: ProjectMembership[]; // Per-project role mapping!
  avatarInitials: string;
  targetMonthly: number;
  joinedDate: string;
}

export interface LeadDocument {
  id: string;
  name: string;
  size: string;
  uploadedAt: string;
  type: string;
}

export interface Lead {
  id: string;
  name: string;
  phone: string;
  altPhone?: string;
  email: string;
  projectId: string;
  source: string;
  assignedToId: string | null; // null = Unassigned
  previousAssignedToId?: string | null;
  inactiveAssignmentOwnerId?: string;
  status: LeadStatus;
  dateAdded: string; // ISO string
  assignedAt?: string;
  escalatedAt?: string;
  isEscalated?: boolean;
  isOverdue?: boolean;
  budget?: string;
  requirements?: string;
  notes: string;
  documents: LeadDocument[];
}

export interface LeadActivity {
  id: string;
  leadId: string;
  projectId: string;
  actorName: string;
  type: 'status_change' | 'call' | 'whatsapp' | 'reassignment' | 'followup_scheduled' | 'created' | 'note';
  title: string;
  description: string;
  timestamp: string;
}

export interface FollowUp {
  id: string;
  leadId: string;
  assignedToId: string;
  projectId: string;
  scheduledFor: string; // ISO Date/Time
  type: 'Call Back' | 'Site Visit' | 'Proposal Review' | 'Retry Call';
  notes: string;
  status: 'Pending' | 'Completed';
}

export interface AppNotification {
  id: string;
  projectId: string;
  category: 'Lead Assigned' | 'Lead Overdue' | 'Lead Reassigned' | 'Follow-up Reminder' | 'Team Unavailable' | 'Project Update';
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  relatedLeadId?: string;
}

// ============================================================================
// 2. REALISTIC INITIAL MOCK DATA STORES (STRICTLY SCOPED PER PROJECT)
// ============================================================================

const INITIAL_PROJECTS: Project[] = [];
const INITIAL_TEAM: TeamMember[] = [];
const INITIAL_LEADS: Lead[] = [];
const INITIAL_ACTIVITIES: LeadActivity[] = [];
const INITIAL_FOLLOWUPS: FollowUp[] = [];
const INITIAL_NOTIFICATIONS: AppNotification[] = [];
const PROJECT_WEEKLY_ACTIVITY: Record<string, { day: string; newLeads: number; contacted: number; interested: number }[]> = {};

function leadDuplicateKeys(lead: Pick<Lead, 'phone' | 'email'>): string[] {
  const phoneDigits = lead.phone.replace(/\D/g, '');
  const phone = phoneDigits.length > 10 ? phoneDigits.slice(-10) : phoneDigits;
  const email = lead.email.trim().toLowerCase();
  return [
    ...(phone ? [`phone:${phone}`] : []),
    ...(email ? [`email:${email}`] : []),
  ];
}

function findDuplicateLeadIds(items: Lead[]): Set<string> {
  const parents = items.map((_, index) => index);
  const findRoot = (index: number): number => {
    if (parents[index] !== index) parents[index] = findRoot(parents[index]);
    return parents[index];
  };
  const unite = (left: number, right: number) => {
    const leftRoot = findRoot(left);
    const rightRoot = findRoot(right);
    if (leftRoot !== rightRoot) parents[rightRoot] = leftRoot;
  };
  const firstByKey = new Map<string, number>();
  items.forEach((lead, index) => {
    for (const key of leadDuplicateKeys(lead)) {
      const firstIndex = firstByKey.get(key);
      if (firstIndex === undefined) firstByKey.set(key, index);
      else unite(index, firstIndex);
    }
  });

  const groups = new Map<number, number[]>();
  items.forEach((_, index) => {
    const root = findRoot(index);
    groups.set(root, [...(groups.get(root) || []), index]);
  });
  const duplicates = new Set<string>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((left, right) => {
      const timeDifference = new Date(items[left].dateAdded).getTime() - new Date(items[right].dateAdded).getTime();
      return Number.isNaN(timeDifference) || timeDifference === 0 ? left - right : timeDifference;
    });
    sorted.slice(1).forEach((index) => duplicates.add(items[index].id));
  }
  return duplicates;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field.length === 0) {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      row.push(field);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      field = '';
      if (char === '\r' && text[index + 1] === '\n') index += 1;
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error('The CSV contains an unclosed quoted field.');
  row.push(field);
  if (row.some((cell) => cell.trim())) rows.push(row);
  return rows;
}

function parseLeadRows(
  rows: string[][],
  projectId: string,
  projectLeads: Lead[],
  projectTeam: TeamMember[],
): { leads: Lead[]; duplicateCount: number } {
  if (rows.length < 2) throw new Error('The spreadsheet must include a header row and at least one lead.');
  const headers = rows[0].map((header) => header.trim().toLowerCase().replace(/[^a-z0-9]/g, ''));
  const column = (...names: string[]) => headers.findIndex((header) => names.includes(header));
  const nameColumn = column('name', 'fullname');
  const phoneColumn = column('number', 'phone', 'phonenumber', 'mobile', 'mobilenumber');
  const emailColumn = column('email', 'emailaddress');
  const sourceColumn = column('source', 'leadsource');
  const salespersonColumn = column('salesperson', 'assignedto', 'assignedperson');
  const remarkColumn = column('remark', 'remarks', 'note', 'notes');
  if ([nameColumn, phoneColumn, emailColumn, salespersonColumn].some((index) => index < 0)) {
    throw new Error('Required columns: Name, Number, Email, Sales Person. Source and Remark are optional.');
  }

  const knownKeys = new Set(projectLeads.flatMap(leadDuplicateKeys));
  const imported: Lead[] = [];
  let duplicateCount = 0;
  rows.slice(1).forEach((row, rowIndex) => {
    const value = (index: number) => (index < 0 ? '' : (row[index] || '').trim());
    const name = value(nameColumn);
    const phone = value(phoneColumn);
    const email = value(emailColumn);
    const salesperson = value(salespersonColumn);
    if (!name && !phone && !email && !salesperson) return;
    const lineNumber = rowIndex + 2;
    if (!name || !phone || !email) {
      throw new Error(`Row ${lineNumber}: Name, Number, and Email are required.`);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error(`Row ${lineNumber}: "${email}" is not a valid email address.`);
    }

    let assignedToId: string | null = null;
    if (salesperson) {
      const matches = projectTeam.filter((member) =>
        member.name.trim().toLowerCase() === salesperson.toLowerCase() ||
        member.email.trim().toLowerCase() === salesperson.toLowerCase()
      );
      if (matches.length !== 1) {
        throw new Error(`Row ${lineNumber}: Sales Person "${salesperson}" must match exactly one member in this project.`);
      }
      assignedToId = matches[0].id;
    }

    const lead: Lead = {
      id: `lead-${window.crypto.randomUUID()}`,
      name,
      phone,
      email,
      projectId,
      source: value(sourceColumn) || 'Unspecified',
      assignedToId,
      status: 'New / Not Contacted',
      dateAdded: new Date().toISOString(),
      notes: value(remarkColumn),
      documents: [],
    };
    const keys = leadDuplicateKeys(lead);
    if (keys.some((key) => knownKeys.has(key))) {
      duplicateCount += 1;
      return;
    }
    keys.forEach((key) => knownKeys.add(key));
    imported.push(lead);
  });

  if (!imported.length && !duplicateCount) {
    throw new Error('No valid lead rows were found in the CSV.');
  }
  return { leads: imported, duplicateCount };
}

const STATUS_STYLES: Record<LeadStatus, { bg: string; text: string; border: string; dot: string; hex: string }> = {
  'Interested': {
    bg: 'bg-emerald-500/10',
    text: 'text-emerald-400',
    border: 'border-emerald-500/25',
    dot: 'bg-emerald-400',
    hex: '#10B981',
  },
  'New / Not Contacted': {
    bg: 'bg-sky-500/10',
    text: 'text-sky-400',
    border: 'border-sky-500/25',
    dot: 'bg-sky-400',
    hex: '#00C8FF',
  },
  'Not Picked': {
    bg: 'bg-amber-500/10',
    text: 'text-amber-400',
    border: 'border-amber-500/25',
    dot: 'bg-amber-400',
    hex: '#F59E0B',
  },
  'Cannot Reach': {
    bg: 'bg-purple-500/10',
    text: 'text-purple-400',
    border: 'border-purple-500/25',
    dot: 'bg-purple-400',
    hex: '#A855F7',
  },
  'Not Interested': {
    bg: 'bg-rose-500/10',
    text: 'text-rose-400',
    border: 'border-rose-500/25',
    dot: 'bg-rose-400',
    hex: '#F43F5E',
  },
  'Busy': {
    bg: 'bg-amber-500/10',
    text: 'text-amber-400',
    border: 'border-amber-500/25',
    dot: 'bg-amber-400',
    hex: '#F59E0B',
  },
  'Next Follow-up': {
    bg: 'bg-blue-500/10',
    text: 'text-blue-400',
    border: 'border-blue-500/25',
    dot: 'bg-blue-400',
    hex: '#3B82F6',
  },
  'Visit Schedule': {
    bg: 'bg-indigo-500/10',
    text: 'text-indigo-400',
    border: 'border-indigo-500/25',
    dot: 'bg-indigo-400',
    hex: '#6366F1',
  },
  'Visit Done': {
    bg: 'bg-cyan-500/10',
    text: 'text-cyan-400',
    border: 'border-cyan-500/25',
    dot: 'bg-cyan-400',
    hex: '#06B6D4',
  },
  'Lead Closed': {
    bg: 'bg-slate-500/10',
    text: 'text-slate-400',
    border: 'border-slate-500/25',
    dot: 'bg-slate-400',
    hex: '#64748B',
  },
};

const AVAILABILITY_STYLES: Record<AvailabilityStatus, { bg: string; text: string; border: string }> = {
  'Active': { bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/25' },
  'Absent': { bg: 'bg-rose-500/10', text: 'text-rose-400', border: 'border-rose-500/25' },
  'On Leave': { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/25' },
  'Deactivated': { bg: 'bg-slate-500/10', text: 'text-slate-400', border: 'border-slate-500/25' },
};

const ProjectEmblem: React.FC<{ iconKey: ProjectIconKey; gradient: string; size?: 'sm' | 'md' | 'lg' }> = ({
  iconKey,
  gradient,
  size = 'md',
}) => {
  const dims = size === 'sm' ? 'w-7 h-7 rounded-lg' : size === 'lg' ? 'w-11 h-11 rounded-xl' : 'w-9 h-9 rounded-xl';
  const iconDims = size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-5 h-5' : 'w-4 h-4';

  const renderIcon = () => {
    switch (iconKey) {
      case 'trees':
        return <Trees className={`${iconDims} text-white`} />;
      case 'compass':
        return <Compass className={`${iconDims} text-white`} />;
      case 'hexagon':
        return <Hexagon className={`${iconDims} text-white`} />;
      default:
        return <Building2 className={`${iconDims} text-white`} />;
    }
  };

  return (
    <div className={`${dims} bg-gradient-to-br maztro-project-emblem ${gradient} flex items-center justify-center shrink-0 shadow-md`}>
      {renderIcon()}
    </div>
  );
};

const StatusBadge: React.FC<{ status: LeadStatus }> = ({ status }) => {
  const style = STATUS_STYLES[status] || STATUS_STYLES['New / Not Contacted'];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${style.bg} ${style.text} ${style.border}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
      {status}
    </span>
  );
};

const AvailabilityBadge: React.FC<{ status: AvailabilityStatus }> = ({ status }) => {
  const style = AVAILABILITY_STYLES[status] || AVAILABILITY_STYLES['Active'];
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium border ${style.bg} ${style.text} ${style.border}`}
    >
      {status}
    </span>
  );
};

const SALES_EXECUTIVE_STATUSES: LeadStatus[] = [
  'Interested',
  'Not Interested',
  'Busy',
  'Not Picked',
  'Next Follow-up',
  'Visit Schedule',
  'Visit Done',
  'Lead Closed',
];
const ALL_LEAD_STATUSES: LeadStatus[] = [
  'Interested',
  'Not Interested',
  'New / Not Contacted',
  'Not Picked',
  'Cannot Reach',
  'Busy',
  'Next Follow-up',
  'Visit Schedule',
  'Visit Done',
  'Lead Closed',
];
const STATUSES_REQUIRING_NEXT_CALL: LeadStatus[] = [
  'Interested',
  'Busy',
  'Not Picked',
  'Next Follow-up',
  'Visit Schedule',
];
const STATUSES_WITHOUT_FOLLOW_UP: LeadStatus[] = [
  'Not Interested',
  'Visit Done',
  'Lead Closed',
];

function formatDateTime(isoStr: string): string {
  try {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return isoStr;
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoStr;
  }
}

function formatDateOnly(isoStr: string): string {
  try {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return isoStr;
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return isoStr;
  }
}

function filterByDatePreset(
  dateIso: string,
  preset: DateRangePreset,
  customStart: string,
  customEnd: string
): boolean {
  const target = new Date(dateIso).getTime();
  if (Number.isNaN(target)) return false;

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrowStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const thisWeekStart = new Date(todayStart);
  thisWeekStart.setDate(todayStart.getDate() - ((todayStart.getDay() + 6) % 7));
  const lastWeekStart = new Date(thisWeekStart);
  lastWeekStart.setDate(thisWeekStart.getDate() - 7);
  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const dayMs = 24 * 60 * 60 * 1000;

  switch (preset) {
    case 'Today':
      return target >= todayStart.getTime() && target < tomorrowStart.getTime();
    case 'Yesterday':
      return target >= todayStart.getTime() - dayMs && target < todayStart.getTime();
    case 'This Week':
      return target >= thisWeekStart.getTime() && target < tomorrowStart.getTime();
    case 'Last Week':
      return target >= lastWeekStart.getTime() && target < thisWeekStart.getTime();
    case 'This Month':
      return target >= thisMonthStart.getTime() && target < tomorrowStart.getTime();
    case 'Last Month':
      return target >= lastMonthStart.getTime() && target < thisMonthStart.getTime();
    case 'Last 3 Months':
      return target >= todayStart.getTime() - 90 * dayMs && target < tomorrowStart.getTime();
    case 'Last 6 Months':
      return target >= todayStart.getTime() - 180 * dayMs && target < tomorrowStart.getTime();
    case 'This Year':
      return target >= new Date(now.getFullYear(), 0, 1).getTime() && target < tomorrowStart.getTime();
    case 'Custom Range': {
      const start = customStart ? new Date(`${customStart}T00:00:00`).getTime() : 0;
      const end = customEnd ? new Date(`${customEnd}T23:59:59`).getTime() : Infinity;
      return target >= start && target <= end;
    }
    default:
      return true;
  }
}

function toLocalDateInputValue(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function isPendingFollowUpOverdue(followUp: FollowUp, now: number): boolean {
  const scheduledAt = Date.parse(followUp.scheduledFor);
  return followUp.status === 'Pending' && Number.isFinite(scheduledAt) && scheduledAt <= now;
}

function isPendingFollowUpUpcoming(followUp: FollowUp, now: number): boolean {
  const scheduledAt = Date.parse(followUp.scheduledFor);
  return followUp.status === 'Pending' && Number.isFinite(scheduledAt) && scheduledAt > now;
}

const DateRangeFilterControl: React.FC<{
  value: DateRangePreset;
  onChange: (preset: DateRangePreset) => void;
  customStart: string;
  customEnd: string;
  onCustomChange: (start: string, end: string) => void;
}> = ({ value, onChange, customStart, customEnd, onCustomChange }) => {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const [year, month] = customStart.split('-').map(Number);
    return year && month ? new Date(year, month - 1, 1) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  });
  const [draftStart, setDraftStart] = useState('');
  const [choosingEnd, setChoosingEnd] = useState(false);
  const calendarButtonRef = useRef<HTMLButtonElement>(null);
  const [calendarPosition, setCalendarPosition] = useState<{ top: number; left: number } | null>(null);
  useEffect(() => {
    if (!calendarOpen) return;
    const updatePosition = () => {
      const button = calendarButtonRef.current;
      if (!button) return;
      const bounds = button.getBoundingClientRect();
      const width = 288;
      const height = 400;
      const margin = 8;
      const left = Math.max(margin, Math.min(bounds.left, window.innerWidth - width - margin));
      const below = bounds.bottom + margin;
      const top = below + height <= window.innerHeight - margin
        ? below
        : Math.max(margin, bounds.top - height - margin);
      setCalendarPosition({ top, left });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [calendarOpen]);
  const presets: DateRangePreset[] = [
    'Today',
    'Yesterday',
    'This Week',
    'Last Week',
    'This Month',
    'Last Month',
    'Last 3 Months',
    'Last 6 Months',
    'This Year',
    'Custom Range',
  ];
  const firstDayOfMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
  const leadingDays = (firstDayOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate();
  const calendarDays: Array<number | null> = [
    ...Array.from({ length: leadingDays }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  const formatDateLabel = (value: string) => {
    if (!value) return 'Choose dates';
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };
  const openCalendar = () => {
    const [year, month] = customStart.split('-').map(Number);
    setCalendarMonth(year && month
      ? new Date(year, month - 1, 1)
      : new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    setDraftStart('');
    setChoosingEnd(false);
    setCalendarOpen(true);
  };
  const handleDateSelect = (date: string) => {
    if (!choosingEnd) {
      setDraftStart(date);
      setChoosingEnd(true);
      return;
    }

    const [start, end] = date < draftStart ? [date, draftStart] : [draftStart, date];
    onCustomChange(start, end);
    setCalendarOpen(false);
    setChoosingEnd(false);
    setDraftStart('');
  };

  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-1.5 bg-[#111827] border border-[#1E293B] rounded-lg px-2.5 py-1.5">
        <Calendar className="w-3.5 h-3.5 text-[#00C8FF]" />
        <select
          value={value}
          onChange={(e) => {
            const preset = e.target.value as DateRangePreset;
            onChange(preset);
            if (preset === 'Custom Range') openCalendar();
            else setCalendarOpen(false);
          }}
          className="bg-transparent text-xs text-white font-medium focus:outline-none cursor-pointer"
        >
          {presets.map((p) => (
            <option key={p} value={p} className="bg-[#0B1020] text-white">
              {p}
            </option>
          ))}
        </select>
      </div>
      {value === 'Custom Range' && (
        <>
          <button
            ref={calendarButtonRef}
            type="button"
            onClick={() => calendarOpen ? setCalendarOpen(false) : openCalendar()}
            aria-label="Choose custom date range"
            aria-expanded={calendarOpen}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#111827] px-2.5 py-1.5 text-[11px] text-white hover:bg-[#1E293B]"
          >
            <Calendar className="h-3.5 w-3.5 text-[#00C8FF]" />
            <span>{formatDateLabel(customStart)} – {formatDateLabel(customEnd)}</span>
          </button>
          {calendarOpen && calendarPosition && createPortal(
            <div
              role="dialog"
              aria-label="Choose custom date range"
              onKeyDown={(event) => {
                if (event.key === 'Escape') setCalendarOpen(false);
              }}
              style={{ top: calendarPosition.top, left: calendarPosition.left }}
              className="fixed z-[100] max-h-[calc(100vh-1rem)] w-72 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border border-[#1E293B] bg-[#111827] p-3 shadow-2xl"
            >
              <div className="mb-3 flex items-center justify-between">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1))}
                  className="rounded-md p-1.5 text-[#94A3B8] hover:bg-[#1E293B] hover:text-white"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <div className="text-sm font-medium text-white">
                  {calendarMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
                </div>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1))}
                  className="rounded-md p-1.5 text-[#94A3B8] hover:bg-[#1E293B] hover:text-white"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-[#64748B]">
                {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((day) => (
                  <div key={day} className="py-1">{day}</div>
                ))}
                {calendarDays.map((day, index) => {
                  if (day === null) return <div key={`empty-${index}`} />;
                  const date = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day);
                  const dateKey = toLocalDateInputValue(date);
                  const inSelectedRange = Boolean(customStart && customEnd && dateKey >= customStart && dateKey <= customEnd);
                  const selected = dateKey === customStart || dateKey === customEnd || dateKey === draftStart;
                  return (
                    <button
                      key={dateKey}
                      type="button"
                      aria-label={date.toLocaleDateString(undefined, {
                        weekday: 'long',
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                      aria-pressed={selected}
                      onClick={() => handleDateSelect(dateKey)}
                      className={`h-8 rounded-md text-xs transition-colors ${
                        selected
                          ? 'bg-[#2563EB] font-semibold text-white'
                          : inSelectedRange
                            ? 'bg-[#2563EB]/20 text-blue-200'
                            : 'text-[#CBD5E1] hover:bg-[#1E293B] hover:text-white'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[#1E293B] pt-2">
                <span className="text-[10px] text-[#94A3B8]">
                  {choosingEnd ? 'Choose an end date' : 'Choose a start date'}
                </span>
                <button
                  type="button"
                  onClick={() => setCalendarOpen(false)}
                  className="rounded-md px-2 py-1 text-[10px] text-[#CBD5E1] hover:bg-[#1E293B]"
                >
                  Close
                </button>
              </div>
            </div>,
            document.body
          )}
        </>
      )}
    </div>
  );
};

interface CrmState {
  projects: Project[];
  team: TeamMember[];
  leads: Lead[];
  activities: LeadActivity[];
  followUps: FollowUp[];
  notifications: AppNotification[];
}

interface MetaFormMapping {
  formId: string;
  projectId: string;
}

interface MetaIntegrationForm {
  appId: string;
  appSecret: string;
  pageId: string;
  pageAccessToken: string;
  webhookVerifyToken: string;
  formMappings: MetaFormMapping[];
}

interface MetaIntegrationResponse {
  appId: string;
  pageId: string;
  formMappings: MetaFormMapping[];
  secrets: {
    appSecretConfigured: boolean;
    pageAccessTokenConfigured: boolean;
    webhookVerifyTokenConfigured: boolean;
  };
}

function mergeItems<T extends { id: string }>(base: T[], submitted: T[], latest: T[]): T[] {
  const baseById = new Map(base.map((item) => [item.id, item]));
  const submittedById = new Map(submitted.map((item) => [item.id, item]));
  const latestById = new Map(latest.map((item) => [item.id, item]));
  const merged: T[] = [];

  for (const item of submitted) {
    if (!baseById.has(item.id)) {
      merged.push(latestById.get(item.id) ?? item);
    } else if (JSON.stringify(item) !== JSON.stringify(baseById.get(item.id))) {
      merged.push(item);
    } else {
      const latestItem = latestById.get(item.id);
      if (latestItem) merged.push(latestItem);
    }
  }

  for (const item of latest) {
    if (!baseById.has(item.id) && !submittedById.has(item.id)) merged.push(item);
  }
  return merged;
}

function mergeCrmState(base: CrmState, submitted: CrmState, latest: CrmState): CrmState {
  return {
    projects: mergeItems(base.projects, submitted.projects, latest.projects),
    team: mergeItems(base.team, submitted.team, latest.team),
    leads: mergeItems(base.leads, submitted.leads, latest.leads),
    activities: mergeItems(base.activities, submitted.activities, latest.activities),
    followUps: mergeItems(base.followUps, submitted.followUps, latest.followUps),
    notifications: mergeItems(base.notifications, submitted.notifications, latest.notifications),
  };
}

const EMPTY_PROJECT: Project = {
  id: '',
  name: 'Your first project',
  location: '',
  developer: '',
  propertyType: '',
  priceRange: '',
  status: 'Pre-Launch',
  distributionMode: 'Round Robin',
  slaMinutes: 30,
  createdAt: '',
  iconKey: 'building',
  accentGradient: 'from-[#2563EB] to-[#00C8FF]',
};

const EMPTY_TEAM_MEMBER: TeamMember = {
  id: '',
  name: 'Workspace Admin',
  email: '',
  phone: '',
  availability: 'Active',
  memberships: [],
  avatarInitials: 'WA',
  targetMonthly: 0,
  joinedDate: '',
};

interface AdminProfileInput {
  name: string;
  email: string;
  phone: string;
  password: string;
}

const FirstProjectSetup: React.FC<{
  error: string | null;
  onContinue: (profile: AdminProfileInput) => void;
}> = ({ error, onContinue }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  return (
    <main className="maztro-auth-page min-h-screen bg-[#080B12] text-white flex items-center justify-center p-5">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (password !== confirmPassword) {
            setFormError('Passwords do not match.');
            return;
          }
          onContinue({ name: name.trim(), email: email.trim(), phone: phone.trim(), password });
        }}
        className="w-full max-w-lg rounded-2xl border border-[#1E293B] bg-[#111827] p-7 shadow-2xl space-y-5"
      >
        <div>
          <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#2563EB]/15 text-[#00C8FF]">
            <Building2 className="h-5 w-5" />
          </div>
          <h1 className="text-2xl font-semibold">Set up your CRM</h1>
          <p className="mt-2 text-sm text-[#94A3B8]">
            Your workspace is empty. Add your admin details, then create your first project.
          </p>
        </div>

        {error || formError ? (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error || formError}
          </div>
        ) : null}

        <div className="space-y-3">
          <label className="block text-xs text-[#94A3B8]">
            Admin name
            <input
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2.5 text-sm text-white"
              placeholder="Your name"
            />
          </label>
          <label className="block text-xs text-[#94A3B8]">
            Email
            <input
              required
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2.5 text-sm text-white"
              placeholder="you@company.com"
            />
          </label>
          <label className="block text-xs text-[#94A3B8]">
            Phone
            <input
              required
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2.5 text-sm text-white"
              placeholder="Phone number"
            />
          </label>
          <label className="block text-xs text-[#94A3B8]">
            Password (at least 12 characters)
            <input
              required
              type="password"
              minLength={12}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2.5 text-sm text-white"
            />
          </label>
          <label className="block text-xs text-[#94A3B8]">
            Confirm password
            <input
              required
              type="password"
              minLength={12}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2.5 text-sm text-white"
            />
          </label>
        </div>

        <button
          type="submit"
          className="w-full rounded-lg bg-[#2563EB] px-4 py-3 text-sm font-medium text-white hover:bg-[#3B82F6]"
        >
          Create admin account
        </button>
      </form>
    </main>
  );
};

const LoginScreen: React.FC<{
  error: string | null;
  onLogin: (email: string, password: string) => void;
}> = ({ error, onLogin }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  return (
    <main className="maztro-auth-page min-h-screen bg-[#080B12] text-white flex items-center justify-center p-5">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onLogin(email.trim(), password);
        }}
        className="w-full max-w-md rounded-2xl border border-[#1E293B] bg-[#111827] p-7 shadow-2xl space-y-5"
      >
        <div>
          <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#2563EB]/15 text-[#00C8FF]">
            <Shield className="h-5 w-5" />
          </div>
          <h1 className="text-2xl font-semibold">Sign in to Maztro CRM</h1>
          <p className="mt-2 text-sm text-[#94A3B8]">Use your invited work email and password.</p>
        </div>
        {error && <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</p>}
        <label className="block text-xs text-[#94A3B8]">
          Work email
          <input
            required
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2.5 text-sm text-white"
          />
        </label>
        <label className="block text-xs text-[#94A3B8]">
          Password
          <input
            required
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2.5 text-sm text-white"
          />
        </label>
        <button type="submit" className="w-full rounded-lg bg-[#2563EB] px-4 py-3 text-sm font-medium text-white hover:bg-[#3B82F6]">
          Sign in
        </button>
      </form>
    </main>
  );
};

const InviteAcceptanceScreen: React.FC<{
  token: string;
  error: string | null;
  onAccept: (token: string, password: string) => void;
}> = ({ token, error, onAccept }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/auth/invitation?token=${encodeURIComponent(token)}`)
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Invitation is invalid or expired.');
        if (!cancelled) setEmail(result.email);
      })
      .catch((requestError: unknown) => {
        if (!cancelled) setFormError(requestError instanceof Error ? requestError.message : 'Could not verify invitation.');
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <main className="maztro-auth-page min-h-screen bg-[#080B12] text-white flex items-center justify-center p-5">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (password !== confirmPassword) {
            setFormError('Passwords do not match.');
            return;
          }
          onAccept(token, password);
        }}
        className="w-full max-w-md rounded-2xl border border-[#1E293B] bg-[#111827] p-7 shadow-2xl space-y-5"
      >
        <div>
          <h1 className="text-2xl font-semibold">Accept your invitation</h1>
          <p className="mt-2 text-sm text-[#94A3B8]">Set a password to access your assigned project.</p>
        </div>
        {error || formError ? <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error || formError}</p> : null}
        <label className="block text-xs text-[#94A3B8]">
          Invited email
          <input readOnly value={email} className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2.5 text-sm text-white" />
        </label>
        <label className="block text-xs text-[#94A3B8]">
          Password (at least 12 characters)
          <input required type="password" minLength={12} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2.5 text-sm text-white" />
        </label>
        <label className="block text-xs text-[#94A3B8]">
          Confirm password
          <input required type="password" minLength={12} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2.5 text-sm text-white" />
        </label>
        <button disabled={!email} type="submit" className="w-full rounded-lg bg-[#2563EB] px-4 py-3 text-sm font-medium text-white hover:bg-[#3B82F6] disabled:opacity-50">
          Set password and continue
        </button>
      </form>
    </main>
  );
};

const FirstWorkspaceScreen: React.FC<{
  databaseReady: boolean;
  databaseError: string | null;
  onRetry: () => void;
  onCreateProject: () => void;
}> = ({ databaseReady, databaseError, onRetry, onCreateProject }) => (
  <main className="maztro-auth-page min-h-screen bg-[#080B12] text-white flex items-center justify-center p-5">
    <div className="w-full max-w-lg rounded-2xl border border-[#1E293B] bg-[#111827] p-7 shadow-2xl">
      <Building2 className="mb-4 h-10 w-10 text-[#00C8FF]" />
      <h1 className="text-2xl font-semibold">Create your first project</h1>
      <p className="mt-2 text-sm text-[#94A3B8]">Your CRM is empty. Add a project, then invite your team and register leads.</p>
      {databaseError ? (
        <p className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          Database connection failed: {databaseError}
          <button type="button" onClick={onRetry} className="ml-2 underline">Retry</button>
        </p>
      ) : !databaseReady ? (
        <p className="mt-4 text-xs text-[#00C8FF]">Connecting to the SQLite database…</p>
      ) : null}
      <button type="button" disabled={!databaseReady} onClick={onCreateProject} className="mt-6 w-full rounded-lg bg-[#2563EB] px-4 py-3 text-sm font-medium text-white hover:bg-[#3B82F6] disabled:opacity-50">
        Create project
      </button>
    </div>
  </main>
);

// ============================================================================
// 5. MAIN APPLICATION COMPONENT (MULTI-PROJECT WORKSPACE ARCHITECTURE)
// ============================================================================

export default function App() {
  type AuthView = 'loading' | 'setup' | 'login' | 'invite' | 'authenticated';
  type OverviewDetail = 'projects' | 'leads' | 'team' | 'unassigned' | 'overdue' | 'closed' | 'pending-followups';
  type ProjectKpiDetail =
    | 'total'
    | 'interested'
    | 'not-interested'
    | 'new'
    | 'not-picked'
    | 'cannot-reach'
    | 'overdue'
    | 'pending-followups'
    | 'unassigned';
  // Navigation & Layout State
  type NavRoute =
    | 'dashboard'
    | 'projects'
    | 'crm-team'
    | 'my-leads'
    | 'team'
    | 'tl-workspace'
    | 'followups'
    | 'reports'
    | 'notifications'
    | 'settings';

  const [activeRoute, setActiveRoute] = useState<NavRoute>('projects');
  const [projectKpiDetail, setProjectKpiDetail] = useState<ProjectKpiDetail | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Instagram-Style Multi-Project Switcher Popover State
  const [switcherOpen, setSwitcherOpen] = useState(false);

  // Logged-In User Account (Single Login Across All Authorized Projects)
  const [currentUserId, setCurrentUserId] = useState('');
  const [authView, setAuthView] = useState<AuthView>('loading');
  const [authError, setAuthError] = useState<string | null>(null);
  const [invitationToken] = useState(() => new URLSearchParams(window.location.search).get('invite') || '');

  // Active Project Workspace Context (Zero Cross-Project Leakage)
  const [activeProjectId, setActiveProjectId] = useState('');

  // Global Search & Date Filtering
  const [globalSearch, setGlobalSearch] = useState('');
  const [overviewProjectFilter, setOverviewProjectFilter] = useState('ALL');
  const [overviewMemberFilter, setOverviewMemberFilter] = useState('ALL');
  const [myLeadStatusFilter, setMyLeadStatusFilter] = useState<LeadStatus | 'ALL'>('ALL');
  const [myLeadSourceFilter, setMyLeadSourceFilter] = useState('ALL');
  const [overviewDetail, setOverviewDetail] = useState<OverviewDetail | null>(null);
  const [teamStatusFilter, setTeamStatusFilter] = useState<'Active' | 'Inactive'>('Active');
  const [datePreset, setDatePreset] = useState<DateRangePreset>('This Year');
  const [customStartDate, setCustomStartDate] = useState(() => {
    const now = new Date();
    return toLocalDateInputValue(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [customEndDate, setCustomEndDate] = useState(() => toLocalDateInputValue(new Date()));

  // Core CRM data is loaded only from SQLite; there is no browser or demo seed fallback.
  const [projects, setProjects] = useState<Project[]>(INITIAL_PROJECTS);
  const [team, setTeam] = useState<TeamMember[]>(INITIAL_TEAM);
  const [leads, setLeads] = useState<Lead[]>(INITIAL_LEADS);
  const [activities, setActivities] = useState<LeadActivity[]>(INITIAL_ACTIVITIES);
  const [followUps, setFollowUps] = useState<FollowUp[]>(INITIAL_FOLLOWUPS);
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const [notifications, setNotifications] = useState<AppNotification[]>(INITIAL_NOTIFICATIONS);
  const [databaseReady, setDatabaseReady] = useState(false);
  const [databaseError, setDatabaseError] = useState<string | null>(null);
  const [databaseRetry, setDatabaseRetry] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const clientId = useRef(window.crypto.randomUUID());
  const saveQueue = useRef(Promise.resolve());
  const baseStateRef = useRef<CrmState | null>(null);
  const revisionRef = useRef(0);
  const currentStateRef = useRef<CrmState>({
    projects,
    team,
    leads,
    activities,
    followUps,
    notifications,
  });
  const applyServerStateRef = useRef<(state: CrmState, revision: number) => void>(() => undefined);
  const currentState: CrmState = { projects, team, leads, activities, followUps, notifications };
  currentStateRef.current = currentState;
  applyServerStateRef.current = (state, revision) => {
    if (!Number.isSafeInteger(revision) || revision <= revisionRef.current) return;
    const baseState = baseStateRef.current ?? state;
    const merged = mergeCrmState(baseState, currentStateRef.current, state);
    baseStateRef.current = state;
    revisionRef.current = revision;
    currentStateRef.current = merged;
    setProjects(merged.projects);
    setTeam(merged.team);
    setLeads(merged.leads);
    setActivities(merged.activities);
    setFollowUps(merged.followUps);
    setNotifications(merged.notifications);
  };

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/session')
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || `Authentication request failed (${response.status}).`);
        if (cancelled) return;
        if (invitationToken) {
          setAuthView('invite');
        } else if (result.authenticated) {
          setCurrentUserId(result.user.id);
          setActiveProjectId('');
          setActiveRoute('projects');
          setAuthView('authenticated');
        } else {
          setAuthView(result.setupRequired ? 'setup' : 'login');
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setAuthError(error instanceof Error ? error.message : 'Could not connect to authentication service.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [invitationToken]);

  useEffect(() => {
    if (!currentUserId) {
      setDatabaseReady(false);
      return;
    }
    let cancelled = false;
    const initializeDatabase = async () => {
      setDatabaseError(null);
      setDatabaseReady(false);
      try {
        const response = await fetch('/api/state');
        if (response.status === 401) {
          setCurrentUserId('');
          setAuthView('login');
          throw new Error('Your session expired. Please sign in again.');
        }
        if (!response.ok) throw new Error(`Database request failed (${response.status}).`);
        const result = (await response.json()) as { data: CrmState; revision: number };
        if (cancelled) return;
        const state = result.data;
        if (!cancelled) {
          baseStateRef.current = state;
          revisionRef.current = result.revision;
          currentStateRef.current = state;
          setProjects(state.projects);
          setTeam(state.team);
          setLeads(state.leads);
          setActivities(state.activities);
          setFollowUps(state.followUps);
          setNotifications(state.notifications);
          setDatabaseReady(true);
        }
      } catch (error) {
        if (!cancelled) {
          setDatabaseError(error instanceof Error ? error.message : 'Could not connect to the database.');
        }
      }
    };

    void initializeDatabase();
    return () => {
      cancelled = true;
    };
  }, [databaseRetry, currentUserId]);

  useEffect(() => {
    if (!databaseReady) return;
    const events = new EventSource(`/api/events?clientId=${encodeURIComponent(clientId.current)}`);
    events.onopen = () => setRealtimeConnected(true);
    events.onmessage = (event) => {
      try {
        const result = JSON.parse(event.data) as { data: CrmState; revision: number };
        applyServerStateRef.current(result.data, result.revision);
      } catch (error) {
        setDatabaseError(error instanceof Error ? `Live update failed: ${error.message}` : 'Live update could not be applied.');
      }
    };
    events.onerror = () => setRealtimeConnected(false);
    return () => events.close();
  }, [databaseReady]);

  useEffect(() => {
    if (!databaseReady) return;
    const baseState = baseStateRef.current;
    if (!baseState) return;
    const state: CrmState = { projects, team, leads, activities, followUps, notifications };
    saveQueue.current = saveQueue.current
      .catch(() => undefined)
      .then(async () => {
        const response = await fetch('/api/state', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Id': clientId.current,
          },
          body: JSON.stringify({ data: state, baseState }),
        });
        if (!response.ok) {
          const result = (await response.json()) as { error?: string };
          throw new Error(result.error || `CRM save failed (${response.status}).`);
        }
        const result = (await response.json()) as { data: CrmState; revision: number };
        applyServerStateRef.current(result.data, result.revision);
        setDatabaseError(null);
      })
      .catch((error: unknown) => {
        setDatabaseReady(false);
        setDatabaseError(error instanceof Error ? error.message : 'Could not save changes to the database.');
      });
  }, [databaseReady, projects, team, leads, activities, followUps, notifications]);

  // Active Context Selections & Modals
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [updateModalLeadId, setUpdateModalLeadId] = useState<string | null>(null);
  const [reassignModalLeadId, setReassignModalLeadId] = useState<string | null>(null);
  const [addLeadModalOpen, setAddLeadModalOpen] = useState(false);
  const [importLeadModalOpen, setImportLeadModalOpen] = useState(false);
  const [projectModalState, setProjectModalState] = useState<{ mode: 'create' | 'edit'; project?: Project } | null>(null);
  const [deleteProjectConfirm, setDeleteProjectConfirm] = useState<Project | null>(null);
  const [removeMemberConfirm, setRemoveMemberConfirm] = useState<TeamMember | null>(null);
  const [deleteTeamMemberConfirm, setDeleteTeamMemberConfirm] = useState<TeamMember | null>(null);
  const [deleteTeamMemberError, setDeleteTeamMemberError] = useState<string | null>(null);
  const [deletingTeamMember, setDeletingTeamMember] = useState(false);
  const [memberStatusUpdating, setMemberStatusUpdating] = useState<string | null>(null);
  const [memberStatusError, setMemberStatusError] = useState<string | null>(null);
  const [existingTeamMemberModalOpen, setExistingTeamMemberModalOpen] = useState(false);
  const [crmInviteModalOpen, setCrmInviteModalOpen] = useState(false);
  const [memberModalState, setMemberModalState] = useState<{ mode: 'add' | 'edit'; member?: TeamMember } | null>(null);
  const [resetPasswordMember, setResetPasswordMember] = useState<TeamMember | null>(null);
  const [pendingInvite, setPendingInvite] = useState<{ email: string; url: string; emailSent: boolean; emailError?: string; copyError?: string } | null>(null);

  // Escalation SLA Config State (Per-Project Synced)
  const [autoEscalateOnAbsent, setAutoEscalateOnAbsent] = useState<boolean>(true);
  const [escalationTargetRole, setEscalationTargetRole] = useState<'Team Leader' | 'Round Robin Pool'>('Team Leader');

  // Toast Feedback Banner
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const updateTeamMemberStatus = async (member: TeamMember, status: 'Active' | 'Inactive') => {
    setMemberStatusError(null);
    setMemberStatusUpdating(member.id);
    try {
      const response = await fetch(
        `/api/admin/team-members/${encodeURIComponent(member.id)}/availability`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Id': clientId.current,
          },
          body: JSON.stringify({ status }),
        }
      );
      const result = await response.json() as {
        data?: CrmState;
        revision?: number;
        error?: string;
        restoredLeads?: number;
      };
      if (!response.ok) {
        throw new Error(result.error || `Could not update member status (${response.status}).`);
      }
      if (!result.data || typeof result.revision !== 'number' || !Number.isSafeInteger(result.revision) ||
        typeof result.restoredLeads !== 'number' || !Number.isSafeInteger(result.restoredLeads)) {
        throw new Error('The server returned an invalid response while updating member status.');
      }
      applyServerStateRef.current(result.data, result.revision);
      setDatabaseError(null);
      const restoredMessage = result.restoredLeads > 0 ? ` · ${result.restoredLeads} leads restored` : '';
      triggerToast(`${member.name} marked ${status.toLowerCase()}${restoredMessage}`);
    } catch (error) {
      setMemberStatusError(error instanceof Error ? error.message : 'Could not update member status.');
    } finally {
      setMemberStatusUpdating(null);
    }
  };

  const handleCardPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!(event.target instanceof Element)) return;
    const card = event.target.closest<HTMLElement>(
      '.maztro-glow-card, .maztro-panel, .maztro-stat-card, div[class*="bg-[#111827]"][class*="rounded-xl"], div[class*="bg-[#0B1020]"][class*="rounded-xl"]'
    );
    if (!card || !event.currentTarget.contains(card)) return;
    const bounds = card.getBoundingClientRect();
    card.style.setProperty('--glow-x', `${event.clientX - bounds.left}px`);
    card.style.setProperty('--glow-y', `${event.clientY - bounds.top}px`);
  };

  const handleBootstrap = async (profile: AdminProfileInput) => {
    setAuthError(null);
    try {
      const response = await fetch('/api/auth/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Could not create admin account (${response.status}).`);
      setCurrentUserId(result.user.id);
      setAuthView('authenticated');
      window.history.replaceState(null, '', '/');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Could not create the admin account.');
    }
  };

  const handleLogin = async (email: string, password: string) => {
    setAuthError(null);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Sign in failed (${response.status}).`);
      setCurrentUserId(result.user.id);
      setActiveProjectId('');
      setActiveRoute('projects');
      setAuthView('authenticated');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Could not sign in.');
    }
  };

  const handleAcceptInvitation = async (token: string, password: string) => {
    setAuthError(null);
    try {
      const response = await fetch('/api/auth/accept-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Could not accept invitation (${response.status}).`);
      setCurrentUserId(result.user.id);
      setActiveProjectId('');
      setActiveRoute('projects');
      setAuthView('authenticated');
      window.history.replaceState(null, '', '/');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Could not accept invitation.');
    }
  };

  const handleLogout = async () => {
    const response = await fetch('/api/auth/logout', { method: 'POST' });
    if (!response.ok) throw new Error(`Sign out failed (${response.status}).`);
    setCurrentUserId('');
    setActiveProjectId('');
    setActiveRoute('projects');
    setOverviewProjectFilter('ALL');
    setOverviewMemberFilter('ALL');
    setOverviewDetail(null);
    setTeamStatusFilter('Active');
    setAuthView('login');
    setDatabaseReady(false);
    setRealtimeConnected(false);
    baseStateRef.current = null;
    setProjects([]);
    setTeam([]);
    setLeads([]);
    setActivities([]);
    setFollowUps([]);
    setNotifications([]);
  };

  // Current Logged-In User Object
  const currentUser = useMemo(
    () => team.find((m) => m.id === currentUserId) || team[0] || EMPTY_TEAM_MEMBER,
    [team, currentUserId]
  );
  const isCrmAdmin = currentUser.memberships.some((membership) => membership.role === 'Admin');
  const isSalesExecutiveOnly = currentUser.memberships.length > 0 &&
    currentUser.memberships.every((membership) => membership.role === 'Sales Executive');

  // Projects the Logged-In User Is Authorized to Access
  const accessibleProjects = useMemo(() => {
    const allowedIds = new Set(currentUser.memberships.map((m) => m.projectId));
    return projects.filter((p) => allowedIds.has(p.id));
  }, [projects, currentUser]);
  const crmAdminProjects = useMemo(() => {
    const adminProjectIds = new Set(
      currentUser.memberships
        .filter((membership) => membership.role === 'Admin')
        .map((membership) => membership.projectId)
    );
    return accessibleProjects.filter((project) => adminProjectIds.has(project.id));
  }, [accessibleProjects, currentUser]);
  const crmAdminProjectIds = useMemo(
    () => new Set(crmAdminProjects.map((project) => project.id)),
    [crmAdminProjects]
  );
  const crmTeamMembers = useMemo(
    () => team.filter((member) =>
      member.memberships.some((membership) => crmAdminProjectIds.has(membership.projectId))
    ),
    [team, crmAdminProjectIds]
  );
  const accessibleProjectIds = useMemo(
    () => new Set(accessibleProjects.map((project) => project.id)),
    [accessibleProjects]
  );

  // Return to project selection if the selected workspace is no longer accessible.
  useEffect(() => {
    if (activeProjectId && !accessibleProjects.some((project) => project.id === activeProjectId)) {
      setActiveProjectId('');
      setActiveRoute('projects');
    }
  }, [accessibleProjects, activeProjectId]);

  // Currently Active Project Object
  const activeProject = useMemo(
    () => accessibleProjects.find((p) => p.id === activeProjectId) || accessibleProjects[0] || projects[0] || EMPTY_PROJECT,
    [accessibleProjects, activeProjectId, projects]
  );
  const hasSelectedWorkspace = accessibleProjects.some((project) => project.id === activeProjectId);

  // Logged-in user's specific role INSIDE the currently selected project!
  const activeRoleInProject: UserRole = useMemo(() => {
    const membership = currentUser.memberships.find((m) => m.projectId === activeProject?.id);
    return membership?.role || 'Sales Executive';
  }, [currentUser, activeProject]);
  const leadEntryProjects = useMemo(
    () => {
      const adminProjectIds = new Set(
        currentUser.memberships
          .filter((membership) => membership.role === 'Admin')
          .map((membership) => membership.projectId)
      );
      if (adminProjectIds.size === 0) return [activeProject];
      return accessibleProjects.filter((project) =>
        project.id === activeProject.id || adminProjectIds.has(project.id)
      );
    },
    [accessibleProjects, currentUser, activeProject]
  );

  const canManageProject = activeRoleInProject === 'Admin' || activeRoleInProject === 'Team Leader';
  const canCreateProjects = team.length === 0 || currentUser.memberships.some((m) => m.role === 'Admin' || m.role === 'Team Leader');

  // Instagram-Style Instant Workspace Switch Handler
  const handleSelectProjectWorkspace = (projectId: string) => {
    const targetProj = projects.find((p) => p.id === projectId);
    if (!targetProj) return;
    setActiveProjectId(projectId);
    setProjectKpiDetail(null);
    setMyLeadStatusFilter('ALL');
    setMyLeadSourceFilter('ALL');
    setOverviewDetail(null);
    setSwitcherOpen(false);
    setSelectedLeadId(null);
    if (activeRoute === 'projects') setActiveRoute('dashboard');
    // If user is a Sales Executive in the newly selected project and was on TL Hub, move to Dashboard
    const nextRole = currentUser.memberships.find((m) => m.projectId === projectId)?.role || 'Sales Executive';
    if (nextRole === 'Sales Executive' && activeRoute === 'tl-workspace') {
      setActiveRoute('dashboard');
    }
    triggerToast(`Switched workspace to ${targetProj.name} (${nextRole})`);
  };

  const handleReturnHome = () => {
    setActiveProjectId('');
    setActiveRoute('projects');
    setOverviewDetail(null);
    setOverviewProjectFilter('ALL');
    setOverviewMemberFilter('ALL');
    setSwitcherOpen(false);
    setSelectedLeadId(null);
    setUpdateModalLeadId(null);
    setReassignModalLeadId(null);
  };

  // ==========================================================================
  // STRICT PROJECT-SCOPED DATA SLICES (ZERO CROSS-PROJECT DATA LEAKAGE)
  // ==========================================================================

  const projectLeads = useMemo(
    () => leads.filter((l) => l.projectId === activeProject?.id),
    [leads, activeProject]
  );
  const duplicateLeadIds = useMemo(
    () => findDuplicateLeadIds(projectLeads),
    [projectLeads]
  );

  const projectTeam = useMemo(
    () => team.filter((m) => m.memberships.some((mem) => mem.projectId === activeProject?.id)),
    [team, activeProject]
  );
  const availableCrmMembers = useMemo(
    () => team.filter((member) =>
      member.id !== currentUserId &&
      member.availability !== 'Deactivated' &&
      !member.memberships.some((membership) => membership.projectId === activeProject?.id)
    ),
    [team, currentUserId, activeProject]
  );

  const projectActivities = useMemo(
    () => activities.filter((a) => a.projectId === activeProject?.id),
    [activities, activeProject]
  );

  const projectFollowUps = useMemo(
    () => followUps.filter((f) => f.projectId === activeProject?.id),
    [followUps, activeProject]
  );
  const overdueFollowUpLeadIds = useMemo(
    () => new Set(
      followUps
        .filter((followUp) => isPendingFollowUpOverdue(followUp, currentTime))
        .map((followUp) => followUp.leadId)
    ),
    [followUps, currentTime]
  );
  const pendingProjectFollowUps = useMemo(
    () => projectFollowUps.filter((followUp) => isPendingFollowUpUpcoming(followUp, currentTime)),
    [projectFollowUps, currentTime]
  );

  const overviewLeads = useMemo(
    () => leads
      .filter((lead) => accessibleProjectIds.has(lead.projectId))
      .sort((a, b) => Date.parse(b.dateAdded) - Date.parse(a.dateAdded)),
    [leads, accessibleProjectIds]
  );
  const overviewTeam = useMemo(
    () => team
      .filter((member) => member.memberships.some((membership) => accessibleProjectIds.has(membership.projectId)))
      .sort((a, b) => a.name.localeCompare(b.name)),
    [team, accessibleProjectIds]
  );
  const overviewFollowUps = useMemo(
    () => followUps
      .filter((followUp) => accessibleProjectIds.has(followUp.projectId))
      .sort((a, b) => Date.parse(a.scheduledFor) - Date.parse(b.scheduledFor)),
    [followUps, accessibleProjectIds]
  );
  const overviewActivities = useMemo(
    () => activities
      .filter((activity) => accessibleProjectIds.has(activity.projectId))
      .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)),
    [activities, accessibleProjectIds]
  );
  const overviewProjectIds = useMemo(
    () => overviewProjectFilter === 'ALL'
      ? accessibleProjectIds
      : new Set(accessibleProjects.some((project) => project.id === overviewProjectFilter) ? [overviewProjectFilter] : []),
    [accessibleProjectIds, accessibleProjects, overviewProjectFilter]
  );
  const overviewVisibleProjects = useMemo(
    () => accessibleProjects.filter((project) => overviewProjectIds.has(project.id)),
    [accessibleProjects, overviewProjectIds]
  );
  const overviewFilteredLeads = useMemo(
    () => overviewLeads.filter((lead) =>
      overviewProjectIds.has(lead.projectId) &&
      (overviewMemberFilter === 'ALL' || lead.assignedToId === overviewMemberFilter) &&
      filterByDatePreset(lead.dateAdded, datePreset, customStartDate, customEndDate)
    ),
    [overviewLeads, overviewProjectIds, overviewMemberFilter, datePreset, customStartDate, customEndDate]
  );
  const overviewFilteredTeam = useMemo(
    () => overviewTeam.filter((member) =>
      member.memberships.some((membership) =>
        overviewProjectIds.has(membership.projectId) && membership.role !== 'Admin'
      ) &&
      (overviewMemberFilter === 'ALL' || member.id === overviewMemberFilter)
    ),
    [overviewTeam, overviewProjectIds, overviewMemberFilter]
  );
  const overviewUpcomingFollowUps = useMemo(
    () => overviewFollowUps.filter((followUp) =>
      overviewProjectIds.has(followUp.projectId) &&
      (overviewMemberFilter === 'ALL' || followUp.assignedToId === overviewMemberFilter) &&
      isPendingFollowUpUpcoming(followUp, currentTime)
    ),
    [overviewFollowUps, overviewProjectIds, overviewMemberFilter, currentTime]
  );
  const overviewOverdueLeads = useMemo(
    () => overviewLeads.filter((lead) =>
      overviewProjectIds.has(lead.projectId) &&
      (overviewMemberFilter === 'ALL' || lead.assignedToId === overviewMemberFilter) &&
      (
        overdueFollowUpLeadIds.has(lead.id) ||
        ((lead.isOverdue || lead.isEscalated) &&
          filterByDatePreset(lead.dateAdded, datePreset, customStartDate, customEndDate))
      )
    ),
    [overviewLeads, overviewProjectIds, overviewMemberFilter, overdueFollowUpLeadIds, datePreset, customStartDate, customEndDate]
  );
  const overviewPerformanceRows = useMemo(() => {
    const rows: {
      key: string;
      team: string;
      project: string;
      newLeads: number;
      overdue: number;
      notInterested: number;
      interested: number;
      visitsScheduled: number;
      visitsDone: number;
      closed: number;
      totalLeads: number;
    }[] = [];

    overviewVisibleProjects.forEach((project) => {
      const projectMembers = overviewFilteredTeam.filter((member) =>
        member.memberships.some(
          (membership) => membership.projectId === project.id && membership.role !== 'Admin'
        )
      );
      projectMembers.forEach((member) => {
        const memberLeads = overviewFilteredLeads.filter(
          (lead) => lead.projectId === project.id && lead.assignedToId === member.id
        );
        const notInterested = memberLeads.filter((lead) => lead.status === 'Not Interested').length;
        rows.push({
          key: `${project.id}:${member.id}`,
          team: member.name,
          project: project.name,
          newLeads: memberLeads.filter((lead) => lead.status === 'New / Not Contacted').length,
          overdue: overviewOverdueLeads.filter(
            (lead) => lead.projectId === project.id && lead.assignedToId === member.id
          ).length,
          notInterested,
          interested: memberLeads.filter((lead) => lead.status === 'Interested').length,
          visitsScheduled: memberLeads.filter((lead) => lead.status === 'Visit Schedule').length,
          visitsDone: memberLeads.filter((lead) => lead.status === 'Visit Done').length,
          closed: memberLeads.filter((lead) => lead.status === 'Lead Closed').length,
          totalLeads: memberLeads.length,
        });
      });

      if (overviewMemberFilter === 'ALL') {
        const unassignedLeads = overviewFilteredLeads.filter(
          (lead) => lead.projectId === project.id && !lead.assignedToId
        );
        const unassignedOverdueLeads = overviewOverdueLeads.filter(
          (lead) => lead.projectId === project.id && !lead.assignedToId
        );
        if (unassignedLeads.length > 0 || unassignedOverdueLeads.length > 0) {
          const notInterested = unassignedLeads.filter((lead) => lead.status === 'Not Interested').length;
          rows.push({
            key: `${project.id}:unassigned`,
            team: 'Unassigned',
            project: project.name,
            newLeads: unassignedLeads.filter((lead) => lead.status === 'New / Not Contacted').length,
            overdue: unassignedOverdueLeads.length,
            notInterested,
            interested: unassignedLeads.filter((lead) => lead.status === 'Interested').length,
            visitsScheduled: unassignedLeads.filter((lead) => lead.status === 'Visit Schedule').length,
            visitsDone: unassignedLeads.filter((lead) => lead.status === 'Visit Done').length,
            closed: unassignedLeads.filter((lead) => lead.status === 'Lead Closed').length,
            totalLeads: unassignedLeads.length,
          });
        }
      }
    });

    return rows;
  }, [overviewVisibleProjects, overviewFilteredTeam, overviewFilteredLeads, overviewOverdueLeads, overviewMemberFilter]);
  const overviewFilteredActivities = useMemo(
    () => overviewActivities.filter((activity) =>
      overviewProjectIds.has(activity.projectId) &&
      (overviewMemberFilter === 'ALL' ||
        activity.actorName === overviewTeam.find((member) => member.id === overviewMemberFilter)?.name) &&
      filterByDatePreset(activity.timestamp, datePreset, customStartDate, customEndDate)
    ),
    [overviewActivities, overviewProjectIds, overviewMemberFilter, overviewTeam, datePreset, customStartDate, customEndDate]
  );
  const overviewSalesSeries = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tomorrowStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const thisWeekStart = new Date(todayStart);
    thisWeekStart.setDate(todayStart.getDate() - ((todayStart.getDay() + 6) % 7));
    let rangeStart = todayStart;
    let rangeEnd = tomorrowStart;

    switch (datePreset) {
      case 'Yesterday':
        rangeStart = new Date(todayStart);
        rangeStart.setDate(rangeStart.getDate() - 1);
        rangeEnd = todayStart;
        break;
      case 'This Week':
        rangeStart = thisWeekStart;
        break;
      case 'Last Week':
        rangeStart = new Date(thisWeekStart);
        rangeStart.setDate(rangeStart.getDate() - 7);
        rangeEnd = thisWeekStart;
        break;
      case 'This Month':
        rangeStart = thisMonthStart;
        break;
      case 'Last Month':
        rangeStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        rangeEnd = thisMonthStart;
        break;
      case 'Last 3 Months':
        rangeStart = new Date(todayStart);
        rangeStart.setDate(rangeStart.getDate() - 90);
        break;
      case 'Last 6 Months':
        rangeStart = new Date(todayStart);
        rangeStart.setDate(rangeStart.getDate() - 180);
        break;
      case 'This Year':
        rangeStart = new Date(now.getFullYear(), 0, 1);
        break;
      case 'Custom Range':
        rangeStart = customStartDate ? new Date(`${customStartDate}T00:00:00`) : new Date(0);
        rangeEnd = customEndDate ? new Date(`${customEndDate}T00:00:00`) : tomorrowStart;
        if (customEndDate) rangeEnd.setDate(rangeEnd.getDate() + 1);
        break;
      default:
        break;
    }

    if (rangeStart >= rangeEnd) return [];
    const monthly = rangeEnd.getTime() - rangeStart.getTime() > 45 * 24 * 60 * 60 * 1000;
    const buckets = new Map<string, { period: string; leads: number; interested: number }>();
    const cursor = new Date(rangeStart);
    if (monthly) cursor.setDate(1);
    else cursor.setHours(0, 0, 0, 0);

    while (cursor < rangeEnd) {
      const month = String(cursor.getMonth() + 1).padStart(2, '0');
      const day = String(cursor.getDate()).padStart(2, '0');
      const key = monthly
        ? `${cursor.getFullYear()}-${month}`
        : `${cursor.getFullYear()}-${month}-${day}`;
      const period = monthly
        ? cursor.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
        : cursor.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      buckets.set(key, { period, leads: 0, interested: 0 });
      if (monthly) cursor.setMonth(cursor.getMonth() + 1);
      else cursor.setDate(cursor.getDate() + 1);
    }

    overviewFilteredLeads.forEach((lead) => {
      const date = new Date(lead.dateAdded);
      if (Number.isNaN(date.getTime())) return;
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const key = monthly
        ? `${date.getFullYear()}-${month}`
        : `${date.getFullYear()}-${month}-${day}`;
      const bucket = buckets.get(key);
      if (!bucket) return;
      bucket.leads += 1;
      if (lead.status === 'Interested') bucket.interested += 1;
    });
    return [...buckets.values()];
  }, [overviewFilteredLeads, datePreset, customStartDate, customEndDate]);

  const projectNotifications = useMemo(
    () => notifications.filter((n) => n.projectId === activeProject?.id),
    [notifications, activeProject]
  );

  // Date & Search filtered leads strictly within the active project
  const filteredProjectLeads = useMemo(() => {
    return projectLeads.filter((l) => {
      const matchesDate = filterByDatePreset(l.dateAdded, datePreset, customStartDate, customEndDate);
      if (!globalSearch.trim()) return matchesDate;
      const q = globalSearch.toLowerCase();
      return (
        matchesDate &&
        (l.name.toLowerCase().includes(q) ||
          l.phone.toLowerCase().includes(q) ||
          l.email.toLowerCase().includes(q) ||
          l.id.toLowerCase().includes(q))
      );
    });
  }, [projectLeads, datePreset, customStartDate, customEndDate, globalSearch]);
  const myAssignedProjectLeads = useMemo(
    () => filteredProjectLeads.filter((lead) =>
      lead.assignedToId === currentUser.id &&
      (myLeadStatusFilter === 'ALL' || lead.status === myLeadStatusFilter) &&
      (myLeadSourceFilter === 'ALL' || lead.source === myLeadSourceFilter)
    ),
    [filteredProjectLeads, currentUser.id, myLeadStatusFilter, myLeadSourceFilter]
  );
  const myLeadSourceOptions = useMemo(
    () => Array.from(new Set(
      projectLeads
        .filter((lead) => lead.assignedToId === currentUser.id)
        .map((lead) => lead.source.trim())
        .filter(Boolean)
    )).sort((left, right) => left.localeCompare(right)),
    [projectLeads, currentUser.id]
  );

  // Project-Scoped 8 KPI Metrics
  const kpiStats = useMemo(() => {
    const total = filteredProjectLeads.length;
    const interested = filteredProjectLeads.filter((l) => l.status === 'Interested').length;
    const notInterested = filteredProjectLeads.filter((l) => l.status === 'Not Interested').length;
    const newNotContacted = filteredProjectLeads.filter((l) => l.status === 'New / Not Contacted').length;
    const notPicked = filteredProjectLeads.filter((l) => l.status === 'Not Picked').length;
    const cannotReach = filteredProjectLeads.filter((l) => l.status === 'Cannot Reach').length;
    const overdue = filteredProjectLeads.filter(
      (lead) => lead.isOverdue || lead.isEscalated || overdueFollowUpLeadIds.has(lead.id)
    ).length;
    const unassigned = filteredProjectLeads.filter((l) => !l.assignedToId).length;
    return {
      total,
      interested,
      notInterested,
      newNotContacted,
      notPicked,
      cannotReach,
      overdue,
      unassigned,
    };
  }, [filteredProjectLeads, overdueFollowUpLeadIds]);

  const unreadProjectNotifCount = useMemo(
    () => projectNotifications.filter((n) => !n.read).length,
    [projectNotifications]
  );

  // ==========================================================================
  // DOMAIN MUTATION HANDLERS (STRICTLY SCOPED TO ACTIVE PROJECT)
  // ==========================================================================

  const handleUpdateLeadStatus = (
    leadId: string,
    newStatus: LeadStatus,
    payload: {
      notes: string;
      requirements?: string;
      nextFollowUpDate?: string;
      rejectionReason?: string;
      callAttemptDetails?: string;
      cannotReachReason?: string;
    }
  ) => {
    const nowIso = new Date().toISOString();
    let compiledNote = payload.notes;
    if (newStatus === 'Not Interested' && payload.rejectionReason) {
      compiledNote = `Rejection Reason: ${payload.rejectionReason}. ${payload.notes}`;
    } else if (newStatus === 'Cannot Reach' && payload.cannotReachReason) {
      compiledNote = `Cannot Reach Reason: ${payload.cannotReachReason}. ${payload.notes}`;
    } else if (newStatus === 'Not Picked' && payload.callAttemptDetails) {
      compiledNote = `Attempt Details: ${payload.callAttemptDetails}. ${payload.notes}`;
    }

    const targetLead = leads.find((l) => l.id === leadId);
    if (!targetLead) return;

    setLeads((prev) =>
      prev.map((lead) =>
        lead.id === leadId
          ? {
              ...lead,
              status: newStatus,
              requirements: payload.requirements ? payload.requirements : lead.requirements,
              notes: compiledNote,
              isOverdue: payload.nextFollowUpDate || STATUSES_WITHOUT_FOLLOW_UP.includes(newStatus)
                ? false
                : lead.isOverdue,
              isEscalated: payload.nextFollowUpDate || STATUSES_WITHOUT_FOLLOW_UP.includes(newStatus)
                ? false
                : lead.isEscalated,
            }
          : lead
      )
    );

    const newAct: LeadActivity = {
      id: 'act-' + Date.now(),
      leadId,
      projectId: targetLead.projectId,
      actorName: currentUser.name,
      type: 'status_change',
      title: `Status updated to ${newStatus}`,
      description: compiledNote,
      timestamp: nowIso,
    };
    setActivities((prev) => [newAct, ...prev]);

    const newFollowUp = payload.nextFollowUpDate && !STATUSES_WITHOUT_FOLLOW_UP.includes(newStatus)
      ? {
        id: 'fu-' + Date.now(),
        leadId,
        assignedToId: targetLead.assignedToId || currentUser.id,
        projectId: targetLead.projectId,
        scheduledFor: payload.nextFollowUpDate,
        type: newStatus === 'Not Picked'
          ? 'Retry Call'
          : newStatus === 'Visit Schedule'
            ? 'Site Visit'
            : 'Call Back',
        notes: compiledNote,
        status: 'Pending',
      } satisfies FollowUp
      : null;
    if (newFollowUp || STATUSES_WITHOUT_FOLLOW_UP.includes(newStatus)) {
      setFollowUps((prev) => {
        const updated = prev.map((followUp) =>
          followUp.leadId === leadId && followUp.status === 'Pending'
            ? { ...followUp, status: 'Completed' as const }
            : followUp
        );
        return newFollowUp ? [newFollowUp, ...updated] : updated;
      });
    }

    setUpdateModalLeadId(null);
    triggerToast(`Lead ${leadId} updated to "${newStatus}"`);
  };

  const handleReassignLead = (leadId: string, newAssigneeId: string, reason: string) => {
    const targetMember = team.find((m) => m.id === newAssigneeId);
    const targetLead = leads.find((l) => l.id === leadId);
    if (!targetMember || !targetLead) return;

    const nowIso = new Date().toISOString();
    setLeads((prev) =>
      prev.map((l) =>
        l.id === leadId
          ? {
              ...l,
              previousAssignedToId: l.assignedToId,
              assignedToId: newAssigneeId,
              inactiveAssignmentOwnerId: undefined,
              assignedAt: nowIso,
              isEscalated: false,
              isOverdue: false,
            }
          : l
      )
    );

    setActivities((prev) => [
      {
        id: 'act-' + Date.now(),
        leadId,
        projectId: targetLead.projectId,
        actorName: currentUser.name,
        type: 'reassignment',
        title: `Reassigned to ${targetMember.name}`,
        description: `Reason: ${reason}`,
        timestamp: nowIso,
      },
      ...prev,
    ]);

    setNotifications((prev) => [
      {
        id: 'notif-' + Date.now(),
        projectId: targetLead.projectId,
        category: 'Lead Reassigned',
        title: `Lead Reassigned: ${targetLead.name}`,
        message: `${targetLead.id} assigned to ${targetMember.name}. Reason: ${reason}`,
        timestamp: 'Just now',
        read: false,
        relatedLeadId: leadId,
      },
      ...prev,
    ]);

    setReassignModalLeadId(null);
    triggerToast(`Reassigned ${targetLead.name} to ${targetMember.name}`);
  };

  const handleBulkAssignLeads = (leadIds: string[], memberId: string) => {
    if (activeRoleInProject !== 'Admin') return;
    const targetMember = projectTeam.find((member) => member.id === memberId);
    if (!targetMember) return;
    const selectedIds = new Set(leadIds);
    const selectedLeads = projectLeads.filter((lead) => selectedIds.has(lead.id));
    const leadsToAssign = selectedLeads.filter((lead) => lead.assignedToId !== memberId);
    if (leadsToAssign.length === 0) {
      triggerToast('The selected leads are already assigned to this member');
      return;
    }

    const now = new Date().toISOString();
    const reassignedIds = new Set(leadsToAssign.map((lead) => lead.id));
    setLeads((previous) => previous.map((lead) => reassignedIds.has(lead.id)
      ? {
          ...lead,
          previousAssignedToId: lead.assignedToId,
          assignedToId: memberId,
          inactiveAssignmentOwnerId: undefined,
          assignedAt: now,
          isEscalated: false,
          isOverdue: false,
        }
      : lead));
    setActivities((previous) => [
      ...leadsToAssign.map((lead, index) => ({
        id: `act-${Date.now()}-${index}`,
        leadId: lead.id,
        projectId: activeProject.id,
        actorName: currentUser.name,
        type: 'reassignment' as const,
        title: `Reassigned to ${targetMember.name}`,
        description: 'Bulk assigned by project admin.',
        timestamp: now,
      })),
      ...previous,
    ]);
    triggerToast(`Assigned ${leadsToAssign.length} leads to ${targetMember.name}`);
  };

  const handleAddExistingMembers = (memberIds: string[], role: UserRole) => {
    if (!canManageProject) return;
    const availableIds = new Set(availableCrmMembers.map((member) => member.id));
    const selectedIds = new Set(memberIds.filter((memberId) => availableIds.has(memberId)));
    if (selectedIds.size === 0) return;

    setTeam((previous) => previous.map((member) => selectedIds.has(member.id)
      ? {
          ...member,
          memberships: [...member.memberships, { projectId: activeProject.id, role }],
        }
      : member));
    setExistingTeamMemberModalOpen(false);
    triggerToast(`Added ${selectedIds.size} existing member${selectedIds.size === 1 ? '' : 's'} to ${activeProject.name}`);
  };

  const handleCrmTeamInvite = async (memberData: {
    name: string;
    email: string;
    phone: string;
    role: UserRole;
    projectIds: string[];
  }) => {
    if (!isCrmAdmin) throw new Error('Only a CRM admin can add team members here.');
    const projectIds = [...new Set(memberData.projectIds)]
      .filter((projectId) => crmAdminProjectIds.has(projectId));
    if (projectIds.length === 0) throw new Error('Select at least one project you administer.');

    const response = await fetch('/api/auth/invitations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scope: 'crm',
        member: {
          name: memberData.name,
          email: memberData.email,
          phone: memberData.phone,
          availability: 'Active',
          targetMonthly: 15,
          memberships: projectIds.map((projectId) => ({ projectId, role: memberData.role })),
        },
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Could not invite team member (${response.status}).`);
    setTeam((previous) => [...previous.filter((member) => member.id !== result.member.id), result.member]);
    setCrmInviteModalOpen(false);
    setPendingInvite({
      email: result.member.email,
      url: result.inviteUrl,
      emailSent: result.emailSent,
      emailError: result.emailError,
    });
    triggerToast(`Invitation created for ${result.member.name}`);
  };

  const handleRemoveDuplicateLeads = () => {
    if (activeRoleInProject !== 'Admin' || duplicateLeadIds.size === 0) return;
    const removedCount = duplicateLeadIds.size;
    setLeads((previous) => previous.filter((lead) =>
      lead.projectId !== activeProject.id || !duplicateLeadIds.has(lead.id)
    ));
    triggerToast(`Removed ${removedCount} duplicate leads; earliest records were kept`);
  };

  const handleTakeLead = (leadId: string) => {
    handleReassignLead(leadId, currentUser.id, 'Direct ownership claimed by Team Leader');
  };

  const handleExportCSV = (exportRows: Lead[]) => {
    const headers = ['Lead ID', 'Name', 'Phone', 'Email', 'Project', 'Source', 'Assigned To', 'Status', 'Date Added'];
    const rows = exportRows.map((l) => {
      const proj = projects.find((p) => p.id === l.projectId)?.name || 'Unknown';
      const emp = team.find((m) => m.id === l.assignedToId)?.name || 'Unassigned';
      return [l.id, l.name, l.phone, l.email, proj, l.source, emp, l.status, l.dateAdded]
        .map((val) => `"${String(val).replace(/"/g, '""')}"`)
        .join(',');
    });
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${activeProject.name.toLowerCase().replace(/\s+/g, '_')}_leads.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerToast(`Exported ${exportRows.length} ${activeProject.name} leads to CSV`);
  };

  // ==========================================================================
  // SIDEBAR NAVIGATION ITEMS (ROLE & PROJECT AWARE)
  // ==========================================================================

  const navItems = useMemo(() => {
    const base: { id: NavRoute; label: string; icon: React.ReactNode; badge?: number }[] = [
      { id: 'projects', label: 'Home', icon: <Building2 className="w-4 h-4" /> },
      { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
      {
        id: 'my-leads',
        label: 'My Leads',
        icon: <UserCheck className="w-4 h-4" />,
        badge: projectLeads.filter((l) => l.assignedToId === currentUser.id).length || undefined,
      },
      { id: 'team', label: 'Team & Roster', icon: <Users className="w-4 h-4" /> },
    ];

    if (canManageProject) {
      base.push({
        id: 'tl-workspace',
        label: 'Team Leader Hub',
        icon: <ShieldAlert className="w-4 h-4" />,
        badge: projectLeads.filter(
          (lead) => lead.isEscalated || lead.isOverdue || overdueFollowUpLeadIds.has(lead.id)
        ).length || undefined,
      });
    }

    base.push(
      {
        id: 'followups',
        label: 'Follow-ups',
        icon: <CalendarClock className="w-4 h-4" />,
        badge: pendingProjectFollowUps.length || undefined,
      },
      { id: 'reports', label: 'Reports', icon: <BarChart3 className="w-4 h-4" /> },
      {
        id: 'notifications',
        label: 'Notifications',
        icon: <Bell className="w-4 h-4" />,
        badge: unreadProjectNotifCount || undefined,
      },
      ...(isCrmAdmin ? [{ id: 'crm-team' as const, label: 'Team Members', icon: <Users className="w-4 h-4" /> }] : []),
      ...(isCrmAdmin ? [{ id: 'settings' as const, label: 'Project Settings', icon: <Settings className="w-4 h-4" /> }] : [])
    );

    return base;
  }, [
    projectLeads,
    overdueFollowUpLeadIds,
    pendingProjectFollowUps,
    unreadProjectNotifCount,
    currentUser.id,
    canManageProject,
    isCrmAdmin,
  ]);

  // ==========================================================================
  // RENDER HELPERS FOR EACH PROJECT-SCOPED VIEW
  // ==========================================================================

  const renderDashboard = () => {
    const statusPieData = [
      { name: 'Interested', value: kpiStats.interested, color: '#10B981' },
      { name: 'New / Not Contacted', value: kpiStats.newNotContacted, color: '#00C8FF' },
      { name: 'Not Picked', value: kpiStats.notPicked, color: '#F59E0B' },
      { name: 'Cannot Reach', value: kpiStats.cannotReach, color: '#A855F7' },
      { name: 'Not Interested', value: kpiStats.notInterested, color: '#F43F5E' },
    ];

    const weeklySeries = PROJECT_WEEKLY_ACTIVITY[activeProject.id] || [
      'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun',
    ].map((day) => ({ day, newLeads: 0, contacted: 0, interested: 0 }));

    const statCards: {
      label: string;
      value: number;
      icon: React.ReactNode;
      accent: string;
      delta: string;
      detail: ProjectKpiDetail;
    }[] = [
      { label: 'Total Leads', value: kpiStats.total, icon: <Layers className="w-4 h-4 text-[#3B82F6]" />, accent: 'border-l-[#3B82F6]', delta: 'Current project', detail: 'total' },
      { label: 'Interested', value: kpiStats.interested, icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" />, accent: 'border-l-emerald-500', delta: 'Qualified', detail: 'interested' },
      { label: 'Not Interested', value: kpiStats.notInterested, icon: <XCircle className="w-4 h-4 text-rose-400" />, accent: 'border-l-rose-500', delta: 'Closed', detail: 'not-interested' },
      { label: 'New / Not Contacted', value: kpiStats.newNotContacted, icon: <Sparkles className="w-4 h-4 text-[#00C8FF]" />, accent: 'border-l-[#00C8FF]', delta: 'Fresh', detail: 'new' },
      { label: 'Not Picked', value: kpiStats.notPicked, icon: <PhoneOff className="w-4 h-4 text-amber-400" />, accent: 'border-l-amber-500', delta: 'Retry', detail: 'not-picked' },
      { label: 'Cannot Reach', value: kpiStats.cannotReach, icon: <WifiOff className="w-4 h-4 text-purple-400" />, accent: 'border-l-purple-500', delta: 'Verify', detail: 'cannot-reach' },
      {
        label: 'Overdue',
        value: kpiStats.overdue,
        icon: <AlertTriangle className={`w-4 h-4 ${kpiStats.overdue > 0 ? 'text-rose-300' : 'text-[#94A3B8]'}`} />,
        accent: 'border-l-rose-500',
        delta: 'Needs SLA action',
        detail: 'overdue',
      },
      {
        label: 'Pending Follow-ups',
        value: pendingProjectFollowUps.length,
        icon: <CalendarClock className="w-4 h-4 text-[#94A3B8]" />,
        accent: 'border-l-[#64748B]',
        delta: 'Needs action',
        detail: 'pending-followups',
      },
      { label: 'Unassigned Leads', value: kpiStats.unassigned, icon: <UserPlus className="w-4 h-4 text-cyan-400" />, accent: 'border-l-cyan-500', delta: 'Pool', detail: 'unassigned' },
    ];
    const visibleStatCards = activeRoleInProject === 'Sales Executive'
      ? statCards.filter((card) => card.label !== 'Unassigned Leads')
      : statCards;

    const projectTeamLeaders = projectTeam.filter((m) =>
      m.memberships.some((mem) => mem.projectId === activeProject.id && (mem.role === 'Team Leader' || mem.role === 'Admin'))
    );

    if (projectKpiDetail) {
      const detailLabels: Record<ProjectKpiDetail, string> = {
        total: 'Total Leads',
        interested: 'Interested Leads',
        'not-interested': 'Not Interested Leads',
        new: 'New / Not Contacted Leads',
        'not-picked': 'Not Picked Leads',
        'cannot-reach': 'Cannot Reach Leads',
        overdue: 'Overdue Leads',
        'pending-followups': 'Pending Follow-ups',
        unassigned: 'Unassigned Leads',
      };
      const detailLeads = filteredProjectLeads.filter((lead) => {
        switch (projectKpiDetail) {
          case 'total':
            return true;
          case 'interested':
            return lead.status === 'Interested';
          case 'not-interested':
            return lead.status === 'Not Interested';
          case 'new':
            return lead.status === 'New / Not Contacted';
          case 'not-picked':
            return lead.status === 'Not Picked';
          case 'cannot-reach':
            return lead.status === 'Cannot Reach';
          case 'overdue':
            return lead.isOverdue || lead.isEscalated || overdueFollowUpLeadIds.has(lead.id);
          case 'pending-followups':
            return false;
          case 'unassigned':
            return !lead.assignedToId;
        }
      });
      const isPendingFollowUpDetail = projectKpiDetail === 'pending-followups';
      const detailCount = isPendingFollowUpDetail ? pendingProjectFollowUps.length : detailLeads.length;

      return (
        <div className="space-y-5">
          <button
            type="button"
            onClick={() => setProjectKpiDetail(null)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#111827] px-3 py-2 text-xs font-medium text-white hover:bg-[#1E293B]"
          >
            <ChevronLeft className="h-4 w-4" /> Back to dashboard
          </button>
          <div>
            <h1 className="text-xl font-semibold text-white">
              {activeProject.name} — {detailLabels[projectKpiDetail]} ({detailCount})
            </h1>
            <p className="mt-1 text-xs text-[#94A3B8]">
              {isPendingFollowUpDetail ? 'Pending follow-ups for this project.' : 'Lead details for the selected project summary.'}
            </p>
          </div>
          {isPendingFollowUpDetail ? (
            <div className="overflow-hidden rounded-xl border border-[#1E293B] bg-[#111827]">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#1E293B] bg-[#0B1020] text-[11px] uppercase text-[#94A3B8]">
                      <th className="px-4 py-3">Client</th>
                      <th className="px-4 py-3">Assigned To</th>
                      <th className="px-4 py-3">Next Call</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Remark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E293B] text-xs">
                    {pendingProjectFollowUps.map((followUp) => {
                      const lead = leads.find((item) => item.id === followUp.leadId);
                      const assignee = team.find((member) => member.id === followUp.assignedToId);
                      return (
                        <tr key={followUp.id} className="hover:bg-[#1E293B]/30">
                          <td className="px-4 py-3">
                            {lead ? (
                              <button
                                type="button"
                                onClick={() => setSelectedLeadId(lead.id)}
                                className="font-medium text-[#60A5FA] hover:text-white hover:underline"
                              >
                                {lead.name}
                              </button>
                            ) : followUp.leadId}
                          </td>
                          <td className="px-4 py-3 text-[#CBD5E1]">{assignee?.name || '—'}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-[#CBD5E1]">{formatDateTime(followUp.scheduledFor)}</td>
                          <td className="px-4 py-3 text-[#CBD5E1]">{followUp.type}</td>
                          <td className="max-w-md whitespace-pre-wrap break-words px-4 py-3 text-[#94A3B8]">
                            {followUp.notes || lead?.notes || '—'}
                          </td>
                        </tr>
                      );
                    })}
                    {pendingProjectFollowUps.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-[#94A3B8]">
                          No pending follow-ups for this project.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <LeadsTableModule
              key={projectKpiDetail}
              leadsData={detailLeads}
              projects={projects}
              team={projectTeam}
              fixedProjectId={activeProject.id}
              canAdminProject={activeRoleInProject === 'Admin'}
              duplicateLeadIds={duplicateLeadIds}
              onSelectLead={(id) => setSelectedLeadId(id)}
              onUpdateLead={(id) => setUpdateModalLeadId(id)}
              onReassignLead={(id) => setReassignModalLeadId(id)}
              onBulkAssign={handleBulkAssignLeads}
              onRemoveDuplicates={handleRemoveDuplicateLeads}
              onOpenImportModal={() => setImportLeadModalOpen(true)}
              onExportCSV={handleExportCSV}
            />
          )}
        </div>
      );
    }

    return (
      <div className="maztro-dashboard space-y-6">
        <div className="maztro-dashboard-hero maztro-glow-card">
          <div>
            <div className="maztro-eyebrow">
              <span>MAZTRO REALTY</span>
              <span className="maztro-eyebrow-divider" />
              <span>SALES OPERATIONS</span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <h1 className="maztro-dashboard-title">Sales Dashboard</h1>
              <span className="maztro-status-pill">{activeProject.status}</span>
            </div>
            <p className="maztro-dashboard-subtitle">
              {activeProject.name} <span>·</span> {activeProject.location} <span>·</span> {activeProject.propertyType}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {canManageProject && (
              <button
                onClick={() => setImportLeadModalOpen(true)}
                className="maztro-add-lead inline-flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                Upload lead list
              </button>
            )}
            {canManageProject && (
              <button
                onClick={() => setActiveRoute('tl-workspace')}
                className="maztro-secondary-action inline-flex items-center gap-2"
              >
                <ShieldAlert className="w-4 h-4" />
                Escalations ({kpiStats.overdue})
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {visibleStatCards.map((card) => (
            <button
              type="button"
              key={card.label}
              onClick={() => setProjectKpiDetail(card.detail)}
              aria-label={`View ${card.value} ${card.label.toLowerCase()}`}
              className={`maztro-stat-card maztro-glow-card ${card.accent} ${card.detail === 'overdue' && card.value > 0 ? 'maztro-stat-card-overdue' : ''} w-full cursor-pointer text-left transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-xs font-medium ${card.detail === 'pending-followups' && card.value > 0 ? 'text-rose-100' : 'text-[#94A3B8]'}`}>{card.label}</span>
                <div className="maztro-stat-icon">{card.icon}</div>
              </div>
              <div className="mt-3 flex items-baseline justify-between">
                <span className={`text-2xl font-bold tracking-tight ${card.detail === 'pending-followups' && card.value > 0 ? 'text-rose-200' : 'text-white'}`}>{card.value}</span>
                <span className="maztro-stat-caption">
                  {card.delta}
                </span>
              </div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="maztro-panel maztro-glow-card lg:col-span-7 p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="maztro-panel-title">Lead activity</h2>
                <p className="text-xs text-[#94A3B8]">Inbound inquiries vs. contacted & interested prospects</p>
              </div>
              <span className="maztro-panel-tag">
                {activeProject.distributionMode}
              </span>
            </div>
            <div className="h-64 w-full">
              {projectLeads.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={weeklySeries} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gradNew" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="gradInt" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#00C8FF" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#00C8FF" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis dataKey="day" stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0B1020', borderColor: '#1E293B', borderRadius: '8px', fontSize: '12px', color: '#fff' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                    <Area type="monotone" dataKey="newLeads" name="New Leads" stroke="#3B82F6" strokeWidth={2} fillOpacity={1} fill="url(#gradNew)" />
                    <Area type="monotone" dataKey="contacted" name="Contacted" stroke="#10B981" strokeWidth={2} fillOpacity={0} />
                    <Area type="monotone" dataKey="interested" name="Interested" stroke="#00C8FF" strokeWidth={2} fillOpacity={1} fill="url(#gradInt)" />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="maztro-chart-empty">
                  <div className="maztro-chart-empty-icon"><BarChart3 className="h-5 w-5" /></div>
                  <strong>No lead activity yet</strong>
                  <span>Add your first lead to see performance trends.</span>
                </div>
              )}
            </div>
          </div>

          <div className="maztro-panel maztro-glow-card lg:col-span-5 p-5 flex flex-col">
            <div className="mb-2">
              <h2 className="maztro-panel-title">Lead status</h2>
              <p className="text-xs text-[#94A3B8]">Current distribution by status</p>
            </div>
            <div className="h-56 w-full flex-1">
              {projectLeads.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusPieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={82}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {statusPieData.map((entry, idx) => (
                        <Cell key={`cell-${idx}`} fill={entry.color} stroke="transparent" />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0B1020', borderColor: '#1E293B', borderRadius: '8px', fontSize: '12px', color: '#fff' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="maztro-chart-empty">
                  <div className="maztro-chart-empty-icon"><Layers className="h-5 w-5" /></div>
                  <strong>Status breakdown will appear here</strong>
                  <span>Add a lead to start tracking the pipeline.</span>
                </div>
              )}
            </div>
            {projectLeads.length > 0 && (
              <div className="grid grid-cols-2 gap-2 mt-2 pt-3 border-t border-[#1E293B]">
                {statusPieData.map((item) => (
                  <div key={item.name} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 truncate">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                      <span className="text-[#94A3B8] truncate">{item.name}</span>
                    </div>
                    <span className="text-white font-semibold ml-2">{item.value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Middle Row: Project Priority Leads + Project Activity Timeline */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 bg-[#111827] border border-[#1E293B] rounded-xl overflow-hidden">
            <div className="p-5 border-b border-[#1E293B] flex items-center justify-between">
              <div>
                <h2 className="maztro-panel-title">Recent enquiries</h2>
                <p className="text-xs text-[#94A3B8]">Showing leads belonging exclusively to this workspace</p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#1E293B] bg-[#0B1020]/60 text-[11px] uppercase tracking-wider text-[#94A3B8]">
                    <th className="py-3 px-4 font-medium">Lead</th>
                    <th className="py-3 px-4 font-medium">Source</th>
                    <th className="py-3 px-4 font-medium">Assigned Advisor</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B] text-xs">
                  {filteredProjectLeads.slice(0, 6).map((lead) => {
                    const assignee = team.find((m) => m.id === lead.assignedToId);
                    return (
                      <tr
                        key={lead.id}
                        onClick={() => setSelectedLeadId(lead.id)}
                        className="hover:bg-[#1E293B]/40 cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-4">
                          <div className="font-medium text-white">{lead.name}</div>
                          <div className="text-[11px] text-[#94A3B8]">{lead.phone}</div>
                        </td>
                        <td className="py-3 px-4 text-[#94A3B8]">{lead.source}</td>
                        <td className="py-3 px-4">
                          {assignee ? (
                            <span className="text-white">{assignee.name}</span>
                          ) : (
                            <span className="text-amber-400 font-medium">Unassigned</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge status={lead.status} />
                        </td>
                        <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => setUpdateModalLeadId(lead.id)}
                            className="px-2.5 py-1 rounded bg-[#2563EB]/15 hover:bg-[#2563EB] text-[#3B82F6] hover:text-white border border-[#2563EB]/30 text-[11px] font-medium transition-colors"
                          >
                            Update
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredProjectLeads.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-[#94A3B8]">
                        No leads found in {activeProject.name} for the selected filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-4 bg-[#111827] border border-[#1E293B] rounded-xl p-5">
            <h2 className="maztro-panel-title mb-1">Activity timeline</h2>
            <p className="text-xs text-[#94A3B8] mb-4">Isolated updates inside this project</p>
            <div className="space-y-4">
              {projectActivities.slice(0, 5).map((act, idx) => (
                <div key={act.id} className="relative pl-5 pb-1">
                  {idx !== Math.min(projectActivities.length, 5) - 1 && (
                    <span className="absolute left-[7px] top-3 bottom-0 w-px bg-[#1E293B]" />
                  )}
                  <span className="absolute left-0 top-1.5 w-3.5 h-3.5 rounded-full bg-[#0B1020] border-2 border-[#3B82F6]" />
                  <div className="text-xs font-medium text-white">{act.title}</div>
                  <p className="text-[11px] text-[#94A3B8] line-clamp-2 mt-0.5">{act.description}</p>
                  <div className="text-[10px] text-[#64748B] mt-1">
                    {act.actorName} · {formatDateTime(act.timestamp)}
                  </div>
                </div>
              ))}
              {projectActivities.length === 0 && (
                <p className="text-xs text-[#64748B]">No recent activity logged for this project.</p>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Row: Project Squad & Leadership */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-[#111827] border border-[#1E293B] rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="maztro-panel-title">Team performance</h2>
                <p className="text-xs text-[#94A3B8]">Advisors assigned exclusively to {activeProject.name}</p>
              </div>
              <button
                onClick={() => setActiveRoute('team')}
                className="text-xs text-[#3B82F6] hover:text-[#00C8FF] font-medium"
              >
                View Roster ({projectTeam.length})
              </button>
            </div>
            <div className="space-y-3">
              {projectTeam.map((member) => {
                const memberProjLeads = projectLeads.filter((l) => l.assignedToId === member.id);
                const interestedCount = memberProjLeads.filter((l) => l.status === 'Interested').length;
                const roleInThisProj = member.memberships.find((m) => m.projectId === activeProject.id)?.role || 'Sales Executive';
                const convRate = memberProjLeads.length ? Math.round((interestedCount / memberProjLeads.length) * 100) : 0;
                return (
                  <div key={member.id} className="p-3 rounded-lg bg-[#0B1020] border border-[#1E293B]">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-[#2563EB]/20 border border-[#2563EB]/40 text-[#3B82F6] font-semibold flex items-center justify-center text-[11px]">
                          {member.avatarInitials}
                        </div>
                        <div>
                          <span className="font-medium text-white">{member.name}</span>
                          <span className="text-[#00C8FF] ml-2 text-[11px]">{roleInThisProj}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <AvailabilityBadge status={member.availability} />
                        <span className="text-white font-semibold">{interestedCount}/{memberProjLeads.length} Int.</span>
                      </div>
                    </div>
                    <div className="w-full h-1.5 bg-[#1E293B] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#2563EB] to-[#00C8FF] rounded-full"
                        style={{ width: `${Math.max(convRate, 10)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-[#111827] border border-[#1E293B] rounded-xl p-5 flex flex-col justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white mb-1">Workspace Governance & Leadership</h2>
              <p className="text-xs text-[#94A3B8] mb-4">Authorized leadership & routing parameters for {activeProject.name}</p>

              <div className="space-y-3 text-xs">
                <div className="p-3.5 rounded-lg bg-[#0B1020] border border-[#1E293B] flex items-center justify-between">
                  <span className="text-[#94A3B8]">Project Team Leader(s)</span>
                  <span className="text-white font-medium">
                    {projectTeamLeaders.map((tl) => tl.name).join(', ') || 'Unassigned'}
                  </span>
                </div>
                <div className="p-3.5 rounded-lg bg-[#0B1020] border border-[#1E293B] flex items-center justify-between">
                  <span className="text-[#94A3B8]">Lead Distribution Algorithm</span>
                  <span className="text-[#00C8FF] font-medium">{activeProject.distributionMode}</span>
                </div>
                <div className="p-3.5 rounded-lg bg-[#0B1020] border border-[#1E293B] flex items-center justify-between">
                  <span className="text-[#94A3B8]">First-Contact SLA Threshold</span>
                  <span className="text-white font-medium">{activeProject.slaMinutes} Minutes</span>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-[#1E293B] flex items-center justify-between">
              <span className="text-[11px] text-[#94A3B8]">Need to switch to another development?</span>
              <button
                onClick={() => setSwitcherOpen(true)}
                className="text-xs text-[#3B82F6] hover:text-[#00C8FF] font-medium inline-flex items-center gap-1"
              >
                Switch Project Workspace <ChevronsUpDown className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ==========================================================================
  // AUTHORIZED PROJECTS DIRECTORY (ONLY SHOWS USER'S ACCESSIBLE PROJECTS)
  // ==========================================================================

  const renderProjectsDirectory = () => {
    const pendingOverviewFollowUps = overviewUpcomingFollowUps;
    const teamDetailMembers = overviewFilteredTeam.filter((member) =>
      (member.availability === 'Deactivated' ? 'Inactive' : 'Active') === teamStatusFilter
    );
    const overviewStatuses: LeadStatus[] = [
      'New / Not Contacted',
      'Interested',
      'Not Interested',
      'Not Picked',
      'Cannot Reach',
      'Next Follow-up',
      'Lead Closed',
    ];
    const overviewStats = isSalesExecutiveOnly
      ? [
          { label: 'Projects', value: overviewVisibleProjects.length, icon: <Building2 className="w-4 h-4 text-[#00C8FF]" />, detail: 'projects' as const },
          { label: 'My Leads', value: overviewFilteredLeads.length, icon: <Layers className="w-4 h-4 text-[#3B82F6]" />, detail: 'leads' as const },
          { label: 'My Overdue Leads', value: overviewOverdueLeads.length, icon: <AlertTriangle className="w-4 h-4 text-amber-400" />, detail: 'overdue' as const },
          { label: 'My Closed Leads', value: overviewFilteredLeads.filter((lead) => lead.status === 'Lead Closed').length, icon: <CheckCircle2 className="w-4 h-4 text-slate-400" />, detail: 'closed' as const },
          { label: 'My Pending Follow-ups', value: pendingOverviewFollowUps.length, icon: <CalendarClock className="w-4 h-4 text-purple-400" />, detail: 'pending-followups' as const },
        ]
      : [
          { label: 'Projects', value: overviewVisibleProjects.length, icon: <Building2 className="w-4 h-4 text-[#00C8FF]" />, detail: 'projects' as const },
          { label: 'Leads', value: overviewFilteredLeads.length, icon: <Layers className="w-4 h-4 text-[#3B82F6]" />, detail: 'leads' as const },
          { label: 'Team Members', value: overviewFilteredTeam.length, icon: <Users className="w-4 h-4 text-emerald-400" />, detail: 'team' as const },
          { label: 'Unassigned Leads', value: overviewFilteredLeads.filter((lead) => !lead.assignedToId).length, icon: <UserPlus className="w-4 h-4 text-cyan-400" />, detail: 'unassigned' as const },
          { label: 'Overdue Leads', value: overviewOverdueLeads.length, icon: <AlertTriangle className="w-4 h-4 text-amber-400" />, detail: 'overdue' as const },
          { label: 'Closed Leads', value: overviewFilteredLeads.filter((lead) => lead.status === 'Lead Closed').length, icon: <CheckCircle2 className="w-4 h-4 text-slate-400" />, detail: 'closed' as const },
          { label: 'Pending Follow-ups', value: pendingOverviewFollowUps.length, icon: <CalendarClock className="w-4 h-4 text-purple-400" />, detail: 'pending-followups' as const },
        ];

    if (overviewDetail) {
      const selectedStat = overviewStats.find((stat) => stat.detail === overviewDetail);
      const detailLeads = overviewDetail === 'unassigned'
        ? overviewFilteredLeads.filter((lead) => !lead.assignedToId)
        : overviewDetail === 'overdue'
          ? overviewOverdueLeads
          : overviewDetail === 'closed'
            ? overviewFilteredLeads.filter((lead) => lead.status === 'Lead Closed')
          : overviewFilteredLeads;

      return (
        <div className="space-y-5">
          <button
            type="button"
            onClick={() => setOverviewDetail(null)}
            className="inline-flex items-center gap-2 rounded-lg border border-[#1E293B] bg-[#111827] px-3 py-2 text-xs font-medium text-white transition-colors hover:border-[#3B82F6]/60"
          >
            <ChevronLeft className="h-4 w-4" />
            Back to overview
          </button>

          <div className="flex flex-col gap-3 rounded-xl border border-[#1E293B] bg-[#111827] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-xl font-semibold text-white">{selectedStat?.label}</h1>
              <p className="mt-1 text-xs text-[#94A3B8]">
                {overviewDetail === 'pending-followups'
                  ? 'Upcoming follow-ups for the selected projects and team member; future reminders are not hidden by the date range.'
                  : overviewDetail === 'overdue'
                    ? 'Overdue follow-ups are included regardless of when the lead was first added.'
                    : 'Details use the project, team member, and date filters selected on Home.'}
              </p>
            </div>
            <div className="text-3xl font-bold text-white">
              {overviewDetail === 'team' ? teamDetailMembers.length : selectedStat?.value ?? 0}
            </div>
          </div>

          {overviewDetail === 'projects' && (
            <section className="overflow-hidden rounded-xl border border-[#1E293B] bg-[#111827]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-xs">
                  <thead className="bg-[#0B1020] text-[#94A3B8]">
                    <tr>
                      {[
                        'Project',
                        'Location',
                        'Status',
                        ...(!isSalesExecutiveOnly ? ['Team members'] : []),
                        'Leads',
                        'New leads',
                        'Interested',
                        '',
                      ].map((heading) => (
                        <th key={heading || 'action'} className="whitespace-nowrap px-4 py-3 font-medium">{heading}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E293B] text-[#E2E8F0]">
                    {overviewVisibleProjects.map((project) => {
                      const projectLeads = overviewFilteredLeads.filter((lead) => lead.projectId === project.id);
                      const projectMembers = overviewFilteredTeam.filter((member) =>
                        member.memberships.some(
                          (membership) => membership.projectId === project.id && membership.role !== 'Admin'
                        )
                      );
                      return (
                        <tr key={project.id}>
                          <td className="px-4 py-3 font-medium text-white">{project.name}</td>
                          <td className="px-4 py-3">{project.location}</td>
                          <td className="px-4 py-3">{project.status}</td>
                          {!isSalesExecutiveOnly && <td className="px-4 py-3">{projectMembers.length}</td>}
                          <td className="px-4 py-3">{projectLeads.length}</td>
                          <td className="px-4 py-3">{projectLeads.filter((lead) => lead.status === 'New / Not Contacted').length}</td>
                          <td className="px-4 py-3">{projectLeads.filter((lead) => lead.status === 'Interested').length}</td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => {
                                handleSelectProjectWorkspace(project.id);
                                setActiveRoute('dashboard');
                              }}
                              className="whitespace-nowrap rounded-lg bg-[#2563EB] px-3 py-2 text-[11px] font-medium text-white hover:bg-[#3B82F6]"
                            >
                              Open workspace
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {overviewVisibleProjects.length === 0 && (
                      <tr><td colSpan={isSalesExecutiveOnly ? 7 : 8} className="px-4 py-8 text-center text-[#94A3B8]">No projects match these filters.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {overviewDetail === 'team' && (
            <section className="overflow-hidden rounded-xl border border-[#1E293B] bg-[#111827]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B] p-4">
                <fieldset className="flex items-center gap-4">
                  <legend className="mr-3 inline text-xs font-medium text-[#94A3B8]">Show members</legend>
                  {(['Active', 'Inactive'] as const).map((status) => (
                    <label key={status} className="inline-flex cursor-pointer items-center gap-2 text-xs text-white">
                      <input
                        type="radio"
                        name="team-member-status-filter"
                        value={status}
                        checked={teamStatusFilter === status}
                        onChange={() => setTeamStatusFilter(status)}
                        className="accent-blue-500"
                      />
                      {status}
                    </label>
                  ))}
                </fieldset>
                <span className="text-[11px] text-[#64748B]">Inactive members cannot sign in; their memberships are retained.</span>
              </div>
              {memberStatusError && (
                <p role="alert" className="border-b border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
                  {memberStatusError}
                </p>
              )}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-xs">
                  <thead className="bg-[#0B1020] text-[#94A3B8]">
                    <tr>
                      {['Team member', 'Email', 'Phone', 'Projects', 'Assigned leads', 'Status', 'Actions'].map((heading) => (
                        <th key={heading} className="whitespace-nowrap px-4 py-3 font-medium">{heading}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E293B] text-[#E2E8F0]">
                    {teamDetailMembers.map((member) => {
                      const canManageMember = member.id !== currentUserId &&
                        member.memberships.length > 0 &&
                        member.memberships.every((membership) =>
                          currentUser.memberships.some(
                            (currentMembership) =>
                              currentMembership.projectId === membership.projectId &&
                              currentMembership.role === 'Admin'
                          )
                        );
                      const memberProjects = accessibleProjects
                        .filter((project) =>
                          overviewProjectIds.has(project.id) &&
                          member.memberships.some(
                            (membership) => membership.projectId === project.id && membership.role !== 'Admin'
                          )
                        )
                        .map((project) => project.name);
                      return (
                        <tr key={member.id}>
                          <td className="px-4 py-3 font-medium text-white">{member.name}</td>
                          <td className="px-4 py-3">{member.email}</td>
                          <td className="px-4 py-3">{member.phone}</td>
                          <td className="px-4 py-3">{memberProjects.join(' / ') || '—'}</td>
                          <td className="px-4 py-3">{overviewFilteredLeads.filter((lead) => lead.assignedToId === member.id).length}</td>
                          <td className="px-4 py-3">
                            <fieldset className="flex items-center gap-3" aria-label={`Set ${member.name} status`}>
                              {(['Active', 'Inactive'] as const).map((status) => (
                                <label key={status} className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] ${canManageMember ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'}`}>
                                  <input
                                    type="radio"
                                    name={`member-status-${member.id}`}
                                    value={status}
                                    checked={status === 'Inactive' ? member.availability === 'Deactivated' : member.availability !== 'Deactivated'}
                                    disabled={!canManageMember || memberStatusUpdating === member.id}
                                    onChange={() => {
                                      void updateTeamMemberStatus(member, status);
                                    }}
                                    className="accent-blue-500"
                                  />
                                  {status}
                                </label>
                              ))}
                            </fieldset>
                          </td>
                          <td className="px-4 py-3">
                            {canManageMember ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteTeamMemberError(null);
                                  setDeleteTeamMemberConfirm(member);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-medium text-rose-300 transition-colors hover:bg-rose-500/20"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete
                              </button>
                            ) : '—'}
                          </td>
                        </tr>
                      );
                    })}
                    {teamDetailMembers.length === 0 && (
                      <tr><td colSpan={7} className="px-4 py-8 text-center text-[#94A3B8]">No team members match these filters.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {(overviewDetail === 'leads' || overviewDetail === 'unassigned' || overviewDetail === 'overdue' || overviewDetail === 'closed') && (
            <section className="overflow-hidden rounded-xl border border-[#1E293B] bg-[#111827]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1000px] text-left text-xs">
                  <thead className="bg-[#0B1020] text-[#94A3B8]">
                    <tr>
                      {['Lead', 'Project', 'Sales person', 'Status', 'Phone', 'Email', 'Date added'].map((heading) => (
                        <th key={heading} className="whitespace-nowrap px-4 py-3 font-medium">{heading}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E293B] text-[#E2E8F0]">
                    {detailLeads.map((lead) => (
                      <tr key={`${lead.projectId}:${lead.id}`}>
                        <td className="px-4 py-3 font-medium text-white">{lead.name}</td>
                        <td className="px-4 py-3">{accessibleProjects.find((project) => project.id === lead.projectId)?.name || 'Unknown project'}</td>
                        <td className="px-4 py-3">{overviewTeam.find((member) => member.id === lead.assignedToId)?.name || 'Unassigned'}</td>
                        <td className="px-4 py-3">{lead.status}</td>
                        <td className="px-4 py-3">{lead.phone}</td>
                        <td className="px-4 py-3">{lead.email}</td>
                        <td className="whitespace-nowrap px-4 py-3">{formatDateTime(lead.dateAdded)}</td>
                      </tr>
                    ))}
                    {detailLeads.length === 0 && (
                      <tr><td colSpan={7} className="px-4 py-8 text-center text-[#94A3B8]">No leads match these filters.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {overviewDetail === 'pending-followups' && (
            <section className="overflow-hidden rounded-xl border border-[#1E293B] bg-[#111827]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-xs">
                  <thead className="bg-[#0B1020] text-[#94A3B8]">
                    <tr>
                      {['Lead', 'Project', 'Assigned to', 'Type', 'Scheduled for', 'Notes'].map((heading) => (
                        <th key={heading} className="whitespace-nowrap px-4 py-3 font-medium">{heading}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E293B] text-[#E2E8F0]">
                    {pendingOverviewFollowUps.map((followUp) => (
                      <tr key={`${followUp.projectId}:${followUp.id}`}>
                        <td className="px-4 py-3 font-medium text-white">
                          {overviewLeads.find((lead) => lead.id === followUp.leadId && lead.projectId === followUp.projectId)?.name || 'Lead unavailable'}
                        </td>
                        <td className="px-4 py-3">{accessibleProjects.find((project) => project.id === followUp.projectId)?.name || 'Unknown project'}</td>
                        <td className="px-4 py-3">{overviewTeam.find((member) => member.id === followUp.assignedToId)?.name || 'Unassigned'}</td>
                        <td className="px-4 py-3">{followUp.type}</td>
                        <td className="whitespace-nowrap px-4 py-3">{formatDateTime(followUp.scheduledFor)}</td>
                        <td className="px-4 py-3">{followUp.notes || '—'}</td>
                      </tr>
                    ))}
                    {pendingOverviewFollowUps.length === 0 && (
                      <tr><td colSpan={6} className="px-4 py-8 text-center text-[#94A3B8]">No pending follow-ups match these filters.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-white">
              {hasSelectedWorkspace ? 'My Authorized Project Workspaces' : 'Choose a project'} ({accessibleProjects.length})
            </h1>
            <p className="text-xs sm:text-sm text-[#94A3B8] mt-0.5">
              Logged in as <strong className="text-white">{currentUser.name}</strong> · Select a workspace to open its dashboard
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {accessibleProjects.length > 0 && (
              <select
                aria-label="Select project workspace"
                value={activeProjectId}
                onChange={(event) => {
                  if (event.target.value) handleSelectProjectWorkspace(event.target.value);
                }}
                className="rounded-lg border border-[#1E293B] bg-[#111827] px-3 py-2 text-xs text-white"
              >
                <option value="" disabled>Select a project...</option>
                {accessibleProjects.map((project) => (
                  <option key={project.id} value={project.id}>{project.name}</option>
                ))}
              </select>
            )}
            {canCreateProjects && (
              <button
                onClick={() => setProjectModalState({ mode: 'create' })}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-white text-xs font-medium transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add New Project
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-[#1E293B] bg-[#111827] p-3">
          <label className="flex flex-col gap-1 text-[10px] font-medium text-[#94A3B8]">
            Project filter
            <select
              value={overviewProjectFilter}
              onChange={(event) => {
                setOverviewProjectFilter(event.target.value);
                setOverviewMemberFilter('ALL');
              }}
              className="min-w-40 rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2 text-xs text-white"
            >
              <option value="ALL">All accessible projects</option>
              {accessibleProjects.map((project) => (
                <option key={project.id} value={project.id}>{project.name}</option>
              ))}
            </select>
          </label>
          {!isSalesExecutiveOnly && (
            <label className="flex flex-col gap-1 text-[10px] font-medium text-[#94A3B8]">
              Team member
              <select
                value={overviewMemberFilter}
                onChange={(event) => setOverviewMemberFilter(event.target.value)}
                className="min-w-40 rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2 text-xs text-white"
              >
                <option value="ALL">All team members</option>
                {overviewTeam
                  .filter((member) => member.memberships.some(
                    (membership) => overviewProjectIds.has(membership.projectId) && membership.role !== 'Admin'
                  ))
                  .map((member) => (
                    <option key={member.id} value={member.id}>{member.name}</option>
                  ))}
              </select>
            </label>
          )}
          <div className="flex flex-col gap-1 text-[10px] font-medium text-[#94A3B8]">
            Date range
            <DateRangeFilterControl
              value={datePreset}
              onChange={setDatePreset}
              customStart={customStartDate}
              customEnd={customEndDate}
              onCustomChange={(start, end) => {
                setCustomStartDate(start);
                setCustomEndDate(end);
              }}
            />
          </div>
        </div>

        <section className="space-y-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              {isSalesExecutiveOnly ? 'My sales overview' : 'All-workspace overview'}
            </h2>
            <p className="text-xs text-[#94A3B8]">
              {isSalesExecutiveOnly
                ? 'Your assigned leads and follow-ups across your project workspaces.'
                : 'Lead, team, and workflow details across projects available to your account.'}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
            {overviewStats.map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-[#1E293B] bg-[#111827] p-4 text-left"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#94A3B8]">{stat.label}</span>
                  {stat.icon}
                </div>
                <div className="mt-2 text-2xl font-bold text-white">{stat.value}</div>
              </div>
            ))}
          </div>

          <section className="overflow-hidden rounded-xl border border-[#1E293B] bg-[#111827]">
            <div className="border-b border-[#1E293B] p-4">
              <h3 className="text-sm font-semibold text-white">
                {isSalesExecutiveOnly ? 'My project performance' : 'Team & project performance'}
              </h3>
              <p className="text-[11px] text-[#94A3B8]">
                {isSalesExecutiveOnly
                  ? 'Counts include only your assigned leads and site visits for the selected filters.'
                  : 'Counts follow the selected project, member, and date filters.'}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1100px] text-left text-[11px]">
                <thead className="bg-[#0B1020] text-[#94A3B8]">
                  <tr>
                    {['Team', 'Project', 'New leads', 'Over due', 'Not interested', 'Interest', 'Visit schedule', 'Visit done', 'Lead closed', 'Total leads'].map((heading) => (
                      <th key={heading} className="whitespace-nowrap px-3 py-3 font-medium">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B] text-[#E2E8F0]">
                  {overviewPerformanceRows.map((row) => (
                    <tr key={row.key} className="hover:bg-white/[0.02]">
                      <td className="whitespace-nowrap px-3 py-3 font-medium text-white">{row.team}</td>
                      <td className="min-w-[180px] px-3 py-3">{row.project}</td>
                      <td className="px-3 py-3">{row.newLeads}</td>
                      <td className="px-3 py-3">{row.overdue}</td>
                      <td className="px-3 py-3">{row.notInterested}</td>
                      <td className="px-3 py-3">{row.interested}</td>
                      <td className="px-3 py-3">{row.visitsScheduled}</td>
                      <td className="px-3 py-3">{row.visitsDone}</td>
                      <td className="px-3 py-3">{row.closed}</td>
                      <td className="px-3 py-3 font-semibold text-white">{row.totalLeads}</td>
                    </tr>
                  ))}
                  {overviewPerformanceRows.length === 0 && (
                    <tr>
                      <td colSpan={10} className="px-4 py-8 text-center text-[#94A3B8]">
                        No team or lead data matches these filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <section className="rounded-xl border border-[#1E293B] bg-[#111827] p-4 xl:col-span-8">
              <div className="mb-3">
                <h3 className="text-sm font-semibold text-white">Sales activity</h3>
                <p className="text-[11px] text-[#94A3B8]">Leads added and currently interested leads for the selected filters.</p>
              </div>
              <div className="h-64">
              {overviewFilteredLeads.length > 0 && overviewSalesSeries.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overviewSalesSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis dataKey="period" interval="preserveStartEnd" stroke="#94A3B8" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis allowDecimals={false} width={32} stroke="#94A3B8" fontSize={10} tickLine={false} axisLine={false} />
                    <Tooltip
                      cursor={{ fill: '#1E293B', opacity: 0.45 }}
                      contentStyle={{ backgroundColor: '#0B1020', borderColor: '#334155', borderRadius: '8px', fontSize: '12px', color: '#fff' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="leads" name="Leads added" fill="#3B82F6" radius={[4, 4, 0, 0]} maxBarSize={36} />
                    <Bar dataKey="interested" name="Interested" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-[#94A3B8]">
                  No lead activity in this filter range.
                </div>
              )}
              </div>
            </section>

            <section className="rounded-xl border border-[#1E293B] bg-[#111827] p-4 xl:col-span-4">
              <div className="mb-3">
                <h3 className="text-sm font-semibold text-white">Lead workflow</h3>
                <p className="text-[11px] text-[#94A3B8]">Status totals for the selected filters.</p>
              </div>
              <div className="space-y-3">
                {overviewStatuses.map((status) => {
                  const count = overviewFilteredLeads.filter((lead) => lead.status === status).length;
                  const percent = overviewFilteredLeads.length ? (count / overviewFilteredLeads.length) * 100 : 0;
                  return (
                    <div key={status}>
                      <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-[#CBD5E1]">{status}</span>
                        <span className="font-semibold text-white">{count}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-[#1E293B]">
                        <div className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#00C8FF]" style={{ width: `${percent}%` }} />
                      </div>
                    </div>
                  );
                })}
                {overviewFilteredLeads.length === 0 && (
                  <p className="text-xs text-[#94A3B8]">No leads in this filter range.</p>
                )}
              </div>
            </section>
          </div>
        </section>

        {!isSalesExecutiveOnly && (
          <div className="grid grid-cols-1 gap-5">
          <section className="rounded-xl border border-[#1E293B] bg-[#111827] overflow-hidden">
            <div className="border-b border-[#1E293B] p-4">
              <h3 className="text-sm font-semibold text-white">Team across projects ({overviewFilteredTeam.length})</h3>
              <p className="text-[11px] text-[#94A3B8]">Assigned lead totals reflect the selected date and project filters.</p>
            </div>
            <div className="grid max-h-[34rem] grid-cols-1 gap-3 overflow-y-auto p-4 sm:grid-cols-2 xl:grid-cols-3">
              {overviewFilteredTeam.map((member) => {
                const memberProjects = member.memberships
                  .filter((membership) => overviewProjectIds.has(membership.projectId) && membership.role !== 'Admin')
                  .map((membership) => {
                    const project = accessibleProjects.find((item) => item.id === membership.projectId);
                    return project ? `${project.name} · ${membership.role}` : null;
                  })
                  .filter((value): value is string => value !== null);
                const memberLeadCount = overviewFilteredLeads.filter((lead) => lead.assignedToId === member.id).length;
                return (
                  <div key={member.id} className="rounded-lg border border-[#1E293B] bg-[#0B1020] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-white">{member.name}</div>
                        <div className="truncate text-[10px] text-[#94A3B8]">{member.email} · {member.phone}</div>
                      </div>
                      <AvailabilityBadge status={member.availability} />
                    </div>
                    <div className="mt-2 space-y-1">
                      {memberProjects.map((projectRole) => (
                        <div key={projectRole} className="text-[10px] text-[#00C8FF]">{projectRole}</div>
                      ))}
                      <div className="text-[10px] text-[#94A3B8]">{memberLeadCount} assigned leads in range</div>
                    </div>
                  </div>
                );
              })}
              {overviewFilteredTeam.length === 0 && <p className="p-2 text-xs text-[#94A3B8]">No team members match these filters.</p>}
            </div>
          </section>
          </div>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <section className="rounded-xl border border-[#1E293B] bg-[#111827] overflow-hidden">
            <div className="border-b border-[#1E293B] p-4">
            <h3 className="text-sm font-semibold text-white">
              {isSalesExecutiveOnly ? 'My follow-up workflow' : `Follow-up workflow (${pendingOverviewFollowUps.length} pending)`}
            </h3>
            <p className="text-[11px] text-[#94A3B8]">
              {isSalesExecutiveOnly ? 'Your upcoming and overdue follow-ups.' : 'Upcoming and overdue follow-ups across accessible projects.'}
            </p>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-[#1E293B]">
              {pendingOverviewFollowUps.slice(0, 12).map((followUp) => {
                const lead = overviewLeads.find((item) => item.id === followUp.leadId && item.projectId === followUp.projectId);
                const project = accessibleProjects.find((item) => item.id === followUp.projectId);
                const assignee = overviewTeam.find((member) => member.id === followUp.assignedToId);
                return (
                  <div key={`${followUp.projectId}:${followUp.id}`} className="p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white">{lead?.name || 'Lead unavailable'} · {followUp.type}</div>
                        <div className="mt-1 text-[10px] text-[#94A3B8]">
                          {project?.name || 'Unknown project'} · {assignee?.name || 'Unassigned'}
                        </div>
                        {followUp.notes && <div className="mt-1 text-[10px] text-[#64748B]">{followUp.notes}</div>}
                      </div>
                      <time className="shrink-0 text-[10px] text-[#00C8FF]">{formatDateTime(followUp.scheduledFor)}</time>
                    </div>
                  </div>
                );
              })}
              {pendingOverviewFollowUps.length === 0 && <p className="p-4 text-xs text-[#94A3B8]">No pending follow-ups.</p>}
            </div>
          </section>

          <section className="rounded-xl border border-[#1E293B] bg-[#111827] overflow-hidden">
            <div className="border-b border-[#1E293B] p-4">
              <h3 className="text-sm font-semibold text-white">
                {isSalesExecutiveOnly ? 'My recent activity' : 'Recent workflow activity'}
              </h3>
              <p className="text-[11px] text-[#94A3B8]">
                {isSalesExecutiveOnly ? 'Latest updates on your assigned leads.' : 'Latest lead updates across accessible projects.'}
              </p>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-[#1E293B]">
              {overviewFilteredActivities.slice(0, 12).map((activity) => {
                const project = accessibleProjects.find((item) => item.id === activity.projectId);
                return (
                  <div key={`${activity.projectId}:${activity.id}`} className="p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white">{activity.title}</div>
                        <div className="mt-1 text-[10px] text-[#94A3B8]">{project?.name || 'Unknown project'} · {activity.actorName}</div>
                        <p className="mt-1 text-[10px] text-[#64748B]">{activity.description}</p>
                      </div>
                      <time className="shrink-0 text-[10px] text-[#94A3B8]">{formatDateTime(activity.timestamp)}</time>
                    </div>
                  </div>
                );
              })}
              {overviewFilteredActivities.length === 0 && <p className="p-4 text-xs text-[#94A3B8]">No workflow activity matches these filters.</p>}
            </div>
          </section>
        </div>

        <div>
          <h2 className="mb-3 text-base font-semibold text-white">Open a project workspace</h2>
          <p className="mb-4 text-xs text-[#94A3B8]">Choose a project to open its project-specific dashboard and tools.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {overviewVisibleProjects.map((project) => {
            const pLeads = overviewFilteredLeads.filter((l) => l.projectId === project.id);
            const pInterested = pLeads.filter((l) => l.status === 'Interested').length;
            const pNew = pLeads.filter((l) => l.status === 'New / Not Contacted').length;
            const pPendingFollowUps = overviewUpcomingFollowUps.filter(
              (followUp) => followUp.projectId === project.id
            ).length;
            const pTeamCount = team.filter((m) => m.memberships.some((mem) => mem.projectId === project.id)).length;
            const userRoleHere = currentUser.memberships.find((m) => m.projectId === project.id)?.role || 'Sales Executive';
            const isCurrentActive = project.id === activeProjectId;
            const canEditThisProject = userRoleHere === 'Admin';

            return (
              <div
                key={project.id}
                className={`bg-[#111827] border rounded-xl p-5 transition-all flex flex-col justify-between ${
                  isCurrentActive
                    ? 'border-[#2563EB] ring-1 ring-[#2563EB]/40'
                    : 'border-[#1E293B] hover:border-[#3B82F6]/50'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div
                      onClick={() => {
                        handleSelectProjectWorkspace(project.id);
                        setActiveRoute('dashboard');
                      }}
                      className="flex items-start gap-3.5 cursor-pointer"
                    >
                      <ProjectEmblem iconKey={project.iconKey} gradient={project.accentGradient} size="lg" />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-white">{project.name}</h3>
                          {isCurrentActive && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#2563EB] text-white font-semibold">
                              Active Workspace
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#94A3B8] mt-1 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#3B82F6]" />
                          {project.location}
                        </p>
                        <div className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-[#00C8FF] font-medium">
                          Your Role: {userRoleHere}
                        </div>
                      </div>
                    </div>

                    {canEditThisProject && (
                      <div className="flex items-center gap-1">
                        <button
                          title="Edit / Rename Project"
                          onClick={() => setProjectModalState({ mode: 'edit', project })}
                          className="p-1.5 rounded-lg bg-[#0B1020] hover:bg-[#1E293B] border border-[#1E293B] text-[#94A3B8] hover:text-white transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {accessibleProjects.length > 1 && (
                          <button
                            title="Delete Project"
                            onClick={() => setDeleteProjectConfirm(project)}
                            className="p-1.5 rounded-lg bg-[#0B1020] hover:bg-rose-500/15 border border-[#1E293B] text-[#94A3B8] hover:text-rose-400 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Metrics Grid */}
                  <div className={`grid ${isSalesExecutiveOnly ? 'grid-cols-3' : 'grid-cols-4'} gap-2.5 mt-4 pt-4 border-t border-[#1E293B]`}>
                    <div className="bg-[#0B1020] border border-[#1E293B] rounded-lg p-2.5 text-center">
                      <div className="text-sm font-bold text-white">{pLeads.length}</div>
                      <div className="text-[10px] text-[#94A3B8] mt-0.5">Total Leads</div>
                    </div>
                    <div className="bg-[#0B1020] border border-[#1E293B] rounded-lg p-2.5 text-center">
                      <div className="text-sm font-bold text-emerald-400">{pInterested}</div>
                      <div className="text-[10px] text-[#94A3B8] mt-0.5">Interested</div>
                    </div>
                    <div className="bg-[#0B1020] border border-[#1E293B] rounded-lg p-2.5 text-center">
                      <div className="text-sm font-bold text-[#00C8FF]">{pNew}</div>
                      <div className="text-[10px] text-[#94A3B8] mt-0.5">New Leads</div>
                    </div>
                    {isSalesExecutiveOnly ? (
                      <div className="bg-[#0B1020] border border-[#1E293B] rounded-lg p-2.5 text-center">
                        <div className="text-sm font-bold text-white">{pPendingFollowUps}</div>
                        <div className="text-[10px] text-[#94A3B8] mt-0.5">Your Follow-ups</div>
                      </div>
                    ) : (
                      <div className="bg-[#0B1020] border border-[#1E293B] rounded-lg p-2.5 text-center">
                        <div className="text-sm font-bold text-white">{pTeamCount}</div>
                        <div className="text-[10px] text-[#94A3B8] mt-0.5">Squad Size</div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[#1E293B] flex items-center justify-between">
                  <span className="text-[11px] text-[#94A3B8]">
                    Routing: <strong className="text-white">{project.distributionMode}</strong> · SLA: {project.slaMinutes}m
                  </span>
                  <button
                    onClick={() => {
                      handleSelectProjectWorkspace(project.id);
                      setActiveRoute('dashboard');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      isCurrentActive
                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        : 'bg-[#2563EB] hover:bg-[#3B82F6] text-white'
                    }`}
                  >
                    {isCurrentActive ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Active Workspace
                      </>
                    ) : (
                      <>
                        {hasSelectedWorkspace ? 'Switch Workspace' : 'Open Workspace'} <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // ==========================================================================
  // CRM-WIDE TEAM MANAGEMENT (ADMIN ONLY)
  // ==========================================================================

  const renderCrmTeamManagement = () => (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-white">CRM Team Members</h1>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Manage status or remove other members when you are an admin of every project they belong to.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCrmInviteModalOpen(true)}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-[#C5A059] px-4 py-2 text-xs font-medium text-[#080B12] transition-colors hover:bg-[#D8BD8F]"
        >
          <UserPlus className="h-4 w-4" />
          Add Team Member
        </button>
      </div>

      <section className="overflow-hidden rounded-xl border border-[#1E293B] bg-[#111827]">
        <div className="border-b border-[#1E293B] px-4 py-3">
          <h2 className="text-sm font-semibold text-white">Team across your projects ({crmTeamMembers.length})</h2>
        </div>
        {memberStatusError && (
          <p role="alert" className="border-b border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
            {memberStatusError}
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead className="bg-[#0B1020] text-[#94A3B8]">
              <tr>
                {['Name', 'Email', 'Phone', 'Project access', 'Status', 'Actions'].map((heading) => (
                  <th key={heading} className="whitespace-nowrap px-4 py-3 font-medium">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B] text-[#E2E8F0]">
              {crmTeamMembers.map((member) => {
                const memberships = member.memberships.filter((membership) =>
                  crmAdminProjectIds.has(membership.projectId)
                );
                const isOwnAccount = member.id === currentUserId;
                const hasAdminAccessToAllProjects = member.memberships.length > 0 &&
                  member.memberships.every((membership) => crmAdminProjectIds.has(membership.projectId));
                const canManageMember = !isOwnAccount &&
                  hasAdminAccessToAllProjects;
                return (
                  <tr key={member.id}>
                    <td className="px-4 py-3 font-medium text-white">{member.name}</td>
                    <td className="px-4 py-3">{member.email}</td>
                    <td className="px-4 py-3">{member.phone || '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {memberships.map((membership) => {
                          const project = crmAdminProjects.find((item) => item.id === membership.projectId);
                          return (
                            <span key={membership.projectId} className="rounded-md border border-[#1E293B] bg-[#0B1020] px-2 py-1 text-[10px]">
                              {project?.name || 'Project'} · {membership.role}
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <fieldset
                        className={`flex items-center gap-3 ${canManageMember ? '' : 'opacity-50'}`}
                        aria-label={`Set ${member.name} status`}
                        title={isOwnAccount ? 'You cannot change your own account status.' : undefined}
                      >
                        {(['Active', 'Inactive'] as const).map((status) => (
                          <label
                            key={status}
                            className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] ${
                              canManageMember ? 'cursor-pointer' : 'cursor-not-allowed'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`crm-member-status-${member.id}`}
                              value={status}
                              checked={status === 'Inactive'
                                ? member.availability === 'Deactivated'
                                : member.availability !== 'Deactivated'}
                              disabled={!canManageMember || memberStatusUpdating === member.id}
                              onChange={() => { void updateTeamMemberStatus(member, status); }}
                              className="accent-blue-500"
                            />
                            {status}
                          </label>
                        ))}
                      </fieldset>
                    </td>
                    <td className="px-4 py-3">
                      {isOwnAccount ? (
                        <span className="text-[10px] text-[#64748B]">Current account</span>
                      ) : canManageMember ? (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteTeamMemberError(null);
                            setDeleteTeamMemberConfirm(member);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-medium text-rose-300 transition-colors hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      ) : (
                        <span className="text-[10px] text-[#64748B]">
                          Admin access required for all projects
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {crmTeamMembers.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#94A3B8]">No team members found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );

  // ==========================================================================
  // PROJECT-SCOPED TEAM MANAGEMENT PAGE
  // ==========================================================================

  const renderTeamManagement = () => {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-white">
              {activeProject.name} — Team & Capacity Roster ({projectTeam.length})
            </h1>
            <p className="text-xs sm:text-sm text-[#94A3B8] mt-0.5">
              Advisors assigned to <strong className="text-white">{activeProject.name}</strong> · Isolated from other project teams
            </p>
          </div>
          {canManageProject && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setExistingTeamMemberModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#1E293B] bg-[#0B1020] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E293B]"
              >
                <UserCheck className="h-4 w-4 text-[#00C8FF]" />
                Add Member
              </button>
              <button
                type="button"
                onClick={() => setMemberModalState({ mode: 'add' })}
                className="inline-flex items-center gap-2 rounded-lg bg-[#C5A059] px-4 py-2 text-xs font-medium text-[#080B12] transition-colors hover:bg-[#D8BD8F]"
              >
                <UserPlus className="h-4 w-4" />
                Add New Member
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {projectTeam.map((member) => {
            const assignedLeadsInProject = projectLeads.filter((l) => l.assignedToId === member.id);
            const interestedLeadsInProject = assignedLeadsInProject.filter((l) => l.status === 'Interested');
            const perfPct = assignedLeadsInProject.length
              ? Math.round((interestedLeadsInProject.length / assignedLeadsInProject.length) * 100)
              : 0;
            const roleInActiveProject =
              member.memberships.find((m) => m.projectId === activeProject.id)?.role || 'Sales Executive';

            return (
              <div
                key={member.id}
                className="bg-[#111827] border border-[#1E293B] rounded-xl p-5 flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2563EB]/30 to-[#00C8FF]/20 border border-[#3B82F6]/30 flex items-center justify-center text-sm font-bold text-white">
                        {member.avatarInitials}
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-white">{member.name}</h3>
                        <span className="text-[11px] text-[#00C8FF] font-medium">
                          {roleInActiveProject} · {activeProject.name}
                        </span>
                      </div>
                    </div>

                    {canManageProject ? (
                      <div className="flex items-center gap-1.5">
                        <select
                          value={member.availability}
                          onChange={(e) => {
                            const newAvail = e.target.value as AvailabilityStatus;
                            setTeam((prev) =>
                              prev.map((m) => (m.id === member.id ? { ...m, availability: newAvail } : m))
                            );
                            triggerToast(`${member.name} availability set to ${newAvail}`);
                          }}
                          className="bg-[#0B1020] border border-[#1E293B] text-xs text-white rounded-lg px-2 py-1 focus:outline-none focus:border-[#2563EB]"
                        >
                          {(['Active', 'Absent', 'On Leave', 'Deactivated'] as AvailabilityStatus[]).map((st) => (
                            <option key={st} value={st} className="bg-[#0B1020]">
                              {st}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={() => setMemberModalState({ mode: 'edit', member })}
                          type="button"
                          aria-label={`Edit ${member.name}`}
                          title={`Edit ${member.name}`}
                          className="p-1.5 rounded-lg bg-[#0B1020] hover:bg-[#1E293B] border border-[#1E293B] text-[#94A3B8] hover:text-white"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {activeRoleInProject === 'Admin' && (
                          <button
                            type="button"
                            onClick={() => setResetPasswordMember(member)}
                            aria-label={`Reset ${member.name}'s password`}
                            title={`Reset ${member.name}'s password`}
                            className="p-1.5 rounded-lg bg-[#0B1020] hover:bg-[#1E293B] border border-[#1E293B] text-[#94A3B8] hover:text-[#00C8FF]"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {member.id !== currentUserId && (
                          <button
                            type="button"
                            onClick={() => setRemoveMemberConfirm(member)}
                            aria-label={`Remove ${member.name} from ${activeProject.name}`}
                            title={`Remove from ${activeProject.name}`}
                            className="p-1.5 rounded-lg bg-[#0B1020] hover:bg-rose-500/15 border border-[#1E293B] text-rose-400 hover:border-rose-500/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <AvailabilityBadge status={member.availability} />
                    )}
                  </div>

                  <div className="mt-3 space-y-1 text-xs text-[#94A3B8]">
                    <div className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-[#64748B]" /> {member.email}
                    </div>
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-[#64748B]" /> {member.phone}
                    </div>
                  </div>
                </div>

                {/* Bottom Project-Isolated Stats Bar */}
                <div className="pt-3 border-t border-[#1E293B]">
                  <div className="grid grid-cols-3 gap-2 text-center mb-2.5">
                    <div className="bg-[#0B1020] rounded-lg p-2 border border-[#1E293B]">
                      <div className="text-xs font-bold text-white">{assignedLeadsInProject.length}</div>
                      <div className="text-[10px] text-[#94A3B8]">Project Leads</div>
                    </div>
                    <div className="bg-[#0B1020] rounded-lg p-2 border border-[#1E293B]">
                      <div className="text-xs font-bold text-emerald-400">{interestedLeadsInProject.length}</div>
                      <div className="text-[10px] text-[#94A3B8]">Interested</div>
                    </div>
                    <div className="bg-[#0B1020] rounded-lg p-2 border border-[#1E293B]">
                      <div className="text-xs font-bold text-[#00C8FF]">{perfPct}%</div>
                      <div className="text-[10px] text-[#94A3B8]">Conversion</div>
                    </div>
                  </div>
                  <div className="w-full h-1.5 bg-[#1E293B] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#2563EB] to-[#00C8FF]"
                      style={{ width: `${Math.max(perfPct, 10)}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // ==========================================================================
  // PROJECT-SCOPED TEAM LEADER HUB & LEAD ESCALATION UI
  // ==========================================================================

  const renderTeamLeaderWorkspace = () => {
    if (!canManageProject) {
      return (
        <div className="bg-[#111827] border border-[#1E293B] rounded-xl p-8 text-center max-w-lg mx-auto my-12 space-y-3">
          <ShieldAlert className="w-10 h-10 text-amber-400 mx-auto" />
          <h2 className="text-base font-semibold text-white">Team Leader Access Restricted</h2>
          <p className="text-xs text-[#94A3B8]">
            You are assigned as <strong className="text-white">{activeRoleInProject}</strong> in{' '}
            <strong className="text-white">{activeProject.name}</strong>. Switch to a project where you hold Team Leader or Admin permissions.
          </p>
        </div>
      );
    }

    const escalatedLeads = projectLeads.filter(
      (lead) => lead.isEscalated || lead.isOverdue || overdueFollowUpLeadIds.has(lead.id)
    );
    const unassignedLeads = projectLeads.filter((l) => !l.assignedToId);

    const employeeDistributionData = projectTeam.map((m) => {
      const mLeads = projectLeads.filter((l) => l.assignedToId === m.id);
      return {
        name: m.name.split(' ')[0],
        Interested: mLeads.filter((l) => l.status === 'Interested').length,
        New: mLeads.filter((l) => l.status === 'New / Not Contacted').length,
        FollowUp: mLeads.filter((l) => l.status === 'Not Picked' || l.status === 'Cannot Reach').length,
        Closed: mLeads.filter((l) => l.status === 'Not Interested').length,
      };
    });

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-[#2563EB]/15 border border-[#2563EB]/30 text-[#00C8FF] text-[11px] font-medium mb-1">
              <Shield className="w-3 h-3" /> {activeProject.name} · Team Leader Command Hub
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold text-white">
              {activeProject.name} — Supervision & SLA Escalations
            </h1>
            <p className="text-xs sm:text-sm text-[#94A3B8] mt-0.5">
              Strictly isolated supervision for {activeProject.name} ({activeRoleInProject})
            </p>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
            { label: 'Project Leads', val: projectLeads.length, color: 'text-white' },
            { label: 'Interested', val: projectLeads.filter((l) => l.status === 'Interested').length, color: 'text-emerald-400' },
            { label: 'New', val: projectLeads.filter((l) => l.status === 'New / Not Contacted').length, color: 'text-[#00C8FF]' },
            { label: 'Not Picked', val: projectLeads.filter((l) => l.status === 'Not Picked').length, color: 'text-amber-400' },
            { label: 'Cannot Reach', val: projectLeads.filter((l) => l.status === 'Cannot Reach').length, color: 'text-purple-400' },
            { label: 'Overdue / SLA', val: escalatedLeads.length, color: 'text-rose-400' },
            { label: 'Unassigned', val: unassignedLeads.length, color: 'text-cyan-300' },
          ].map((stat) => (
            <div key={stat.label} className="bg-[#111827] border border-[#1E293B] rounded-xl p-3.5">
              <div className="text-[11px] text-[#94A3B8]">{stat.label}</div>
              <div className={`text-xl font-bold mt-1 ${stat.color}`}>{stat.val}</div>
            </div>
          ))}
        </div>

        {/* Overdue / Escalated Leads Section + SLA Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 bg-[#111827] border border-rose-500/30 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-[#1E293B] bg-rose-500/5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-400" />
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    {activeProject.name} — Overdue & Escalated Queue ({escalatedLeads.length})
                  </h2>
                  <p className="text-[11px] text-[#94A3B8]">Immediate reassignment or TL intervention required</p>
                </div>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#1E293B] bg-[#0B1020] text-[11px] uppercase text-[#94A3B8]">
                    <th className="py-3 px-4">Lead Name</th>
                    <th className="py-3 px-4">Previous Advisor</th>
                    <th className="py-3 px-4">Assigned / Escalated</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B] text-xs">
                  {escalatedLeads.map((lead) => {
                    const prevEmp = team.find((m) => m.id === (lead.previousAssignedToId || lead.assignedToId));
                    return (
                      <tr key={lead.id} className="hover:bg-[#1E293B]/30">
                        <td className="py-3 px-4">
                          <div className="font-medium text-white">{lead.name}</div>
                          <div className="text-[11px] text-[#94A3B8]">{lead.id}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-white">{prevEmp?.name || 'Unassigned'}</div>
                          {prevEmp && <AvailabilityBadge status={prevEmp.availability} />}
                        </td>
                        <td className="py-3 px-4 text-[11px] text-[#94A3B8]">
                          <div>Asgn: {lead.assignedAt ? formatDateTime(lead.assignedAt) : '—'}</div>
                          <div className="text-rose-400">Esc: {lead.escalatedAt ? formatDateTime(lead.escalatedAt) : 'Overdue'}</div>
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge status={lead.status} />
                        </td>
                        <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            onClick={() => handleTakeLead(lead.id)}
                            className="px-2.5 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500 text-emerald-400 hover:text-white border border-emerald-500/30 text-[11px] font-medium transition-colors"
                          >
                            Take Lead
                          </button>
                          <button
                            onClick={() => setReassignModalLeadId(lead.id)}
                            className="px-2.5 py-1 rounded bg-[#2563EB] hover:bg-[#3B82F6] text-white text-[11px] font-medium transition-colors"
                          >
                            Reassign
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {escalatedLeads.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-[#94A3B8]">
                        Zero escalated leads in {activeProject.name}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Visual First-Contact SLA Card for Active Project */}
          <div className="lg:col-span-4 bg-[#111827] border border-[#1E293B] rounded-xl p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#00C8FF]" />
                <h2 className="text-sm font-semibold text-white">{activeProject.name} SLA Rules</h2>
              </div>
              <p className="text-xs text-[#94A3B8]">
                Configure first-contact deadlines for {activeProject.name} before automatic escalation flags trigger.
              </p>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-[#94A3B8]">First-Contact Deadline</span>
                  <span className="text-[#00C8FF] font-semibold">{activeProject.slaMinutes} Minutes</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={120}
                  step={5}
                  disabled={activeRoleInProject !== 'Admin'}
                  value={activeProject.slaMinutes}
                  onChange={(e) => {
                    const newVal = Number(e.target.value);
                    setProjects((prev) =>
                      prev.map((p) => (p.id === activeProject.id ? { ...p, slaMinutes: newVal } : p))
                    );
                  }}
                  className="w-full accent-[#2563EB] cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#1E293B]">
                <div>
                  <div className="text-xs font-medium text-white">Auto-Flag Absent Advisors</div>
                  <div className="text-[11px] text-[#94A3B8]">Escalate leads if owner is Absent/Leave</div>
                </div>
                <button
                  onClick={() => setAutoEscalateOnAbsent(!autoEscalateOnAbsent)}
                  className={`w-10 h-5 rounded-full transition-colors p-0.5 ${
                    autoEscalateOnAbsent ? 'bg-[#2563EB]' : 'bg-[#1E293B]'
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-full bg-white transition-transform ${
                      autoEscalateOnAbsent ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {activeRoleInProject === 'Admin' ? (
              <button
                onClick={() => triggerToast(`Updated ${activeProject.name} SLA deadline to ${activeProject.slaMinutes} mins`)}
                className="w-full py-2 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-white text-xs font-medium transition-colors"
              >
                Save {activeProject.name} SLA Policy
              </button>
            ) : (
              <p className="text-center text-[11px] text-[#94A3B8]">Only project admins can change SLA settings.</p>
            )}
          </div>
        </div>

        {/* Employee-Wise Lead Distribution Bar Chart */}
        <div className="bg-[#111827] border border-[#1E293B] rounded-xl p-5">
          <h2 className="text-sm font-semibold text-white mb-1">{activeProject.name} — Advisor Lead Allocation</h2>
          <p className="text-xs text-[#94A3B8] mb-4">Isolated workload distribution across {activeProject.name} team members</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={employeeDistributionData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0B1020', borderColor: '#1E293B', color: '#fff', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="Interested" stackId="a" fill="#10B981" />
                <Bar dataKey="New" stackId="a" fill="#00C8FF" />
                <Bar dataKey="FollowUp" stackId="a" fill="#F59E0B" />
                <Bar dataKey="Closed" stackId="a" fill="#F43F5E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* All Project Leads Quick Control Table */}
        <div className="bg-[#111827] border border-[#1E293B] rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[#1E293B]">
            <h2 className="text-sm font-semibold text-white">{activeProject.name} Leads — Instant Reassignment & Ownership</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1E293B] bg-[#0B1020] text-[11px] uppercase text-[#94A3B8]">
                  <th className="py-3 px-4">Lead</th>
                  <th className="py-3 px-4">Current Owner</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">TL Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B] text-xs">
                {projectLeads.map((lead) => {
                  const owner = team.find((m) => m.id === lead.assignedToId);
                  return (
                    <tr key={lead.id} className="hover:bg-[#1E293B]/30">
                      <td className="py-3 px-4">
                        <button
                          onClick={() => setSelectedLeadId(lead.id)}
                          className="font-medium text-white hover:text-[#00C8FF] text-left"
                        >
                          {lead.name}
                        </button>
                        <div className="text-[11px] text-[#94A3B8]">{lead.phone}</div>
                      </td>
                      <td className="py-3 px-4">
                        {owner ? (
                          <span className="text-white">{owner.name}</span>
                        ) : (
                          <span className="text-amber-400 font-medium">Unassigned Pool</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={lead.status} />
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        {lead.assignedToId !== currentUser.id && (
                          <button
                            onClick={() => handleTakeLead(lead.id)}
                            className="px-2.5 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500 text-emerald-400 hover:text-white border border-emerald-500/30 text-[11px] font-medium transition-colors"
                          >
                            Take Lead
                          </button>
                        )}
                        <button
                          onClick={() => setReassignModalLeadId(lead.id)}
                          className="px-2.5 py-1 rounded bg-[#1E293B] hover:bg-[#2563EB] text-white text-[11px] font-medium transition-colors"
                        >
                          Reassign
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  // ==========================================================================
  // PROJECT-SCOPED FOLLOW-UPS PAGE
  // ==========================================================================

  const renderFollowUps = () => {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-white">
            {activeProject.name} — Follow-up Schedule ({projectFollowUps.length})
          </h1>
          <p className="text-xs sm:text-sm text-[#94A3B8] mt-0.5">
            Scheduled callbacks, site visits, and retry attempts strictly for {activeProject.name}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projectFollowUps.map((fu) => {
            const lead = projectLeads.find((l) => l.id === fu.leadId);
            const advisor = team.find((m) => m.id === fu.assignedToId);
            const isPast = isPendingFollowUpOverdue(fu, currentTime);

            return (
              <div
                key={fu.id}
                className={`bg-[#111827] border rounded-xl p-4 flex flex-col justify-between space-y-4 ${
                  isPast ? 'border-rose-500/40' : 'border-[#1E293B]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium px-2.5 py-0.5 rounded bg-[#2563EB]/15 text-[#00C8FF] border border-[#2563EB]/30">
                      {fu.type}
                    </span>
                    <span
                      className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                        fu.status === 'Completed'
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : isPast
                          ? 'bg-rose-500/15 text-rose-400'
                          : 'bg-amber-500/10 text-amber-400'
                      }`}
                    >
                      {fu.status === 'Completed' ? 'Completed' : isPast ? 'Overdue' : 'Upcoming'}
                    </span>
                  </div>

                  <h3
                    onClick={() => lead && setSelectedLeadId(lead.id)}
                    className="text-sm font-semibold text-white mt-3 hover:text-[#00C8FF] cursor-pointer"
                  >
                    {lead?.name || fu.leadId}
                  </h3>
                  <p className="text-xs text-[#94A3B8]">{activeProject.name}</p>
                  <p className="text-xs text-white/90 mt-2.5 p-2.5 rounded-lg bg-[#0B1020] border border-[#1E293B]">
                    {fu.notes}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#1E293B] space-y-3">
                  <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                    <span>Advisor: <strong className="text-white">{advisor?.name}</strong></span>
                    <span>{formatDateTime(fu.scheduledFor)}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {lead && (
                      <a
                        href={`tel:${lead.phone}`}
                        className="flex-1 py-1.5 rounded-lg bg-[#0B1020] hover:bg-[#1E293B] border border-[#1E293B] text-xs text-white font-medium inline-flex items-center justify-center gap-1.5"
                      >
                        <Phone className="w-3.5 h-3.5 text-emerald-400" /> Call
                      </a>
                    )}
                    {fu.status === 'Pending' && (
                      <button
                        onClick={() => {
                          setFollowUps((prev) =>
                            prev.map((item) => (item.id === fu.id ? { ...item, status: 'Completed' } : item))
                          );
                          triggerToast(`Marked follow-up for ${lead?.name} as completed`);
                        }}
                        className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs text-white font-medium inline-flex items-center justify-center gap-1.5"
                      >
                        <Check className="w-3.5 h-3.5" /> Complete
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {projectFollowUps.length === 0 && (
            <div className="col-span-full bg-[#111827] border border-[#1E293B] rounded-xl p-8 text-center text-xs text-[#94A3B8]">
              No scheduled follow-ups for {activeProject.name}.
            </div>
          )}
        </div>
      </div>
    );
  };

  // ==========================================================================
  // PROJECT-SCOPED REPORTS & ANALYTICS PAGE
  // ==========================================================================

  const renderReports = () => {
    const employeeReportData = projectTeam.map((m) => {
      const mLeads = filteredProjectLeads.filter((l) => l.assignedToId === m.id);
      return {
        name: m.name.split(' ')[0],
        Total: mLeads.length,
        Interested: mLeads.filter((l) => l.status === 'Interested').length,
        NotInterested: mLeads.filter((l) => l.status === 'Not Interested').length,
      };
    });

    const sourceData = (['Meta Ads', 'Google Search', '99acres', 'MagicBricks', 'Website', 'Referral', 'Walk-in'] as const).map(
      (src) => ({
        source: src,
        leads: filteredProjectLeads.filter((l) => l.source === src).length,
        interested: filteredProjectLeads.filter((l) => l.source === src && l.status === 'Interested').length,
      })
    );

    const contactedCount = filteredProjectLeads.filter((l) => l.status !== 'New / Not Contacted').length;
    const contactRate = filteredProjectLeads.length ? Math.round((contactedCount / filteredProjectLeads.length) * 100) : 0;
    const interestedRate = filteredProjectLeads.length
      ? Math.round((kpiStats.interested / filteredProjectLeads.length) * 100)
      : 0;

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-white">
              {activeProject.name} — Performance & Conversion Reports
            </h1>
            <p className="text-xs sm:text-sm text-[#94A3B8] mt-0.5">
              Isolated conversion metrics, source attribution, and advisor throughput for {activeProject.name}
            </p>
          </div>
          <button
            onClick={() => handleExportCSV(filteredProjectLeads)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#111827] hover:bg-[#1E293B] border border-[#1E293B] text-white text-xs font-medium"
          >
            <Download className="w-4 h-4 text-[#00C8FF]" /> Export {activeProject.name} CSV
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-[#111827] border border-[#1E293B] rounded-xl p-5">
            <span className="text-xs text-[#94A3B8]">{activeProject.name} Contact Rate</span>
            <div className="text-3xl font-bold text-[#00C8FF] mt-2">{contactRate}%</div>
            <p className="text-[11px] text-[#94A3B8] mt-1">{contactedCount} of {filteredProjectLeads.length} project leads reached</p>
          </div>
          <div className="bg-[#111827] border border-[#1E293B] rounded-xl p-5">
            <span className="text-xs text-[#94A3B8]">{activeProject.name} Interested Rate</span>
            <div className="text-3xl font-bold text-emerald-400 mt-2">{interestedRate}%</div>
            <p className="text-[11px] text-[#94A3B8] mt-1">{kpiStats.interested} qualified site-visit / proposal prospects</p>
          </div>
          <div className="bg-[#111827] border border-[#1E293B] rounded-xl p-5">
            <span className="text-xs text-[#94A3B8]">Overdue / Escalated Ratio</span>
            <div className="text-3xl font-bold text-rose-400 mt-2">
              {filteredProjectLeads.length ? Math.round((kpiStats.overdue / filteredProjectLeads.length) * 100) : 0}%
            </div>
            <p className="text-[11px] text-[#94A3B8] mt-1">{kpiStats.overdue} leads requiring SLA intervention</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-[#111827] border border-[#1E293B] rounded-xl p-5">
            <h2 className="text-sm font-semibold text-white mb-4">Advisor Performance in {activeProject.name}</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={employeeReportData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#0B1020', borderColor: '#1E293B', color: '#fff', fontSize: '12px' }} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Total" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Interested" fill="#10B981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="NotInterested" name="Not Interested" fill="#F43F5E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-[#111827] border border-[#1E293B] rounded-xl p-5">
            <h2 className="text-sm font-semibold text-white mb-4">{activeProject.name} — Lead Source Attribution</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sourceData} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" horizontal={false} />
                  <XAxis type="number" stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                  <YAxis dataKey="source" type="category" stroke="#94A3B8" fontSize={11} width={85} />
                  <Tooltip contentStyle={{ backgroundColor: '#0B1020', borderColor: '#1E293B', color: '#fff', fontSize: '12px' }} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="leads" name="Total Leads" fill="#2563EB" radius={[0, 4, 4, 0]} />
                  <Bar dataKey="interested" name="Interested" fill="#00C8FF" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ==========================================================================
  // PROJECT-SCOPED NOTIFICATIONS PAGE
  // ==========================================================================

  const renderNotifications = () => {
    return (
      <div className="space-y-6 max-w-4xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-white">
              {activeProject.name} — Notifications & Alerts
            </h1>
            <p className="text-xs sm:text-sm text-[#94A3B8] mt-0.5">
              Operational alerts scoped exclusively to {activeProject.name}
            </p>
          </div>
          <button
            onClick={() => {
              setNotifications((prev) =>
                prev.map((n) => (n.projectId === activeProject.id ? { ...n, read: true } : n))
              );
              triggerToast(`Marked all ${activeProject.name} notifications as read`);
            }}
            className="px-3.5 py-2 rounded-lg bg-[#111827] hover:bg-[#1E293B] border border-[#1E293B] text-xs text-white font-medium"
          >
            Mark Workspace Read
          </button>
        </div>

        <div className="space-y-3">
          {projectNotifications.map((notif) => (
            <div
              key={notif.id}
              onClick={() => {
                setNotifications((prev) =>
                  prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n))
                );
                if (notif.relatedLeadId) setSelectedLeadId(notif.relatedLeadId);
              }}
              className={`p-4 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-4 ${
                notif.read
                  ? 'bg-[#111827]/60 border-[#1E293B]'
                  : 'bg-[#111827] border-[#3B82F6]/50'
              }`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`mt-1 w-2.5 h-2.5 rounded-full shrink-0 ${
                    notif.read ? 'bg-[#64748B]' : 'bg-[#00C8FF]'
                  }`}
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#0B1020] border border-[#1E293B] text-[#3B82F6]">
                      {notif.category}
                    </span>
                    <span className="text-[11px] text-[#64748B]">{notif.timestamp}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-white mt-1.5">{notif.title}</h3>
                  <p className="text-xs text-[#94A3B8] mt-0.5">{notif.message}</p>
                </div>
              </div>
              {!notif.read && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setNotifications((prev) =>
                      prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n))
                    );
                  }}
                  className="text-[11px] text-[#00C8FF] hover:underline shrink-0"
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
          {projectNotifications.length === 0 && (
            <div className="bg-[#111827] border border-[#1E293B] rounded-xl p-8 text-center text-xs text-[#94A3B8]">
              No notifications in {activeProject.name}.
            </div>
          )}
        </div>
      </div>
    );
  };

  // ==========================================================================
  // PROJECT-SCOPED SETTINGS PAGE
  // ==========================================================================

  const [settingsTab, setSettingsTab] = useState<'Workspace' | 'Distribution' | 'Escalation' | 'Profile' | 'Meta Ads'>('Workspace');
  const [settingsProjectId, setSettingsProjectId] = useState('');
  const settingsProject = useMemo(
    () => crmAdminProjects.find((project) => project.id === settingsProjectId) || crmAdminProjects[0] || EMPTY_PROJECT,
    [crmAdminProjects, settingsProjectId]
  );
  const settingsProjectRole = currentUser.memberships.find(
    (membership) => membership.projectId === settingsProject.id
  )?.role;
  const [metaIntegrationForm, setMetaIntegrationForm] = useState<MetaIntegrationForm>({
    appId: '',
    appSecret: '',
    pageId: '',
    pageAccessToken: '',
    webhookVerifyToken: '',
    formMappings: [],
  });
  const [metaIntegrationSecrets, setMetaIntegrationSecrets] = useState<MetaIntegrationResponse['secrets']>({
    appSecretConfigured: false,
    pageAccessTokenConfigured: false,
    webhookVerifyTokenConfigured: false,
  });
  const [metaIntegrationLoading, setMetaIntegrationLoading] = useState(false);
  const [metaIntegrationSaving, setMetaIntegrationSaving] = useState(false);
  const [metaIntegrationError, setMetaIntegrationError] = useState<string | null>(null);
  const isProjectAdmin = settingsProjectRole === 'Admin';
  const metaAdminProjects = crmAdminProjects;

  useEffect(() => {
    if (settingsTab !== 'Meta Ads' || !isProjectAdmin || !databaseReady) return;
    let cancelled = false;
    setMetaIntegrationLoading(true);
    setMetaIntegrationError(null);
    fetch('/api/admin/meta-integration')
      .then(async (response) => {
        const result = await response.json() as MetaIntegrationResponse & { error?: string };
        if (!response.ok) throw new Error(result.error || `Could not load Meta settings (${response.status}).`);
        if (cancelled) return;
        setMetaIntegrationForm((previous) => ({
          ...previous,
          appId: result.appId,
          pageId: result.pageId,
          formMappings: result.formMappings,
        }));
        setMetaIntegrationSecrets(result.secrets);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setMetaIntegrationError(error instanceof Error ? error.message : 'Could not load Meta settings.');
        }
      })
      .finally(() => {
        if (!cancelled) setMetaIntegrationLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [settingsTab, isProjectAdmin, settingsProject.id, databaseReady]);

  const saveMetaIntegration = async () => {
    setMetaIntegrationSaving(true);
    setMetaIntegrationError(null);
    try {
      const response = await fetch('/api/admin/meta-integration', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(metaIntegrationForm),
      });
      const result = await response.json() as MetaIntegrationResponse & { error?: string };
      if (!response.ok) throw new Error(result.error || `Could not save Meta settings (${response.status}).`);
      setMetaIntegrationForm((previous) => ({
        ...previous,
        appId: result.appId,
        pageId: result.pageId,
        appSecret: '',
        pageAccessToken: '',
        webhookVerifyToken: '',
        formMappings: result.formMappings,
      }));
      setMetaIntegrationSecrets(result.secrets);
      triggerToast('Meta credentials saved securely');
    } catch (error) {
      setMetaIntegrationError(error instanceof Error ? error.message : 'Could not save Meta settings.');
    } finally {
      setMetaIntegrationSaving(false);
    }
  };

  const renderSettings = () => {
    if (!isCrmAdmin || crmAdminProjects.length === 0) {
      return (
        <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
          Project Settings are available only to admins.
        </p>
      );
    }

    return (
      <div className="space-y-6 max-w-4xl">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-white">Project Settings</h1>
            <p className="text-xs sm:text-sm text-[#94A3B8] mt-0.5">
              Configure settings for a project you administer.
            </p>
          </div>
          <label className="block min-w-56 text-xs text-[#94A3B8]">
            Project
            <select
              value={settingsProject.id}
              onChange={(event) => setSettingsProjectId(event.target.value)}
              className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#111827] px-3 py-2 text-sm text-white"
            >
              {crmAdminProjects.map((project) => (
                <option key={project.id} value={project.id}>{project.name}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex gap-2 overflow-x-auto border-b border-[#1E293B] pb-px">
          {(['Workspace', 'Distribution', 'Escalation', 'Profile', ...(isProjectAdmin ? ['Meta Ads' as const] : [])] as const).map((t) => (
            <button
              key={t}
              onClick={() => setSettingsTab(t)}
              className={`px-4 py-2 text-xs font-medium border-b-2 transition-colors ${
                settingsTab === t
                  ? 'border-[#00C8FF] text-white'
                  : 'border-transparent text-[#94A3B8] hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="bg-[#111827] border border-[#1E293B] rounded-xl p-6 space-y-5">
          {settingsTab === 'Workspace' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Project Workspace Details</h2>
                {isProjectAdmin && (
                  <button
                    onClick={() => setProjectModalState({ mode: 'edit', project: settingsProject })}
                    className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit / Rename Project
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-3 rounded-lg bg-[#0B1020] border border-[#1E293B]">
                  <span className="text-[#94A3B8] block">Project Name</span>
                  <span className="text-white font-medium mt-1 block">{settingsProject.name}</span>
                </div>
                <div className="p-3 rounded-lg bg-[#0B1020] border border-[#1E293B]">
                  <span className="text-[#94A3B8] block">Micro-Market Location</span>
                  <span className="text-white font-medium mt-1 block">{settingsProject.location}</span>
                </div>
                <div className="p-3 rounded-lg bg-[#0B1020] border border-[#1E293B]">
                  <span className="text-[#94A3B8] block">Configuration</span>
                  <span className="text-white font-medium mt-1 block">{settingsProject.propertyType}</span>
                </div>
                <div className="p-3 rounded-lg bg-[#0B1020] border border-[#1E293B]">
                  <span className="text-[#94A3B8] block">Ticket Range</span>
                  <span className="text-[#00C8FF] font-medium mt-1 block">{settingsProject.priceRange}</span>
                </div>
              </div>
            </div>
          )}

          {settingsTab === 'Distribution' && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-white">{settingsProject.name} — Lead Distribution Mode</h2>
              <p className="text-xs text-[#94A3B8]">
                Select how inbound leads are automatically distributed among active {settingsProject.name} advisors.
              </p>
              <div className="flex flex-wrap gap-2">
                {(['Round Robin', 'Load Balanced', 'Manual'] as const).map((mode) => (
                  <button
                    key={mode}
                    disabled={!isProjectAdmin}
                    onClick={() => {
                      setProjects((prev) =>
                        prev.map((p) => (p.id === settingsProject.id ? { ...p, distributionMode: mode } : p))
                      );
                      triggerToast(`${settingsProject.name} routing updated to ${mode}`);
                    }}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                      settingsProject.distributionMode === mode
                        ? 'bg-[#2563EB] border-[#3B82F6] text-white'
                        : 'bg-[#0B1020] border-[#1E293B] text-[#94A3B8] hover:text-white disabled:opacity-50'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          )}

          {settingsTab === 'Escalation' && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-white">{settingsProject.name} — First-Contact SLA</h2>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">SLA Window (Minutes)</label>
                <input
                  type="number"
                  disabled={!isProjectAdmin}
                  value={settingsProject.slaMinutes}
                  onChange={(e) => {
                    const val = Math.max(5, Number(e.target.value));
                    setProjects((prev) => prev.map((p) => (p.id === settingsProject.id ? { ...p, slaMinutes: val } : p)));
                  }}
                  className="w-48 bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              {isProjectAdmin && (
                <button
                  onClick={() => triggerToast(`Saved SLA threshold for ${settingsProject.name}`)}
                  className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-medium"
                >
                  Save SLA Threshold
                </button>
              )}
            </div>
          )}

          {settingsTab === 'Profile' && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-white">Your Account & Multi-Project Access</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-3 rounded-lg bg-[#0B1020] border border-[#1E293B]">
                  <span className="text-[#94A3B8] block">Account Holder</span>
                  <span className="text-white font-medium mt-1 block">{currentUser.name}</span>
                </div>
                <div className="p-3 rounded-lg bg-[#0B1020] border border-[#1E293B]">
                  <span className="text-[#94A3B8] block">Role in {settingsProject.name}</span>
                  <span className="text-[#00C8FF] font-medium mt-1 block">{settingsProjectRole || 'Admin'}</span>
                </div>
              </div>
            </div>
          )}

          {settingsTab === 'Meta Ads' && isProjectAdmin && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-white">Meta Lead Ads Connection</h2>
                  <p className="mt-1 text-xs text-[#94A3B8]">
                    Add Meta app credentials and map each Instant Form to its CRM project.
                  </p>
                </div>
                <span className={`rounded-full border px-2.5 py-1 text-[10px] font-medium ${
                  metaIntegrationSecrets.appSecretConfigured &&
                  metaIntegrationSecrets.pageAccessTokenConfigured &&
                  metaIntegrationSecrets.webhookVerifyTokenConfigured
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                }`}>
                  {metaIntegrationSecrets.appSecretConfigured &&
                  metaIntegrationSecrets.pageAccessTokenConfigured &&
                  metaIntegrationSecrets.webhookVerifyTokenConfigured
                    ? 'Credentials saved'
                    : 'Not configured'}
                </span>
              </div>

              <p className="rounded-lg border border-[#C5A059]/20 bg-[#C5A059]/5 p-3 text-xs leading-relaxed text-[#D8C69F]">
                Credentials are encrypted on the server and secret values are never sent back to this page.
                This saves credentials and form mappings only; the CRM webhook receiver still needs to be implemented
                and subscribed in Meta before leads can arrive automatically.
              </p>

              {metaIntegrationError && (
                <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                  {metaIntegrationError}
                </p>
              )}

              {metaIntegrationLoading ? (
                <p className="text-xs text-[#94A3B8]">Loading Meta connection settings…</p>
              ) : (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void saveMetaIntegration();
                  }}
                  className="space-y-5"
                >
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="block text-xs text-[#94A3B8]">
                      Meta App ID
                      <input
                        required
                        value={metaIntegrationForm.appId}
                        onChange={(event) => setMetaIntegrationForm((previous) => ({ ...previous, appId: event.target.value }))}
                        className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2 text-sm text-white"
                        autoComplete="off"
                      />
                    </label>
                    <label className="block text-xs text-[#94A3B8]">
                      Meta App Secret
                      <input
                        type="password"
                        required={!metaIntegrationSecrets.appSecretConfigured}
                        value={metaIntegrationForm.appSecret}
                        onChange={(event) => setMetaIntegrationForm((previous) => ({ ...previous, appSecret: event.target.value }))}
                        placeholder={metaIntegrationSecrets.appSecretConfigured ? 'Saved securely — leave blank to keep it' : 'Enter App Secret'}
                        className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2 text-sm text-white"
                        autoComplete="new-password"
                      />
                    </label>
                    <label className="block text-xs text-[#94A3B8]">
                      Facebook Page ID
                      <input
                        required
                        value={metaIntegrationForm.pageId}
                        onChange={(event) => setMetaIntegrationForm((previous) => ({ ...previous, pageId: event.target.value }))}
                        className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2 text-sm text-white"
                        autoComplete="off"
                      />
                    </label>
                    <label className="block text-xs text-[#94A3B8]">
                      Page Access Token
                      <input
                        type="password"
                        required={!metaIntegrationSecrets.pageAccessTokenConfigured}
                        value={metaIntegrationForm.pageAccessToken}
                        onChange={(event) => setMetaIntegrationForm((previous) => ({ ...previous, pageAccessToken: event.target.value }))}
                        placeholder={metaIntegrationSecrets.pageAccessTokenConfigured ? 'Saved securely — leave blank to keep it' : 'Enter Page Access Token'}
                        className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2 text-sm text-white"
                        autoComplete="new-password"
                      />
                    </label>
                    <label className="block text-xs text-[#94A3B8] sm:col-span-2">
                      Webhook Verify Token
                      <input
                        type="password"
                        required={!metaIntegrationSecrets.webhookVerifyTokenConfigured}
                        value={metaIntegrationForm.webhookVerifyToken}
                        onChange={(event) => setMetaIntegrationForm((previous) => ({ ...previous, webhookVerifyToken: event.target.value }))}
                        placeholder={metaIntegrationSecrets.webhookVerifyTokenConfigured ? 'Saved securely — leave blank to keep it' : 'Create a private verification token'}
                        className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2 text-sm text-white"
                        autoComplete="new-password"
                      />
                    </label>
                  </div>

                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-semibold text-white">Instant Form → CRM Project</h3>
                        <p className="mt-1 text-[11px] text-[#94A3B8]">Use the Meta Form ID so each lead reaches the correct project.</p>
                      </div>
                      <button
                        type="button"
                        disabled={metaAdminProjects.length === 0}
                        onClick={() => setMetaIntegrationForm((previous) => ({
                          ...previous,
                          formMappings: [...previous.formMappings, { formId: '', projectId: metaAdminProjects[0]?.id || '' }],
                        }))}
                        className="rounded-lg border border-[#C5A059]/30 bg-[#C5A059]/10 px-3 py-1.5 text-xs font-medium text-[#E2C98F] hover:bg-[#C5A059]/15 disabled:opacity-50"
                      >
                        Add form mapping
                      </button>
                    </div>

                    {metaAdminProjects.length === 0 && (
                      <p className="text-xs text-amber-300">You need Admin access to a project before mapping its forms.</p>
                    )}
                    {metaIntegrationForm.formMappings.map((mapping, index) => (
                      <div key={`${mapping.formId}-${index}`} className="grid grid-cols-1 items-end gap-3 rounded-lg border border-[#1E293B] bg-[#0B1020]/70 p-3 sm:grid-cols-[1fr_1fr_auto]">
                        <label className="block text-xs text-[#94A3B8]">
                          Meta Instant Form ID
                          <input
                            required
                            value={mapping.formId}
                            onChange={(event) => setMetaIntegrationForm((previous) => ({
                              ...previous,
                              formMappings: previous.formMappings.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, formId: event.target.value } : item
                              ),
                            }))}
                            placeholder="e.g. 123456789012345"
                            className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080B12] px-3 py-2 text-sm text-white"
                          />
                        </label>
                        <label className="block text-xs text-[#94A3B8]">
                          CRM Project
                          <select
                            required
                            value={mapping.projectId}
                            onChange={(event) => setMetaIntegrationForm((previous) => ({
                              ...previous,
                              formMappings: previous.formMappings.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, projectId: event.target.value } : item
                              ),
                            }))}
                            className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080B12] px-3 py-2 text-sm text-white"
                          >
                            {metaAdminProjects.map((project) => (
                              <option key={project.id} value={project.id}>{project.name}</option>
                            ))}
                          </select>
                        </label>
                        <button
                          type="button"
                          onClick={() => setMetaIntegrationForm((previous) => ({
                            ...previous,
                            formMappings: previous.formMappings.filter((_, itemIndex) => itemIndex !== index),
                          }))}
                          aria-label="Remove form mapping"
                          className="rounded-lg border border-rose-500/30 p-2 text-rose-300 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                    {metaIntegrationForm.formMappings.length === 0 && (
                      <p className="rounded-lg border border-dashed border-[#1E293B] p-3 text-xs text-[#94A3B8]">
                        No forms mapped yet. Add the Forest Walk form and select the Forest Walk project.
                      </p>
                    )}
                  </div>

                  <div className="flex justify-end border-t border-[#1E293B] pt-4">
                    <button
                      type="submit"
                      disabled={metaIntegrationSaving || metaIntegrationLoading}
                      className="rounded-lg bg-[#C5A059] px-4 py-2 text-xs font-semibold text-[#080B12] hover:bg-[#D8BD8F] disabled:opacity-50"
                    >
                      {metaIntegrationSaving ? 'Saving securely…' : 'Save Meta Settings'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  const handleSaveProject = (projectData: Omit<Project, 'id' | 'createdAt'> & { teamMemberIds?: string[] }) => {
    if (!projectModalState) return;
    const { teamMemberIds = [], ...projectFields } = projectData;

    if (projectModalState.mode === 'create') {
      const newId = `proj-${window.crypto.randomUUID()}`;
      const newProject: Project = {
        ...projectFields,
        id: newId,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      setProjects((previous) => [...previous, newProject]);

      const selectedTeamMemberIds = new Set(
        teamMemberIds.filter((memberId) => memberId !== currentUserId && team.some((member) => member.id === memberId))
      );
      setTeam((previous) =>
        previous.map((member) =>
          member.id === currentUserId || selectedTeamMemberIds.has(member.id)
            ? {
                ...member,
                memberships: [
                  ...member.memberships.filter((membership) => membership.projectId !== newId),
                  {
                    projectId: newId,
                    role: member.id === currentUserId ? 'Admin' : 'Sales Executive',
                  },
                ],
              }
            : member
        )
      );

      setActiveProjectId(newId);
      setActiveRoute('dashboard');
      triggerToast(`Created & switched into "${newProject.name}" workspace`);
    } else if (projectModalState.project) {
      setProjects((previous) =>
        previous.map((project) =>
          project.id === projectModalState.project!.id ? { ...project, ...projectFields } : project
        )
      );
      triggerToast(`Updated project "${projectFields.name}"`);
    }
    setProjectModalState(null);
  };

  if (authView === 'loading') {
    return (
      <main className="maztro-auth-page min-h-screen bg-[#080B12] text-white flex items-center justify-center p-5">
        <div className="text-center">
          <p className="text-sm text-[#94A3B8]">{authError || 'Connecting to Maztro CRM…'}</p>
          {authError && <button type="button" onClick={() => window.location.reload()} className="mt-4 text-sm text-[#00C8FF] underline">Retry</button>}
        </div>
      </main>
    );
  }
  if (authView === 'setup') {
    return <FirstProjectSetup error={authError} onContinue={handleBootstrap} />;
  }
  if (authView === 'login') {
    return <LoginScreen error={authError} onLogin={handleLogin} />;
  }
  if (authView === 'invite') {
    return <InviteAcceptanceScreen token={invitationToken} error={authError} onAccept={handleAcceptInvitation} />;
  }
  if (!databaseReady && projects.length === 0) {
    return (
      <FirstWorkspaceScreen
        databaseReady={databaseReady}
        databaseError={databaseError}
        onRetry={() => setDatabaseRetry((attempt) => attempt + 1)}
        onCreateProject={() => setProjectModalState({ mode: 'create' })}
      />
    );
  }
  if (projects.length === 0) {
    return (
      <>
        <FirstWorkspaceScreen
          databaseReady={databaseReady}
          databaseError={databaseError}
          onRetry={() => setDatabaseRetry((attempt) => attempt + 1)}
          onCreateProject={() => setProjectModalState({ mode: 'create' })}
        />
        {projectModalState?.mode === 'create' && (
          <ProjectFormModal
            mode="create"
            teamMembers={team.filter((member) => member.id !== currentUserId)}
            onClose={() => setProjectModalState(null)}
            onSave={handleSaveProject}
          />
        )}
      </>
    );
  }

  // ==========================================================================
  // ROOT APPLICATION SHELL WITH INSTAGRAM-STYLE MULTI-PROJECT SWITCHER
  // ==========================================================================

  return (
    <div
      className="maztro-shell min-h-screen bg-[#080B12] text-white flex font-sans antialiased selection:bg-[#2563EB] selection:text-white"
      onPointerMove={handleCardPointerMove}
    >
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 bg-[#0B1020] border border-[#00C8FF]/50 text-white px-4 py-3 rounded-xl shadow-2xl text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 text-[#00C8FF]" />
          <span>{toastMessage}</span>
        </div>
      )}
      {databaseError ? (
        <div className="fixed bottom-5 left-5 z-50 flex max-w-[calc(100vw-2.5rem)] items-center gap-3 rounded-xl border border-rose-500/50 bg-[#0B1020] px-4 py-3 text-xs text-white shadow-2xl">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>CRM sync failed: {databaseError}</span>
          <button
            type="button"
            onClick={() => setDatabaseRetry((attempt) => attempt + 1)}
            className="shrink-0 rounded-md bg-rose-600 px-2.5 py-1.5 font-medium hover:bg-rose-500"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="fixed bottom-5 left-5 z-40 flex items-center gap-2 rounded-full border border-emerald-500/30 bg-[#0B1020]/95 px-3 py-2 text-[10px] text-emerald-300 shadow-lg">
          <span className={`h-1.5 w-1.5 rounded-full ${databaseReady ? 'bg-emerald-400' : 'animate-pulse bg-amber-400'}`} />
          {databaseReady
            ? realtimeConnected ? 'SQLite connected · live' : 'SQLite connected · syncing'
            : 'Connecting to SQLite database…'}
        </div>
      )}

      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-black/70 z-40 lg:hidden"
        />
      )}

      {/* Left Navigation Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen bg-[#0B1020] border-r border-[#1E293B] flex flex-col transition-all duration-200 ${
          sidebarCollapsed ? 'w-20' : 'w-72'
        } ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Top Brand Strip */}
        <div className="h-[82px] px-4 border-b border-[#1E293B] flex items-center justify-between">
          <div className="flex items-center gap-2.5 overflow-hidden">
            {!sidebarCollapsed && (
              <img src="/maztro-logo.png" alt="Maztro Realty" className="w-[172px] max-h-[72px] object-contain" />
            )}
            {sidebarCollapsed && (
              <div className="w-9 h-9 rounded-full border border-[#C5A059] bg-[#192957] flex items-center justify-center font-serif font-bold text-[#C5A059] text-sm shrink-0">
                M
              </div>
            )}
          </div>
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="hidden lg:flex p-1.5 rounded-lg hover:bg-[#1E293B] text-[#94A3B8] hover:text-white"
            title="Toggle Sidebar"
          >
            <ChevronLeft className={`w-4 h-4 transition-transform ${sidebarCollapsed ? 'rotate-180' : ''}`} />
          </button>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-[#94A3B8] hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ================================================================ */}
        {/* MULTI-PROJECT WORKSPACE SWITCHER (PROJECT VIEW ONLY)            */}
        {/* ================================================================ */}
        {hasSelectedWorkspace && (
        <div className="maztro-project-switcher p-3 border-b border-[#1E293B] relative">
          <button
            onClick={() => {
              setSwitcherOpen((previous) => !previous);
            }}
            className={`w-full flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[#111827] hover:bg-[#1E293B]/80 border transition-all text-left ${
              switcherOpen ? 'border-[#3B82F6] ring-2 ring-[#2563EB]/25' : 'border-[#1E293B]'
            }`}
            title={hasSelectedWorkspace ? 'Switch Project Workspace' : 'Choose a Project'}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {hasSelectedWorkspace ? (
                <ProjectEmblem
                  iconKey={activeProject.iconKey}
                  gradient={activeProject.accentGradient}
                  size={sidebarCollapsed ? 'sm' : 'md'}
                />
              ) : (
                <div className="w-9 h-9 rounded-lg bg-[#0B1020] border border-[#1E293B] flex items-center justify-center text-[#00C8FF] shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
              )}
              {!sidebarCollapsed && hasSelectedWorkspace && (
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-white truncate">
                      {hasSelectedWorkspace ? activeProject.name : 'Choose a project'}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#00C8FF] font-medium truncate">
                    {hasSelectedWorkspace ? `${activeRoleInProject} · ${projectLeads.length} leads` : 'Select a workspace to continue'}
                  </div>
                </div>
              )}
            </div>
            {!sidebarCollapsed && (
              <ChevronsUpDown className="w-4 h-4 text-[#94A3B8] shrink-0" />
            )}
          </button>

          {/* Instagram-Style Popover Dropdown */}
          <AnimatePresence>
            {switcherOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setSwitcherOpen(false)}
                />
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  className="absolute left-3 right-3 bottom-[calc(100%-4px)] z-50 bg-[#111827] border border-[#1E293B] rounded-2xl shadow-2xl overflow-hidden min-w-[260px]"
                >
                  {/* Popover Header */}
                  <div className="px-4 py-3 border-b border-[#1E293B] bg-[#080B12]/70 flex items-center justify-between">
                    <div>
                      <div className="text-[11px] font-semibold text-white">Switch Project Workspace</div>
                      <div className="text-[10px] text-[#94A3B8] truncate">
                        Signed in as {currentUser.name}
                      </div>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#2563EB]/15 text-[#00C8FF] border border-[#2563EB]/30 font-medium">
                      {accessibleProjects.length} Active
                    </span>
                  </div>

                  {/* Authorized Workspaces List */}
                  <div className="p-1.5 max-h-64 overflow-y-auto space-y-1">
                    {accessibleProjects.map((proj) => {
                      const isSelected = proj.id === activeProjectId;
                      const roleInProj =
                        currentUser.memberships.find((m) => m.projectId === proj.id)?.role || 'Sales Executive';
                      const projLeadCount = leads.filter((l) => l.projectId === proj.id).length;

                      return (
                        <button
                          key={proj.id}
                          onClick={() => handleSelectProjectWorkspace(proj.id)}
                          className={`w-full flex items-center justify-between gap-2.5 p-2.5 rounded-xl transition-colors text-left ${
                            isSelected
                              ? 'bg-[#2563EB]/15 border border-[#2563EB]/35'
                              : 'hover:bg-[#1E293B]/60 border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <ProjectEmblem iconKey={proj.iconKey} gradient={proj.accentGradient} size="sm" />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-white truncate">{proj.name}</div>
                              <div className="text-[10px] text-[#94A3B8] truncate">
                                {roleInProj} · {projLeadCount} leads
                              </div>
                            </div>
                          </div>

                          {isSelected ? (
                            <CheckCircle2 className="w-4 h-4 text-[#3B82F6] shrink-0" />
                          ) : (
                            <span className="w-4 h-4 rounded-full border border-[#334155] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* + Add New Project Action for Authorized Users */}
                  {canCreateProjects && (
                    <div className="p-1.5 border-t border-[#1E293B] bg-[#080B12]/50">
                      <button
                        onClick={() => {
                          setSwitcherOpen(false);
                          setProjectModalState({ mode: 'create' });
                        }}
                        className="w-full flex items-center gap-2.5 p-2.5 rounded-xl hover:bg-[#1E293B]/70 text-left transition-colors"
                      >
                        <div className="w-7 h-7 rounded-lg bg-[#0B1020] border border-[#1E293B] flex items-center justify-center text-[#00C8FF] shrink-0">
                          <Plus className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-white">Add New Project</div>
                          <div className="text-[10px] text-[#94A3B8]">Create isolated workspace</div>
                        </div>
                      </button>
                    </div>
                  )}
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>
        )}

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-1">
          {navItems.filter((item) => hasSelectedWorkspace
            ? item.id !== 'crm-team' && item.id !== 'settings'
            : item.id === 'projects' || ((item.id === 'crm-team' || item.id === 'settings') && isCrmAdmin)
          ).map((item) => {
            const isActive = activeRoute === item.id;
            return (
              <React.Fragment key={item.id}>
                <button
                  onClick={() => {
                    if (item.id === 'projects') handleReturnHome();
                    else if (item.id === 'crm-team') {
                      setActiveProjectId('');
                      setOverviewDetail(null);
                      setActiveRoute('crm-team');
                    }
                    else if (item.id === 'settings') {
                      setActiveProjectId('');
                      setActiveRoute('settings');
                    }
                    else {
                      setProjectKpiDetail(null);
                      setActiveRoute(item.id);
                    }
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#2563EB]/15 text-white border border-[#2563EB]/40'
                      : 'text-[#94A3B8] hover:text-white hover:bg-[#111827]'
                  }`}
                >
                  <div className="flex items-center gap-3 truncate">
                    <span className={isActive ? 'text-[#00C8FF]' : ''}>{item.icon}</span>
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </div>
                  {!sidebarCollapsed && item.badge !== undefined && (
                    <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-[#2563EB] text-white">
                      {item.badge}
                    </span>
                  )}
                </button>
                {!sidebarCollapsed && item.id === 'projects' && !hasSelectedWorkspace && accessibleProjects.length > 0 && (
                  <div className="ml-3 border-l border-[#1E293B] pl-3 py-1 space-y-1">
                    {accessibleProjects.map((project) => (
                      <button
                        key={project.id}
                        type="button"
                        onClick={() => {
                          handleSelectProjectWorkspace(project.id);
                          setActiveRoute('dashboard');
                          setMobileMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-[#94A3B8] transition-colors hover:bg-[#111827] hover:text-white"
                      >
                        <ProjectEmblem iconKey={project.iconKey} gradient={project.accentGradient} size="sm" />
                        <span className="truncate font-medium">{project.name}</span>
                        <ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                      </button>
                    ))}
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </nav>

        {/* Logged-in User Account Footer */}
        {!sidebarCollapsed && hasSelectedWorkspace && (
          <div className="maztro-user-footer p-3 m-3 rounded-xl bg-[#111827] border border-[#1E293B]">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#2563EB]/20 border border-[#3B82F6]/40 flex items-center justify-center text-xs font-bold text-[#00C8FF] shrink-0">
                {currentUser.avatarInitials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-white truncate">{currentUser.name}</div>
                <div className="text-[10px] text-[#94A3B8] truncate">
                  {accessibleProjects.length} Project{accessibleProjects.length > 1 ? 's' : ''} Linked
                </div>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#080B12]/90 backdrop-blur-md border-b border-[#1E293B] px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-[#111827] border border-[#1E293B] text-[#94A3B8] hover:text-white"
            >
              <Menu className="w-4 h-4" />
            </button>
            <img
              src="/maztro-logo.png"
              alt="Maztro Realty"
              className="lg:hidden w-[112px] h-auto max-h-12 object-contain shrink-0"
            />
            {hasSelectedWorkspace && (
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  placeholder="Search leads..."
                  className="w-full bg-[#111827] border border-[#1E293B] focus:border-[#2563EB] rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-[#64748B] focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {hasSelectedWorkspace && (
              <button
                onClick={handleReturnHome}
                className="inline-flex items-center gap-1 rounded-lg border border-[#1E293B] bg-[#111827] px-2.5 py-2 text-[11px] font-medium text-white hover:bg-[#1E293B] sm:px-3"
              >
                <ChevronLeft className="h-4 w-4 text-[#00C8FF]" />
                <span>Back to Home</span>
              </button>
            )}
            {/* Global Date Range Filter */}
            {hasSelectedWorkspace && <div className="hidden md:block">
              <DateRangeFilterControl
                value={datePreset}
                onChange={setDatePreset}
                customStart={customStartDate}
                customEnd={customEndDate}
                onCustomChange={(s, e) => {
                  setCustomStartDate(s);
                  setCustomEndDate(e);
                }}
              />
            </div>}

            {/* Project-Scoped Notification Bell */}
            {hasSelectedWorkspace && <button
              onClick={() => setActiveRoute('notifications')}
              className="relative p-2 rounded-lg bg-[#111827] hover:bg-[#1E293B] border border-[#1E293B] text-[#94A3B8] hover:text-white transition-colors"
              title={`${activeProject.name} Notifications`}
            >
              <Bell className="w-4 h-4" />
              {unreadProjectNotifCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#2563EB] text-[10px] font-bold text-white flex items-center justify-center">
                  {unreadProjectNotifCount}
                </span>
              )}
            </button>}
            <button
              onClick={() => {
                void handleLogout().catch((error: unknown) => {
                  setDatabaseError(error instanceof Error ? error.message : 'Could not sign out.');
                });
              }}
              className="p-2 rounded-lg bg-[#111827] hover:bg-[#1E293B] border border-[#1E293B] text-[#94A3B8] hover:text-white transition-colors"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>

            {/* Active Workspace Pill */}
            {hasSelectedWorkspace ? (
              <button
                onClick={() => setSwitcherOpen((previous) => !previous)}
                className="hidden sm:flex items-center gap-2 pl-2.5 pr-2 py-1 rounded-lg bg-[#111827] hover:bg-[#1E293B] border border-[#1E293B] transition-colors"
              >
                <ProjectEmblem iconKey={activeProject.iconKey} gradient={activeProject.accentGradient} size="sm" />
                <div className="text-left">
                  <div className="text-xs font-medium text-white leading-tight">{activeProject.name}</div>
                  <div className="text-[10px] text-[#00C8FF]">{activeRoleInProject}</div>
                </div>
                <ChevronsUpDown className="w-3.5 h-3.5 text-[#94A3B8]" />
              </button>
            ) : (
              <button
                onClick={() => setActiveRoute('projects')}
                className="hidden sm:flex items-center gap-2 rounded-lg bg-[#111827] px-3 py-2 text-xs font-medium text-white border border-[#1E293B]"
              >
                <Building2 className="w-4 h-4 text-[#00C8FF]" />
                Choose project
              </button>
            )}
          </div>
        </header>

        {/* Main Workspace Canvas (Strictly Scoped to activeProject) */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {activeRoute === 'crm-team' && isCrmAdmin && renderCrmTeamManagement()}
          {activeRoute === 'crm-team' && !isCrmAdmin && (
            <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
              Only a CRM admin can manage team members here.
            </p>
          )}
          {activeRoute === 'dashboard' && renderDashboard()}
          {activeRoute === 'projects' && renderProjectsDirectory()}
          {activeRoute === 'my-leads' && (
            activeRoleInProject === 'Sales Executive' ? (
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h1 className="text-xl sm:text-2xl font-semibold text-white">
                      {activeProject.name} — My Leads
                    </h1>
                    <p className="text-xs sm:text-sm text-[#94A3B8] mt-0.5">
                      Your assigned clients in <strong className="text-white">{activeProject.name}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAddLeadModalOpen(true)}
                    className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#2563EB] px-3 py-2 text-xs font-medium text-white hover:bg-[#3B82F6]"
                  >
                    <Plus className="h-4 w-4" />
                    Add Lead
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="sr-only" htmlFor="my-leads-status-filter">Filter My Leads by status</label>
                  <select
                    id="my-leads-status-filter"
                    value={myLeadStatusFilter}
                    onChange={(event) => setMyLeadStatusFilter(event.target.value as LeadStatus | 'ALL')}
                    className="min-w-44 rounded-lg border border-[#1E293B] bg-[#111827] px-3 py-2 text-xs text-white"
                  >
                    <option value="ALL">All Statuses</option>
                    {ALL_LEAD_STATUSES.map((status) => (
                      <option key={status} value={status}>{status}</option>
                    ))}
                  </select>
                  <label className="sr-only" htmlFor="my-leads-source-filter">Filter My Leads by source</label>
                  <select
                    id="my-leads-source-filter"
                    value={myLeadSourceFilter}
                    onChange={(event) => setMyLeadSourceFilter(event.target.value)}
                    className="min-w-44 rounded-lg border border-[#1E293B] bg-[#111827] px-3 py-2 text-xs text-white"
                  >
                    <option value="ALL">All Sources</option>
                    {myLeadSourceOptions.map((source) => (
                      <option key={source} value={source}>{source}</option>
                    ))}
                  </select>
                </div>
                <div className="overflow-hidden rounded-xl border border-[#1E293B] bg-[#111827]">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-[#1E293B] bg-[#0B1020] text-[11px] uppercase text-[#94A3B8]">
                          <th className="px-4 py-3">Name</th>
                          <th className="px-4 py-3">Phone</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E293B] text-xs">
                        {myAssignedProjectLeads.map((lead) => (
                            <tr key={lead.id} className="hover:bg-[#1E293B]/30">
                              <td className="px-4 py-3">
                                <button
                                  type="button"
                                  onClick={() => setSelectedLeadId(lead.id)}
                                  className="font-medium text-[#60A5FA] hover:text-white hover:underline"
                                >
                                  {lead.name}
                                </button>
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-[#CBD5E1]">{lead.phone || '—'}</td>
                              <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={lead.status} /></td>
                              <td className="px-4 py-3 whitespace-nowrap text-[#CBD5E1]">{formatDateOnly(lead.dateAdded)}</td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => setSelectedLeadId(lead.id)}
                                  className="rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-1.5 text-[11px] font-medium text-white hover:border-[#2563EB] hover:bg-[#2563EB]/15"
                                >
                                  Update Status
                                </button>
                              </td>
                            </tr>
                          ))}
                        {myAssignedProjectLeads.length === 0 && (
                          <tr>
                            <td colSpan={5} className="px-4 py-10 text-center text-[#94A3B8]">
                              No leads match the selected filters.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h1 className="text-xl sm:text-2xl font-semibold text-white">
                      {activeProject.name} — My Assigned Leads ({currentUser.name})
                    </h1>
                    <p className="text-xs sm:text-sm text-[#94A3B8] mt-0.5">
                      Leads assigned to {currentUser.name} inside <strong className="text-white">{activeProject.name}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAddLeadModalOpen(true)}
                    className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#2563EB] px-3 py-2 text-xs font-medium text-white hover:bg-[#3B82F6]"
                  >
                    <Plus className="h-4 w-4" />
                    Add Lead
                  </button>
                </div>
                <LeadsTableModule
                  leadsData={filteredProjectLeads.filter((l) => l.assignedToId === currentUser.id)}
                  projects={projects}
                  team={projectTeam}
                  myLeadsMode
                  fixedProjectId={activeProject.id}
                  canAdminProject={false}
                  duplicateLeadIds={new Set()}
                  onSelectLead={(id) => setSelectedLeadId(id)}
                  onUpdateLead={(id) => setUpdateModalLeadId(id)}
                  onReassignLead={(id) => setReassignModalLeadId(id)}
                  onBulkAssign={handleBulkAssignLeads}
                  onRemoveDuplicates={handleRemoveDuplicateLeads}
                  onOpenImportModal={() => setImportLeadModalOpen(true)}
                  onExportCSV={handleExportCSV}
                />
              </div>
            )
          )}
          {activeRoute === 'team' && renderTeamManagement()}
          {activeRoute === 'tl-workspace' && renderTeamLeaderWorkspace()}
          {activeRoute === 'followups' && renderFollowUps()}
          {activeRoute === 'reports' && renderReports()}
          {activeRoute === 'notifications' && renderNotifications()}
          {activeRoute === 'settings' && renderSettings()}
        </main>
      </div>

      {/* ==================================================================== */}
      {/* SLIDE-OVER LEAD DETAIL DRAWER                                        */}
      {/* ==================================================================== */}
      {selectedLeadId && (() => {
        const lead = leads.find((item) => item.id === selectedLeadId);
        if (!lead) return null;
        const project = projects.find((p) => p.id === lead.projectId);
        const assignee = team.find((m) => m.id === lead.assignedToId);
        const leadActivities = activities.filter((a) => a.leadId === lead.id);
        const leadFollowUps = followUps.filter((f) => f.leadId === lead.id);
        const cleanPhone = lead.phone.replace(/[^0-9]/g, '');

        if (activeRoute === 'my-leads') {
          return (
            <SalesExecutiveLeadDetailsModal
              lead={lead}
              onClose={() => setSelectedLeadId(null)}
              onSubmit={(status, payload) => {
                handleUpdateLeadStatus(lead.id, status, payload);
                setSelectedLeadId(null);
              }}
            />
          );
        }

        return (
          <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs">
            <div className="w-full max-w-xl bg-[#0B1020] border-l border-[#1E293B] h-full flex flex-col overflow-hidden shadow-2xl">
              <div className="p-5 border-b border-[#1E293B] bg-[#111827] flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-mono text-[#00C8FF]">{lead.id}</span>
                    <StatusBadge status={lead.status} />
                  </div>
                  <h2 className="text-lg font-semibold text-white mt-1">{lead.name}</h2>
                  <p className="text-xs text-[#94A3B8]">{project?.name} · Source: {lead.source}</p>
                </div>
                <button
                  onClick={() => setSelectedLeadId(null)}
                  className="p-1.5 rounded-lg bg-[#0B1020] border border-[#1E293B] text-[#94A3B8] hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 border-b border-[#1E293B] bg-[#080B12] grid grid-cols-2 sm:grid-cols-4 gap-2">
                <a
                  href={`tel:${lead.phone}`}
                  className="py-2 px-3 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white border border-emerald-500/30 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Phone className="w-3.5 h-3.5" /> Call
                </a>
                <a
                  href={`https://wa.me/${cleanPhone}`}
                  target="_blank"
                  rel="noreferrer"
                  className="py-2 px-3 rounded-lg bg-[#25D366]/15 hover:bg-[#25D366] text-[#25D366] hover:text-black border border-[#25D366]/30 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                >
                  <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                </a>
                {lead.projectId === activeProjectId && (
                  <>
                    <button
                      onClick={() => setUpdateModalLeadId(lead.id)}
                      className="py-2 px-3 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Update Lead
                    </button>
                    <button
                      onClick={() => setReassignModalLeadId(lead.id)}
                      className="py-2 px-3 rounded-lg bg-[#111827] hover:bg-[#1E293B] border border-[#1E293B] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Reassign
                    </button>
                  </>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-[#111827] border border-[#1E293B]">
                    <span className="text-[#94A3B8] block">Primary Phone</span>
                    <span className="text-white font-medium mt-0.5 block">{lead.phone}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-[#111827] border border-[#1E293B]">
                    <span className="text-[#94A3B8] block">Email Address</span>
                    <span className="text-white font-medium mt-0.5 block truncate">{lead.email}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-[#111827] border border-[#1E293B]">
                    <span className="text-[#94A3B8] block">Assigned Advisor</span>
                    <span className="text-white font-medium mt-0.5 block">{assignee?.name || 'Unassigned'}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-[#111827] border border-[#1E293B]">
                    <span className="text-[#94A3B8] block">Budget / Ticket</span>
                    <span className="text-[#00C8FF] font-medium mt-0.5 block">{lead.budget || 'Not Specified'}</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#111827] border border-[#1E293B] space-y-2 text-xs">
                  <div className="font-semibold text-white">Requirements & Latest Notes</div>
                  {lead.requirements && (
                    <div className="text-[#00C8FF]">Requirement: {lead.requirements}</div>
                  )}
                  <p className="text-[#94A3B8] leading-relaxed">{lead.notes}</p>
                </div>

                <div className="p-4 rounded-xl bg-[#111827] border border-[#1E293B] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">Documents & Brochures ({lead.documents.length})</span>
                    {lead.projectId === activeProjectId && (
                      <button
                        onClick={() => {
                          const mockDoc: LeadDocument = {
                            id: 'doc-' + Date.now(),
                            name: `SiteVisit_Pass_${lead.id}.pdf`,
                            size: '640 KB',
                            uploadedAt: new Date().toISOString().slice(0, 10),
                            type: 'Pass',
                          };
                          setLeads((prev) =>
                            prev.map((l) => (l.id === lead.id ? { ...l, documents: [...l.documents, mockDoc] } : l))
                          );
                          triggerToast('Attached mock document to lead dossier');
                        }}
                        className="text-[11px] text-[#3B82F6] hover:text-[#00C8FF] font-medium"
                      >
                        + Attach Document
                      </button>
                    )}
                  </div>
                  {lead.documents.length > 0 ? (
                    <div className="space-y-2">
                      {lead.documents.map((doc) => (
                        <div key={doc.id} className="flex items-center justify-between p-2.5 rounded-lg bg-[#0B1020] border border-[#1E293B] text-xs">
                          <div className="flex items-center gap-2 truncate">
                            <FileText className="w-4 h-4 text-[#00C8FF] shrink-0" />
                            <span className="text-white truncate">{doc.name}</span>
                          </div>
                          <span className="text-[11px] text-[#94A3B8] shrink-0">{doc.size}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#64748B]">No documents attached yet.</p>
                  )}
                </div>

                {leadFollowUps.length > 0 && (
                  <div className="p-4 rounded-xl bg-[#111827] border border-[#1E293B] space-y-2.5">
                    <div className="text-xs font-semibold text-white">Scheduled Follow-ups</div>
                    {leadFollowUps.map((f) => (
                      <div key={f.id} className="p-2.5 rounded-lg bg-[#0B1020] border border-[#1E293B] text-xs flex items-center justify-between">
                        <div>
                          <span className="text-[#00C8FF] font-medium">{f.type}</span>
                          <span className="text-[#94A3B8] ml-2">{formatDateTime(f.scheduledFor)}</span>
                        </div>
                        <span className="text-[11px] text-amber-400">{f.status}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-3">
                  <div className="text-xs font-semibold text-white">Activity History</div>
                  <div className="space-y-3">
                    {leadActivities.map((act) => (
                      <div key={act.id} className="p-3 rounded-lg bg-[#111827] border border-[#1E293B] text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-white">{act.title}</span>
                          <span className="text-[10px] text-[#64748B]">{formatDateTime(act.timestamp)}</span>
                        </div>
                        <p className="text-[#94A3B8] mt-1">{act.description}</p>
                        <div className="text-[10px] text-[#3B82F6] mt-1">By {act.actorName}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ==================================================================== */}
      {/* DYNAMIC LEAD UPDATE MODAL                                            */}
      {/* ==================================================================== */}
      {updateModalLeadId && (() => {
        const lead = leads.find((item) => item.id === updateModalLeadId);
        if (!lead) return null;
        const onSubmit = (status: LeadStatus, payload: { notes: string; nextFollowUpDate?: string }) =>
          handleUpdateLeadStatus(updateModalLeadId, status, payload);
        if (activeRoute === 'my-leads') {
          return (
            <SalesExecutiveLeadUpdateModal
              lead={lead}
              onClose={() => setUpdateModalLeadId(null)}
              onSubmit={onSubmit}
            />
          );
        }
        return (
          <DynamicLeadUpdateModal
            lead={lead}
            onClose={() => setUpdateModalLeadId(null)}
            onSubmit={(status, payload) => handleUpdateLeadStatus(updateModalLeadId, status, payload)}
          />
        );
      })()}

      {/* ==================================================================== */}
      {/* LEAD REASSIGNMENT MODAL (SCOPED TO ACTIVE PROJECT SQUAD)             */}
      {/* ==================================================================== */}
      {reassignModalLeadId && (
        <LeadReassignModal
          lead={leads.find((l) => l.id === reassignModalLeadId)!}
          team={projectTeam}
          leads={projectLeads}
          onClose={() => setReassignModalLeadId(null)}
          onConfirm={(newEmpId, reason) => handleReassignLead(reassignModalLeadId, newEmpId, reason)}
        />
      )}

      {/* ==================================================================== */}
      {/* SINGLE LEAD CREATION (SCOPED TO MY LEADS)                            */}
      {/* ==================================================================== */}
      {addLeadModalOpen && (
        <AddLeadModal
          activeProject={activeProject}
          projects={[activeProject]}
          team={projectTeam}
          fixedAssignee={currentUser}
          onClose={() => setAddLeadModalOpen(false)}
          onCreate={(leadData) => {
            const now = new Date().toISOString();
            setLeads((previous) => [{
              ...leadData,
              id: `lead-${window.crypto.randomUUID()}`,
              status: 'New / Not Contacted',
              dateAdded: now,
              assignedAt: now,
            }, ...previous]);
            setAddLeadModalOpen(false);
            triggerToast('Lead added to My Leads');
          }}
        />
      )}

      {/* ==================================================================== */}
      {/* IMPORT LEADS MODAL (SCOPED TO ACTIVE PROJECT)                       */}
      {/* ==================================================================== */}
      {importLeadModalOpen && (
        <ImportLeadsModal
          activeProject={activeProject}
          projects={leadEntryProjects}
          leads={leads}
          team={team}
          onClose={() => setImportLeadModalOpen(false)}
          onImport={(importedLeads) => {
            setLeads((previous) => [...importedLeads, ...previous]);
            setImportLeadModalOpen(false);
            const projectName = projects.find((project) => project.id === importedLeads[0]?.projectId)?.name || activeProject.name;
            triggerToast(`Imported ${importedLeads.length} leads into ${projectName}`);
          }}
        />
      )}

      {/* ==================================================================== */}
      {/* CREATE / EDIT PROJECT MODAL (AUTO-SWITCHES ON CREATE)                */}
      {/* ==================================================================== */}
      {projectModalState && (
        <ProjectFormModal
          mode={projectModalState.mode}
          initialProject={projectModalState.project}
          teamMembers={projectModalState.mode === 'create'
            ? team.filter((member) => member.id !== currentUserId)
            : []}
          onClose={() => setProjectModalState(null)}
          onSave={handleSaveProject}
        />
      )}

      {/* ==================================================================== */}
      {/* DELETE PROJECT CONFIRMATION DIALOG                                   */}
      {/* ==================================================================== */}
      {deleteProjectConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="bg-[#111827] border border-[#1E293B] rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-400">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="text-base font-semibold text-white">Delete Project Workspace?</h3>
            </div>
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              Are you sure you want to remove <strong className="text-white">{deleteProjectConfirm.name}</strong>? You will automatically be switched to another authorized project workspace.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                onClick={() => setDeleteProjectConfirm(null)}
                className="px-4 py-2 rounded-lg bg-[#0B1020] border border-[#1E293B] text-xs text-white"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  const remaining = accessibleProjects.filter((p) => p.id !== deleteProjectConfirm.id);
                  setProjects((prev) => prev.filter((p) => p.id !== deleteProjectConfirm.id));
                  if (remaining.length > 0 && activeProject.id === deleteProjectConfirm.id) {
                    setActiveProjectId(remaining[0].id);
                  }
                  triggerToast(`Deleted project ${deleteProjectConfirm.name}`);
                  setDeleteProjectConfirm(null);
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs text-white font-medium"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {removeMemberConfirm && (() => {
        const assignedLeadCount = projectLeads.filter((lead) => lead.assignedToId === removeMemberConfirm.id).length;
        const pendingFollowUpCount = projectFollowUps.filter(
          (followUp) => followUp.assignedToId === removeMemberConfirm.id && followUp.status === 'Pending'
        ).length;
        const hasOtherProjectAccess = removeMemberConfirm.memberships.some(
          (membership) => membership.projectId !== activeProject.id
        );

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="w-full max-w-md space-y-4 rounded-xl border border-rose-500/30 bg-[#111827] p-6">
              <div className="flex items-center gap-3 text-rose-400">
                <AlertTriangle className="h-5 w-5" />
                <h3 className="text-base font-semibold text-white">Remove Team Member?</h3>
              </div>
              <p className="text-sm leading-relaxed text-[#94A3B8]">
                Remove <strong className="text-white">{removeMemberConfirm.name}</strong> from{' '}
                <strong className="text-white">{activeProject.name}</strong>?
                {hasOtherProjectAccess
                  ? ' They will keep access to their other projects.'
                  : ' They have no other project memberships, so their account will be deactivated.'}
              </p>
              <p className="text-xs leading-relaxed text-[#94A3B8]">
                {assignedLeadCount} assigned lead{assignedLeadCount === 1 ? '' : 's'} will return to the unassigned pool.
                {' '}{pendingFollowUpCount} pending follow-up{pendingFollowUpCount === 1 ? '' : 's'} will be reassigned to you.
              </p>
              <div className="flex justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setRemoveMemberConfirm(null)}
                  className="rounded-lg border border-[#1E293B] bg-[#0B1020] px-4 py-2 text-xs text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const memberToRemove = removeMemberConfirm;
                    setTeam((previous) =>
                      previous.map((member) => {
                        if (member.id !== memberToRemove.id) return member;
                        const memberships = member.memberships.filter(
                          (membership) => membership.projectId !== activeProject.id
                        );
                        return {
                          ...member,
                          memberships,
                          availability: memberships.length === 0 ? 'Deactivated' : member.availability,
                        };
                      })
                    );
                    setLeads((previous) =>
                      previous.map((lead) =>
                        lead.projectId === activeProject.id && lead.assignedToId === memberToRemove.id
                          ? {
                              ...lead,
                              previousAssignedToId: memberToRemove.id,
                              assignedToId: null,
                              inactiveAssignmentOwnerId: undefined,
                              assignedAt: undefined,
                              isEscalated: false,
                              isOverdue: false,
                            }
                          : lead
                      )
                    );
                    setFollowUps((previous) =>
                      previous.map((followUp) =>
                        followUp.projectId === activeProject.id &&
                        followUp.assignedToId === memberToRemove.id &&
                        followUp.status === 'Pending'
                          ? { ...followUp, assignedToId: currentUserId }
                          : followUp
                      )
                    );
                    triggerToast(`Removed ${memberToRemove.name} from ${activeProject.name}`);
                    setRemoveMemberConfirm(null);
                  }}
                  className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-500"
                >
                  Remove from project
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {deleteTeamMemberConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md space-y-4 rounded-xl border border-rose-500/30 bg-[#111827] p-6">
            <div className="flex items-center gap-3 text-rose-400">
              <AlertTriangle className="h-5 w-5" />
              <h3 className="text-base font-semibold text-white">Remove Member from All Projects?</h3>
            </div>
            <p className="text-sm leading-relaxed text-[#94A3B8]">
              This will remove <strong className="text-white">{deleteTeamMemberConfirm.name}</strong> from every project and deactivate their account. Their lead and activity history will be preserved.
            </p>
            <p className="text-xs leading-relaxed text-[#94A3B8]">
              Their assigned leads will return to the unassigned pool, and pending follow-ups will be reassigned to you.
            </p>
            {deleteTeamMemberError && (
              <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                {deleteTeamMemberError}
              </p>
            )}
            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={deletingTeamMember}
                onClick={() => {
                  setDeleteTeamMemberConfirm(null);
                  setDeleteTeamMemberError(null);
                }}
                className="rounded-lg border border-[#1E293B] bg-[#0B1020] px-4 py-2 text-xs text-white disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingTeamMember}
                onClick={async () => {
                  setDeletingTeamMember(true);
                  setDeleteTeamMemberError(null);
                  try {
                    const response = await fetch(
                      `/api/admin/team-members/${encodeURIComponent(deleteTeamMemberConfirm.id)}`,
                      {
                        method: 'DELETE',
                        headers: { 'X-Client-Id': clientId.current },
                      }
                    );
                    const result = await response.json() as {
                      data?: CrmState;
                      revision?: number;
                      error?: string;
                    };
                    if (!response.ok) {
                      throw new Error(result.error || `Could not remove team member (${response.status}).`);
                    }
                    if (!result.data || typeof result.revision !== 'number' || !Number.isSafeInteger(result.revision)) {
                      throw new Error('The server returned an invalid response while removing the team member.');
                    }
                    applyServerStateRef.current(result.data, result.revision);
                    setDatabaseError(null);
                    triggerToast(`Removed ${deleteTeamMemberConfirm.name} from all projects`);
                    setDeleteTeamMemberConfirm(null);
                  } catch (error) {
                    setDeleteTeamMemberError(
                      error instanceof Error ? error.message : 'Could not remove the team member.'
                    );
                  } finally {
                    setDeletingTeamMember(false);
                  }
                }}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {deletingTeamMember ? 'Removing…' : 'Remove from all projects'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* ADD / EDIT TEAM MEMBER MODAL (SCOPED TO ACTIVE PROJECT)              */}
      {/* ==================================================================== */}
      {existingTeamMemberModalOpen && (
        <ExistingTeamMemberModal
          activeProject={activeProject}
          members={availableCrmMembers}
          onClose={() => setExistingTeamMemberModalOpen(false)}
          onSave={handleAddExistingMembers}
        />
      )}
      {crmInviteModalOpen && isCrmAdmin && (
        <CrmTeamInviteModal
          projects={crmAdminProjects}
          onClose={() => setCrmInviteModalOpen(false)}
          onSave={handleCrmTeamInvite}
        />
      )}
      {memberModalState && (
        <TeamMemberModal
          mode={memberModalState.mode}
          initialMember={memberModalState.member}
          activeProject={activeProject}
          onClose={() => setMemberModalState(null)}
          onSave={async (memberData) => {
            if (memberModalState.mode === 'add') {
              const response = await fetch('/api/auth/invitations', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  member: {
                    ...memberData,
                    memberships: [{ projectId: activeProject.id, role: memberData.roleInProject }],
                  },
                }),
              });
              const result = await response.json();
              if (!response.ok) throw new Error(result.error || `Could not invite team member (${response.status}).`);
              setTeam((previous) => [...previous.filter((member) => member.id !== result.member.id), result.member]);
              setPendingInvite({
                email: result.member.email,
                url: result.inviteUrl,
                emailSent: result.emailSent,
                emailError: result.emailError,
              });
              triggerToast(`Invitation created for ${result.member.name}`);
            } else if (memberModalState.member) {
              setTeam((prev) =>
                prev.map((m) => {
                  if (m.id !== memberModalState.member!.id) return m;
                  const updatedMemberships = m.memberships.map((mem) =>
                    mem.projectId === activeProject.id ? { ...mem, role: memberData.roleInProject } : mem
                  );
                  return {
                    ...m,
                    name: memberData.name,
                    email: memberData.email,
                    phone: memberData.phone,
                    availability: memberData.availability,
                    targetMonthly: memberData.targetMonthly,
                    memberships: updatedMemberships,
                  };
                })
              );
              triggerToast(`Updated ${memberData.name} in ${activeProject.name}`);
            }
            setMemberModalState(null);
          }}
        />
      )}
      {resetPasswordMember && (
        <ResetPasswordModal
          member={resetPasswordMember}
          project={activeProject}
          onClose={() => setResetPasswordMember(null)}
          onSave={async (password) => {
            const response = await fetch(
              `/api/admin/team-members/${encodeURIComponent(resetPasswordMember.id)}/password?projectId=${encodeURIComponent(activeProject.id)}`,
              {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ password }),
              }
            );
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || `Could not reset password (${response.status}).`);
            setResetPasswordMember(null);
            triggerToast(`Password reset for ${resetPasswordMember.name}; they can now sign in on their new device`);
          }}
        />
      )}
      {pendingInvite && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg space-y-4 rounded-xl border border-[#1E293B] bg-[#111827] p-6 shadow-2xl">
            <h2 className="text-lg font-semibold text-white">Team invitation created</h2>
            <p className="text-sm text-[#94A3B8]">
              {pendingInvite.emailSent
                ? `An invitation email was sent to ${pendingInvite.email}.`
                : pendingInvite.emailError || `Email could not be sent to ${pendingInvite.email}.`}
            </p>
            <label className="block text-xs text-[#94A3B8]">
              Share this one-time link
              <input readOnly value={pendingInvite.url} className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2 text-xs text-white" />
            </label>
            {pendingInvite.copyError && <p role="alert" className="text-xs text-rose-300">{pendingInvite.copyError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(pendingInvite.url).then(() => {
                    triggerToast('Invitation link copied');
                  }).catch((error: unknown) => {
                    setPendingInvite((invite) => invite
                      ? { ...invite, copyError: error instanceof Error ? `Could not copy link: ${error.message}` : 'Could not copy invitation link.' }
                      : invite);
                  });
                }}
                className="rounded-lg border border-[#1E293B] bg-[#0B1020] px-4 py-2 text-xs text-white"
              >
                Copy link
              </button>
              <button type="button" onClick={() => setPendingInvite(null)} className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-medium text-white">
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 6. REUSABLE LEADS TABLE MODULE (PROJECT-ISOLATED)
// ============================================================================

interface LeadsTableModuleProps {
  leadsData: Lead[];
  projects: Project[];
  team: TeamMember[];
  myLeadsMode?: boolean;
  fixedProjectId?: string;
  canAdminProject: boolean;
  duplicateLeadIds: Set<string>;
  onSelectLead: (id: string) => void;
  onUpdateLead: (id: string) => void;
  onReassignLead: (id: string) => void;
  onBulkAssign: (leadIds: string[], memberId: string) => void;
  onRemoveDuplicates: () => void;
  onOpenImportModal: () => void;
  onExportCSV: (rows: Lead[]) => void;
}

const LeadsTableModule: React.FC<LeadsTableModuleProps> = ({
  leadsData,
  projects,
  team,
  myLeadsMode = false,
  fixedProjectId,
  canAdminProject,
  duplicateLeadIds,
  onSelectLead,
  onUpdateLead,
  onReassignLead,
  onBulkAssign,
  onRemoveDuplicates,
  onOpenImportModal,
  onExportCSV,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState(fixedProjectId || 'ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [employeeFilter, setEmployeeFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [sortField, setSortField] = useState<'dateAdded' | 'name' | 'status'>('dateAdded');
  const [sortAsc, setSortAsc] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedLeadIds, setSelectedLeadIds] = useState<Set<string>>(new Set());
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  const [bulkAssignMemberId, setBulkAssignMemberId] = useState('');
  const pageSize = 7;

  useEffect(() => {
    setProjectFilter(fixedProjectId || 'ALL');
    setSelectedLeadIds(new Set());
    setCurrentPage(1);
  }, [fixedProjectId]);

  const filteredAndSorted = useMemo(() => {
    return leadsData
      .filter((l) => {
        if (projectFilter !== 'ALL' && l.projectId !== projectFilter) return false;
        if (statusFilter !== 'ALL' && l.status !== statusFilter) return false;
        if (employeeFilter === 'UNASSIGNED' && l.assignedToId !== null) return false;
        if (employeeFilter !== 'ALL' && employeeFilter !== 'UNASSIGNED' && l.assignedToId !== employeeFilter) return false;
        if (sourceFilter !== 'ALL' && l.source !== sourceFilter) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          if (
            !l.name.toLowerCase().includes(q) &&
            !l.phone.toLowerCase().includes(q) &&
            !l.email.toLowerCase().includes(q) &&
            !l.id.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortField === 'dateAdded') {
          cmp = new Date(a.dateAdded).getTime() - new Date(b.dateAdded).getTime();
        } else if (sortField === 'name') {
          cmp = a.name.localeCompare(b.name);
        } else if (sortField === 'status') {
          cmp = a.status.localeCompare(b.status);
        }
        return sortAsc ? cmp : -cmp;
      });
  }, [leadsData, projectFilter, statusFilter, employeeFilter, sourceFilter, searchQuery, sortField, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / pageSize));
  const paginatedRows = filteredAndSorted.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const sourceOptions = Array.from(new Set([
    'Meta Ads',
    'Google Search',
    '99acres',
    'MagicBricks',
    'Website',
    'Referral',
    'Walk-in',
    ...leadsData.map((lead) => lead.source).filter(Boolean),
  ])).sort((left, right) => left.localeCompare(right));

  const toggleSort = (field: 'dateAdded' | 'name' | 'status') => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  return (
    <div className="bg-[#111827] border border-[#1E293B] rounded-xl overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 border-b border-[#1E293B] space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Filter by name, phone, email, ID..."
              className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-[#64748B] focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {canAdminProject && selectedLeadIds.size > 0 && (
              <>
                <button
                  onClick={() => setBulkAssignOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-xs text-white font-medium"
                >
                  <Users className="w-3.5 h-3.5" /> Assign {selectedLeadIds.size} selected
                </button>
                <button
                  onClick={() => setSelectedLeadIds(new Set())}
                  className="px-3 py-2 rounded-lg bg-[#0B1020] border border-[#1E293B] text-xs text-[#94A3B8] hover:text-white"
                >
                  Clear selection
                </button>
              </>
            )}
            {canAdminProject && duplicateLeadIds.size > 0 && (
              <button
                onClick={onRemoveDuplicates}
                title="Keep the earliest lead in each duplicate group and remove the others"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs text-rose-300 font-medium"
              >
                <Trash2 className="w-3.5 h-3.5" /> Remove {duplicateLeadIds.size} duplicates
              </button>
            )}
            <button
              onClick={onOpenImportModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B1020] hover:bg-[#1E293B] border border-[#1E293B] text-xs text-white font-medium"
            >
              <Upload className="w-3.5 h-3.5 text-[#00C8FF]" /> Upload lead list
            </button>
            <button
              onClick={() => onExportCSV(filteredAndSorted)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B1020] hover:bg-[#1E293B] border border-[#1E293B] text-xs text-white font-medium"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" /> Export ({filteredAndSorted.length})
            </button>
          </div>
        </div>

        {/* Multi-Criteria Dropdown Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {!fixedProjectId && (
            <select
              value={projectFilter}
              onChange={(e) => {
                setProjectFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-1.5 text-xs text-white"
            >
              <option value="ALL">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          )}

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-1.5 text-xs text-white"
          >
            <option value="ALL">All Statuses</option>
            {([
              'Interested',
              'New / Not Contacted',
              'Not Picked',
              'Cannot Reach',
              'Not Interested',
              'Busy',
              'Next Follow-up',
              'Visit Schedule',
              'Visit Done',
              'Lead Closed',
            ] as LeadStatus[]).map(
              (st) => (
                <option key={st} value={st}>{st}</option>
              )
            )}
          </select>

          <select
            value={employeeFilter}
            onChange={(e) => {
              setEmployeeFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-1.5 text-xs text-white"
          >
            <option value="ALL">All Advisors</option>
            <option value="UNASSIGNED">Unassigned Only</option>
            {team.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-1.5 text-xs text-white"
          >
            <option value="ALL">All Sources</option>
            {sourceOptions.map((src) => <option key={src} value={src}>{src}</option>)}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#1E293B] bg-[#0B1020] text-[11px] uppercase tracking-wider text-[#94A3B8]">
              {canAdminProject && !myLeadsMode && (
                <th className="py-3 px-3">
                  <input
                    type="checkbox"
                    aria-label="Select all filtered leads"
                    checked={filteredAndSorted.length > 0 && filteredAndSorted.every((lead) => selectedLeadIds.has(lead.id))}
                    onChange={(event) => {
                      setSelectedLeadIds((previous) => {
                        const next = new Set(previous);
                        filteredAndSorted.forEach((lead) => {
                          if (event.target.checked) next.add(lead.id);
                          else next.delete(lead.id);
                        });
                        return next;
                      });
                    }}
                    className="accent-blue-500"
                  />
                </th>
              )}
              {myLeadsMode ? (
                <>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Action</th>
                </>
              ) : (
                <>
                  <th className="py-3 px-4 cursor-pointer hover:text-white" onClick={() => toggleSort('name')}>
                    <div className="inline-flex items-center gap-1">
                      Lead Name <ArrowUpDown className="w-3 h-3" />
                    </div>
                  </th>
                  <th className="py-3 px-4">Phone & Email</th>
                  <th className="py-3 px-4">Project</th>
                  <th className="py-3 px-4">Source</th>
                  <th className="py-3 px-4">Assigned To</th>
                  <th className="py-3 px-4 cursor-pointer hover:text-white" onClick={() => toggleSort('status')}>
                    <div className="inline-flex items-center gap-1">
                      Status <ArrowUpDown className="w-3 h-3" />
                    </div>
                  </th>
                  <th className="py-3 px-4 cursor-pointer hover:text-white" onClick={() => toggleSort('dateAdded')}>
                    <div className="inline-flex items-center gap-1">
                      Date Added <ArrowUpDown className="w-3 h-3" />
                    </div>
                  </th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E293B] text-xs">
            {paginatedRows.map((lead) => {
              const proj = projects.find((p) => p.id === lead.projectId);
              const emp = team.find((m) => m.id === lead.assignedToId);
              return (
                <tr
                  key={lead.id}
                  onClick={myLeadsMode ? undefined : () => onSelectLead(lead.id)}
                  className={`hover:bg-[#1E293B]/35 transition-colors ${myLeadsMode ? '' : 'cursor-pointer'}`}
                >
                  {canAdminProject && !myLeadsMode && (
                    <td className="py-3 px-3" onClick={(event) => event.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select ${lead.name}`}
                        checked={selectedLeadIds.has(lead.id)}
                        onChange={(event) => {
                          setSelectedLeadIds((previous) => {
                            const next = new Set(previous);
                            if (event.target.checked) next.add(lead.id);
                            else next.delete(lead.id);
                            return next;
                          });
                        }}
                        className="accent-blue-500"
                      />
                    </td>
                  )}
                  {myLeadsMode ? (
                    <>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => onSelectLead(lead.id)}
                          className="font-medium text-[#60A5FA] hover:text-white hover:underline"
                        >
                          {lead.name}
                        </button>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-white">{lead.phone || '—'}</td>
                    </>
                  ) : (
                    <>
                      <td className="py-3 px-4">
                        <div className="font-medium text-white">{lead.name}</div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono text-[#64748B]">{lead.id}</span>
                          {duplicateLeadIds.has(lead.id) && (
                            <span className="text-[9px] font-medium text-rose-300">Duplicate</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-white">{lead.phone}</div>
                        <div className="text-[11px] text-[#94A3B8] truncate max-w-[160px]">{lead.email}</div>
                      </td>
                      <td className="py-3 px-4 text-[#94A3B8]">{proj?.name}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-[#0B1020] border border-[#1E293B] text-[11px] text-[#94A3B8]">
                          {lead.source}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {emp ? (
                          <span className="text-white">{emp.name}</span>
                        ) : (
                          <span className="text-amber-400 font-medium">Unassigned</span>
                        )}
                      </td>
                    </>
                  )}
                  <td className="py-3 px-4">
                    <StatusBadge status={lead.status} />
                  </td>
                  <td className="py-3 px-4 text-[#94A3B8] whitespace-nowrap">
                    {formatDateOnly(lead.dateAdded)}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => myLeadsMode ? onSelectLead(lead.id) : onUpdateLead(lead.id)}
                      className="px-2.5 py-1 rounded bg-[#2563EB]/15 hover:bg-[#2563EB] text-[#3B82F6] hover:text-white border border-[#2563EB]/30 text-[11px] font-medium transition-colors"
                    >
                      {myLeadsMode ? 'Update Status' : 'Update'}
                    </button>
                    {!myLeadsMode && (
                      <button
                        onClick={() => onReassignLead(lead.id)}
                        className="px-2 py-1 rounded bg-[#0B1020] hover:bg-[#1E293B] border border-[#1E293B] text-[#94A3B8] hover:text-white text-[11px]"
                        title="Reassign Lead"
                      >
                        <RefreshCw className="w-3 h-3 inline" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {paginatedRows.length === 0 && (
              <tr>
                <td colSpan={myLeadsMode ? 5 : canAdminProject ? 9 : 8} className="py-10 text-center text-xs text-[#94A3B8]">
                  No leads match the current search or filter criteria.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="px-4 py-3 border-t border-[#1E293B] bg-[#0B1020]/50 flex items-center justify-between text-xs text-[#94A3B8]">
        <span>
          Showing {filteredAndSorted.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} to{' '}
          {Math.min(currentPage * pageSize, filteredAndSorted.length)} of {filteredAndSorted.length} leads
        </span>
        <div className="flex items-center gap-1.5">
          <button
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            className="px-2.5 py-1 rounded bg-[#111827] border border-[#1E293B] disabled:opacity-40 hover:text-white"
          >
            Prev
          </button>
          <span className="px-2 text-white font-medium">
            Page {currentPage} / {totalPages}
          </span>
          <button
            disabled={currentPage >= totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            className="px-2.5 py-1 rounded bg-[#111827] border border-[#1E293B] disabled:opacity-40 hover:text-white"
          >
            Next
          </button>
        </div>
      </div>
      {bulkAssignOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md space-y-4 rounded-xl border border-[#1E293B] bg-[#111827] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">Assign selected leads</h2>
                <p className="mt-1 text-xs text-[#94A3B8]">{selectedLeadIds.size} leads in {projects.find((project) => project.id === fixedProjectId)?.name || 'this project'}</p>
              </div>
              <button type="button" onClick={() => setBulkAssignOpen(false)} aria-label="Close assignment dialog" className="text-[#94A3B8] hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <label className="block text-xs text-[#94A3B8]">
              Team member
              <select
                value={bulkAssignMemberId}
                onChange={(event) => setBulkAssignMemberId(event.target.value)}
                className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2.5 text-sm text-white"
              >
                <option value="">Select a project member</option>
                {team.map((member) => (
                  <option key={member.id} value={member.id}>{member.name}</option>
                ))}
              </select>
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setBulkAssignOpen(false)} className="rounded-lg border border-[#1E293B] bg-[#0B1020] px-4 py-2 text-xs text-white">
                Cancel
              </button>
              <button
                type="button"
                disabled={!bulkAssignMemberId || team.length === 0}
                onClick={() => {
                  onBulkAssign(Array.from(selectedLeadIds), bulkAssignMemberId);
                  setSelectedLeadIds(new Set());
                  setBulkAssignOpen(false);
                  setBulkAssignMemberId('');
                }}
                className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-medium text-white disabled:opacity-50"
              >
                Assign leads
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 7. DYNAMIC STATUS-DRIVEN LEAD UPDATE MODAL (WITH STRICT VALIDATION)
// ============================================================================

const SalesExecutiveLeadDetailsModal: React.FC<{
  lead: Lead;
  onClose: () => void;
  onSubmit: (status: LeadStatus, payload: { notes: string; nextFollowUpDate?: string }) => void;
}> = ({ lead, onClose, onSubmit }) => {
  const cleanPhone = lead.phone.replace(/[^0-9]/g, '');

  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sales-lead-details-title"
      className="w-full max-w-md overflow-hidden rounded-xl border border-[#1E293B] bg-[#111827] shadow-2xl"
    >
      <div className="flex items-start justify-between border-b border-[#1E293B] bg-[#0B1020] p-5">
        <div>
          <h2 id="sales-lead-details-title" className="text-base font-semibold text-white">Client Details</h2>
          <p className="mt-1 text-xs text-[#94A3B8]">{lead.name}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close client details" className="text-[#94A3B8] hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="space-y-4 p-5 text-sm">
        <div>
          <p className="text-xs text-[#64748B]">Name</p>
          <p className="mt-1 text-white">{lead.name}</p>
        </div>
        <div>
          <p className="text-xs text-[#64748B]">Phone</p>
          <p className="mt-1 text-white">{lead.phone || '—'}</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <a
            href={`tel:${lead.phone}`}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-600/20 px-3 py-2.5 text-xs font-medium text-emerald-300 hover:bg-emerald-600 hover:text-white"
          >
            <Phone className="h-4 w-4" /> Call
          </a>
          <a
            href={`https://wa.me/${cleanPhone}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#25D366]/30 bg-[#25D366]/15 px-3 py-2.5 text-xs font-medium text-[#25D366] hover:bg-[#25D366] hover:text-black"
          >
            <MessageSquare className="h-4 w-4" /> WhatsApp
          </a>
        </div>
        <SalesExecutiveLeadInlineStatusUpdate lead={lead} onSubmit={onSubmit} />
      </div>
      <div className="flex justify-end gap-2 border-t border-[#1E293B] bg-[#0B1020] p-4">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-[#1E293B] bg-[#111827] px-4 py-2 text-xs text-white"
        >
          Close
        </button>
      </div>
    </div>
  </div>
  );
};

const SalesExecutiveLeadInlineStatusUpdate: React.FC<{
  lead: Lead;
  onSubmit: (status: LeadStatus, payload: { notes: string; nextFollowUpDate?: string }) => void;
}> = ({ lead, onSubmit }) => {
  const [status, setStatus] = useState<LeadStatus | ''>(
    SALES_EXECUTIVE_STATUSES.includes(lead.status) ? lead.status : ''
  );
  const [nextCall, setNextCall] = useState('');
  const [remark, setRemark] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const requiresNextCall = status !== '' && STATUSES_REQUIRING_NEXT_CALL.includes(status);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    if (!status) {
      setErrorMessage('Select a lead status.');
      return;
    }
    if (requiresNextCall && !nextCall) {
      setErrorMessage('Next call date and time are required for this status.');
      return;
    }
    if (!remark.trim()) {
      setErrorMessage('Enter a remark before saving the update.');
      return;
    }
    onSubmit(status, {
      notes: remark.trim(),
      nextFollowUpDate: nextCall || undefined,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 border-t border-[#1E293B] pt-4">
      <h3 className="text-sm font-semibold text-white">Update Lead Status</h3>
      {errorMessage && (
        <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/15 p-3 text-xs text-rose-300">
          {errorMessage}
        </div>
      )}
      <label className="block text-xs text-[#94A3B8]">
        Lead status *
        <select
          required
          value={status}
          onChange={(event) => {
            const nextStatus = event.target.value as LeadStatus | '';
            setStatus(nextStatus);
            setErrorMessage(null);
            if (nextStatus && !STATUSES_REQUIRING_NEXT_CALL.includes(nextStatus)) setNextCall('');
          }}
          className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2.5 text-white"
        >
          <option value="">Select status</option>
          {SALES_EXECUTIVE_STATUSES.map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </select>
      </label>
      <label className="block text-xs text-[#94A3B8]">
        Next call date and time{requiresNextCall ? ' *' : ' (optional)'}
        <input
          type="datetime-local"
          required={requiresNextCall}
          value={nextCall}
          onChange={(event) => setNextCall(event.target.value)}
          className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2.5 text-white"
        />
      </label>
      <label className="block text-xs text-[#94A3B8]">
        Remark *
        <textarea
          required
          rows={3}
          value={remark}
          onChange={(event) => setRemark(event.target.value)}
          placeholder="Enter the conversation update or next steps..."
          className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2.5 text-white"
        />
      </label>
      <div className="flex justify-end">
        <button type="submit" className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:bg-[#3B82F6]">
          Save Lead Update
        </button>
      </div>
    </form>
  );
};

const SalesExecutiveLeadUpdateModal: React.FC<{
  lead: Lead;
  onClose: () => void;
  onSubmit: (status: LeadStatus, payload: { notes: string; nextFollowUpDate?: string }) => void;
}> = ({ lead, onClose, onSubmit }) => {
  const [status, setStatus] = useState<LeadStatus | ''>(
    SALES_EXECUTIVE_STATUSES.includes(lead.status) ? lead.status : ''
  );
  const [nextCall, setNextCall] = useState('');
  const [remark, setRemark] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const requiresNextCall = status !== '' && STATUSES_REQUIRING_NEXT_CALL.includes(status);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    if (!status) {
      setErrorMessage('Select a lead status.');
      return;
    }
    if (requiresNextCall && !nextCall) {
      setErrorMessage('Next call date and time are required for this status.');
      return;
    }
    if (!remark.trim()) {
      setErrorMessage('Enter a remark before saving the update.');
      return;
    }
    onSubmit(status, {
      notes: remark.trim(),
      nextFollowUpDate: nextCall || undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4">
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sales-lead-update-title"
        className="w-full max-w-lg overflow-hidden rounded-xl border border-[#1E293B] bg-[#111827] shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-[#1E293B] bg-[#0B1020] p-5">
          <div>
            <h2 id="sales-lead-update-title" className="text-base font-semibold text-white">Update Lead</h2>
            <p className="mt-1 text-xs text-[#94A3B8]">{lead.name} · {lead.phone}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close lead update" className="text-[#94A3B8] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          {errorMessage && (
            <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/15 p-3 text-rose-300">
              {errorMessage}
            </div>
          )}
          <label className="block text-[#94A3B8]">
            Lead status *
            <select
              required
              value={status}
              onChange={(event) => {
                const nextStatus = event.target.value as LeadStatus | '';
                setStatus(nextStatus);
                setErrorMessage(null);
                if (nextStatus && !STATUSES_REQUIRING_NEXT_CALL.includes(nextStatus)) setNextCall('');
              }}
              className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2.5 text-white"
            >
              <option value="">Select status</option>
              {SALES_EXECUTIVE_STATUSES.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>
          <label className="block text-[#94A3B8]">
            Next call date and time{requiresNextCall ? ' *' : ' (optional)'}
            <input
              type="datetime-local"
              required={requiresNextCall}
              value={nextCall}
              onChange={(event) => setNextCall(event.target.value)}
              className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2.5 text-white"
            />
          </label>
          <label className="block text-[#94A3B8]">
            Remark *
            <textarea
              required
              rows={4}
              value={remark}
              onChange={(event) => setRemark(event.target.value)}
              placeholder="Enter the conversation update or next steps..."
              className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2.5 text-white"
            />
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t border-[#1E293B] bg-[#0B1020] p-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#1E293B] bg-[#111827] px-4 py-2 text-xs text-white"
          >
            Cancel
          </button>
          <button type="submit" className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:bg-[#3B82F6]">
            Save Lead Update
          </button>
        </div>
      </form>
    </div>
  );
};

const DynamicLeadUpdateModal: React.FC<{
  lead: Lead;
  onClose: () => void;
  onSubmit: (
    status: LeadStatus,
    payload: {
      notes: string;
      requirements?: string;
      nextFollowUpDate?: string;
      rejectionReason?: string;
      callAttemptDetails?: string;
      cannotReachReason?: string;
    }
  ) => void;
}> = ({ lead, onClose, onSubmit }) => {
  const [status, setStatus] = useState<LeadStatus>(lead.status);
  const [notes, setNotes] = useState('');
  const [requirements, setRequirements] = useState(lead.requirements || '');
  const [nextFollowUpDate, setNextFollowUpDate] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [callAttemptDetails, setCallAttemptDetails] = useState('');
  const [cannotReachReason, setCannotReachReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleValidateAndSave = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (status === 'Interested') {
      if (!notes.trim()) return setErrorMsg('Conversation notes are required for Interested leads.');
      if (!requirements.trim()) return setErrorMsg('Property requirements are required for Interested leads.');
      if (!nextFollowUpDate) return setErrorMsg('Next follow-up date & time is mandatory.');
    } else if (status === 'Not Interested') {
      if (!rejectionReason) return setErrorMsg('Please select a mandatory rejection reason.');
      if (!notes.trim()) return setErrorMsg('Additional notes are required when marking Not Interested.');
    } else if (status === 'Not Picked') {
      if (!callAttemptDetails.trim()) return setErrorMsg('Call attempt details are required.');
      if (!nextFollowUpDate) return setErrorMsg('Next retry date & time is mandatory.');
    } else if (status === 'Cannot Reach') {
      if (!cannotReachReason) return setErrorMsg('Please select a mandatory reason why the lead cannot be reached.');
      if (!notes.trim()) return setErrorMsg('Additional notes are required.');
    } else if (status === 'Next Follow-up') {
      if (!nextFollowUpDate) return setErrorMsg('Next follow-up date & time is mandatory.');
      if (!notes.trim()) return setErrorMsg('Please enter an update note.');
    } else if (status === 'Busy' || status === 'Visit Schedule') {
      if (!nextFollowUpDate) return setErrorMsg('Next call date & time is mandatory for this status.');
      if (!notes.trim()) return setErrorMsg('Please enter an update note.');
    } else {
      if (!notes.trim()) return setErrorMsg('Please enter an update note.');
    }

    onSubmit(status, {
      notes,
      requirements,
      nextFollowUpDate,
      rejectionReason,
      callAttemptDetails,
      cannotReachReason,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <form
        onSubmit={handleValidateAndSave}
        className="bg-[#111827] border border-[#1E293B] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl"
      >
        <div className="p-5 border-b border-[#1E293B] bg-[#0B1020] flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-white">Update Lead Disposition</h3>
            <p className="text-xs text-[#94A3B8]">{lead.name} ({lead.id})</p>
          </div>
          <button type="button" onClick={onClose} className="text-[#94A3B8] hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Status Selector */}
          <div>
            <label className="block text-[#94A3B8] font-medium mb-1.5">Select New Status *</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {([
                'Interested',
                'Not Interested',
                'Not Picked',
                'Cannot Reach',
                'New / Not Contacted',
                'Busy',
                'Next Follow-up',
                'Visit Schedule',
                'Visit Done',
                'Lead Closed',
              ] as LeadStatus[]).map(
                (st) => (
                  <button
                    type="button"
                    key={st}
                    onClick={() => {
                      setStatus(st);
                      setErrorMsg(null);
                    }}
                    className={`py-2 px-2.5 rounded-lg border text-left font-medium transition-colors ${
                      status === st
                        ? 'bg-[#2563EB]/20 border-[#3B82F6] text-white'
                        : 'bg-[#0B1020] border-[#1E293B] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                )
              )}
            </div>
          </div>

          {/* Dynamic Fields Based on Selected Status */}
          {status === 'Interested' && (
            <>
              <div>
                <label className="block text-[#94A3B8] mb-1">Property Requirements *</label>
                <input
                  type="text"
                  value={requirements}
                  onChange={(e) => setRequirements(e.target.value)}
                  placeholder="e.g., 3 BHK High Floor, Budget ₹2.8 Cr, Possession 2027"
                  className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[#94A3B8] mb-1">Next Follow-Up / Site Visit Date & Time *</label>
                <input
                  type="datetime-local"
                  value={nextFollowUpDate}
                  onChange={(e) => setNextFollowUpDate(e.target.value)}
                  className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[#94A3B8] mb-1">Conversation Notes *</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Summarize client preferences, financing readiness, and next steps..."
                  className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
                />
              </div>
            </>
          )}

          {status === 'Not Interested' && (
            <>
              <div>
                <label className="block text-[#94A3B8] mb-1">Mandatory Rejection Reason *</label>
                <select
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
                >
                  <option value="">-- Select Rejection Reason --</option>
                  <option value="Budget Mismatch">Budget Mismatch</option>
                  <option value="Location Not Suitable">Location Not Suitable</option>
                  <option value="Purchased Competitor Property">Purchased Competitor Property</option>
                  <option value="Timeline Postponed">Purchase Timeline Postponed</option>
                  <option value="Duplicate / Casual Inquiry">Duplicate / Casual Inquiry</option>
                </select>
              </div>
              <div>
                <label className="block text-[#94A3B8] mb-1">Additional Notes *</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Provide context on the prospect's feedback..."
                  className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
                />
              </div>
            </>
          )}

          {status === 'Not Picked' && (
            <>
              <div>
                <label className="block text-[#94A3B8] mb-1">Call Attempt Details *</label>
                <input
                  type="text"
                  value={callAttemptDetails}
                  onChange={(e) => setCallAttemptDetails(e.target.value)}
                  placeholder="e.g., Attempt #2 at 3:45 PM — Full ring, no answer, sent WhatsApp intro"
                  className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[#94A3B8] mb-1">Next Retry Date & Time *</label>
                <input
                  type="datetime-local"
                  value={nextFollowUpDate}
                  onChange={(e) => setNextFollowUpDate(e.target.value)}
                  className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[#94A3B8] mb-1">Additional Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional remarks..."
                  className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
                />
              </div>
            </>
          )}

          {status === 'Cannot Reach' && (
            <>
              <div>
                <label className="block text-[#94A3B8] mb-1">Mandatory Unreachable Reason *</label>
                <select
                  value={cannotReachReason}
                  onChange={(e) => setCannotReachReason(e.target.value)}
                  className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
                >
                  <option value="">-- Select Reason --</option>
                  <option value="Number Switched Off">Number Switched Off</option>
                  <option value="Invalid / Incorrect Number">Invalid / Incorrect Number</option>
                  <option value="Incoming Calls Barred">Incoming Calls Barred</option>
                  <option value="International Roaming / Out of Network">Out of Network Coverage</option>
                </select>
              </div>
              <div>
                <label className="block text-[#94A3B8] mb-1">Additional Notes *</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Record verification checks or alternate contact attempts..."
                  className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
                />
              </div>
            </>
          )}

          {status === 'New / Not Contacted' && (
            <div>
              <label className="block text-[#94A3B8] mb-1">Notes *</label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Enter internal note..."
                className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
              />
            </div>
          )}

          {(status === 'Busy' || status === 'Visit Schedule' || status === 'Next Follow-up') && (
            <>
              <div>
                <label className="block text-[#94A3B8] mb-1">Next Call Date & Time *</label>
                <input
                  type="datetime-local"
                  value={nextFollowUpDate}
                  onChange={(e) => setNextFollowUpDate(e.target.value)}
                  className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[#94A3B8] mb-1">Remark *</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Enter the conversation update or next steps..."
                  className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
                />
              </div>
            </>
          )}

          {(status === 'Visit Done' || status === 'Lead Closed') && (
            <div>
              <label className="block text-[#94A3B8] mb-1">Remark *</label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Enter the final update..."
                className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
              />
            </div>
          )}
        </div>

        <div className="p-4 border-t border-[#1E293B] bg-[#0B1020] flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#111827] border border-[#1E293B] text-xs text-white"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-xs text-white font-medium"
          >
            Save Lead Update
          </button>
        </div>
      </form>
    </div>
  );
};

// ============================================================================
// 8. LEAD REASSIGNMENT MODAL
// ============================================================================

const LeadReassignModal: React.FC<{
  lead: Lead;
  team: TeamMember[];
  leads: Lead[];
  onClose: () => void;
  onConfirm: (newMemberId: string, reason: string) => void;
}> = ({ lead, team, leads, onClose, onConfirm }) => {
  const currentOwner = team.find((m) => m.id === lead.assignedToId);
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmpId) return setErr('Please select a target team member.');
    if (!reason.trim()) return setErr('Please provide a reason for reassignment.');
    onConfirm(selectedEmpId, reason);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-[#111827] border border-[#1E293B] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl"
      >
        <div className="p-5 border-b border-[#1E293B] bg-[#0B1020] flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-white">Reassign Lead Ownership</h3>
            <p className="text-xs text-[#94A3B8]">
              {lead.name} ({lead.id}) · Current Owner: <strong className="text-white">{currentOwner?.name || 'Unassigned'}</strong>
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-[#94A3B8] hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {err && (
            <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300">
              {err}
            </div>
          )}

          <div>
            <label className="block text-[#94A3B8] font-medium mb-2">Select Available Team Member *</label>
            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {team.map((member) => {
                const count = leads.filter((l) => l.assignedToId === member.id).length;
                const isSelected = selectedEmpId === member.id;
                return (
                  <div
                    key={member.id}
                    onClick={() => setSelectedEmpId(member.id)}
                    className={`p-3 rounded-lg border cursor-pointer flex items-center justify-between transition-colors ${
                      isSelected
                        ? 'bg-[#2563EB]/20 border-[#3B82F6]'
                        : 'bg-[#0B1020] border-[#1E293B] hover:border-[#3B82F6]/40'
                    }`}
                  >
                    <div>
                      <div className="font-medium text-white">{member.name}</div>
                      <div className="text-[11px] text-[#94A3B8]">
                        {member.memberships.find((membership) => membership.projectId === lead.projectId)?.role || 'Sales Executive'} · Active Load: {count} leads
                      </div>
                    </div>
                    <AvailabilityBadge status={member.availability} />
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-[#94A3B8] font-medium mb-1">Reason for Reassignment *</label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., SLA breach escalation, previous advisor on leave, or VIP handling..."
              className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
            />
          </div>
        </div>

        <div className="p-4 border-t border-[#1E293B] bg-[#0B1020] flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#111827] border border-[#1E293B] text-xs text-white"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-xs text-white font-medium"
          >
            Confirm Reassignment
          </button>
        </div>
      </form>
    </div>
  );
};

// ============================================================================
// 9. ADD LEAD MODAL, IMPORT CSV MODAL, PROJECT MODAL & TEAM MEMBER MODAL
// ============================================================================

const AddLeadModal: React.FC<{
  activeProject: Project;
  projects: Project[];
  team: TeamMember[];
  fixedAssignee?: TeamMember;
  onClose: () => void;
  onCreate: (data: Omit<Lead, 'id' | 'dateAdded' | 'status'>) => void;
}> = ({ activeProject, projects, team, fixedAssignee, onClose, onCreate }) => {
  const [selectedProjectId, setSelectedProjectId] = useState(() =>
    projects.some((project) => project.id === activeProject.id) ? activeProject.id : projects[0]?.id || activeProject.id
  );
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [altPhone, setAltPhone] = useState('');
  const [email, setEmail] = useState('');
  const [source, setSource] = useState<Lead['source']>('Meta Ads');
  const [assignedToId, setAssignedToId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [docName, setDocName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const selectedProject = projects.find((project) => project.id === selectedProjectId) || projects[0] || activeProject;
  const projectTeam = team.filter((member) =>
    member.memberships.some((membership) => membership.projectId === selectedProject.id)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) {
      return setError('Full Name and Mobile Number are required.');
    }
    onCreate({
      name,
      phone,
      altPhone: altPhone || undefined,
      email: email || 'not-provided@prospect.in',
      projectId: selectedProject.id,
      source,
      assignedToId: fixedAssignee?.id || assignedToId || null,
      notes: notes || `Manually registered inquiry for ${selectedProject.name}.`,
      documents: docName
        ? [{ id: 'doc-' + Date.now(), name: docName, size: '1.2 MB', uploadedAt: '2026-12-06', type: 'Attachment' }]
        : [],
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-[#111827] border border-[#1E293B] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl"
      >
        <div className="p-5 border-b border-[#1E293B] bg-[#0B1020] flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-white">Add Lead to {selectedProject.name}</h3>
            <p className="text-[11px] text-[#00C8FF]">Workspace-isolated lead registration</p>
          </div>
          <button type="button" onClick={onClose} className="text-[#94A3B8] hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-3.5 text-xs max-h-[75vh] overflow-y-auto">
          {error && <div className="p-2.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30">{error}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[#94A3B8] mb-1">Full Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Lead name"
                className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Mobile Number *</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98100 00000"
                className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Alternate Number</label>
              <input
                type="text"
                value={altPhone}
                onChange={(e) => setAltPhone(e.target.value)}
                placeholder="Optional"
                className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="client@domain.com"
                className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Project Workspace</label>
              {projects.length > 1 ? (
                <select
                  value={selectedProject.id}
                  onChange={(event) => {
                    setSelectedProjectId(event.target.value);
                    setAssignedToId('');
                  }}
                  className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
                >
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>{project.name}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  disabled
                  value={selectedProject.name}
                  className="w-full bg-[#080B12] border border-[#1E293B] rounded-lg px-3 py-2 text-[#00C8FF] font-medium"
                />
              )}
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Lead Source</label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as Lead['source'])}
                className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
              >
                {(['Meta Ads', 'Google Search', '99acres', 'MagicBricks', 'Website', 'Referral', 'Walk-in'] as const).map(
                  (s) => (
                    <option key={s} value={s}>{s}</option>
                  )
                )}
              </select>
            </div>
          </div>

          {fixedAssignee ? (
            <div className="rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2 text-[#CBD5E1]">
              Assigned to <span className="font-medium text-white">{fixedAssignee.name}</span>
            </div>
          ) : (
            <div>
              <label className="block text-[#94A3B8] mb-1">Assign {selectedProject.name} Advisor (Optional)</label>
              <select
                value={assignedToId}
                onChange={(e) => setAssignedToId(e.target.value)}
                className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
              >
                <option value="">Leave Unassigned (Route to {selectedProject.name} Pool)</option>
                {projectTeam.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} ({m.availability})</option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-[#94A3B8] mb-1">Initial Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Unit preference, call window, or source campaign notes..."
              className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
            />
          </div>

          <div>
            <label className="block text-[#94A3B8] mb-1">Upload Document (Mock Attachment)</label>
            <input
              type="file"
              onChange={(e) => setDocName(e.target.files?.[0]?.name || '')}
              className="w-full text-xs text-[#94A3B8] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#0B1020] file:text-[#00C8FF] hover:file:bg-[#1E293B]"
            />
          </div>
        </div>
        <div className="p-4 border-t border-[#1E293B] bg-[#0B1020] flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg bg-[#111827] border border-[#1E293B] text-xs text-white">
            Cancel
          </button>
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-xs text-white font-medium">
            Create Lead
          </button>
        </div>
      </form>
    </div>
  );
};

const ImportLeadsModal: React.FC<{
  activeProject: Project;
  projects: Project[];
  leads: Lead[];
  team: TeamMember[];
  onClose: () => void;
  onImport: (leads: Lead[]) => void;
}> = ({ activeProject, projects, leads, team, onClose, onImport }) => {
  const [selectedProjectId, setSelectedProjectId] = useState(() =>
    projects.some((project) => project.id === activeProject.id) ? activeProject.id : projects[0]?.id || activeProject.id
  );
  const [fileSelected, setFileSelected] = useState('');
  const [preview, setPreview] = useState<{ leads: Lead[]; duplicateCount: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const selectedProject = projects.find((project) => project.id === selectedProjectId) || projects[0] || activeProject;
  const projectLeads = leads.filter((lead) => lead.projectId === selectedProject.id);
  const projectTeam = team.filter((member) =>
    member.memberships.some((membership) => membership.projectId === selectedProject.id)
  );

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileSelected(file.name);
    setError(null);
    setPreview(null);
    const extension = file.name.toLowerCase().split('.').pop();
    if (extension !== 'csv' && extension !== 'xlsx') {
      setError('Choose a .csv or .xlsx spreadsheet.');
      return;
    }
    try {
      let rows: string[][];
      if (extension === 'csv') {
        rows = parseCsv((await file.text()).replace(/^\uFEFF/, ''));
      } else {
        const sheets = await readXlsxFile(file);
        if (!sheets[0]) throw new Error('The Excel file does not contain a worksheet.');
        rows = sheets[0].data.map((row) =>
          row.map((cell) => cell === null || cell === undefined ? '' : String(cell))
        );
      }
      setPreview(parseLeadRows(rows, selectedProject.id, projectLeads, projectTeam));
    } catch (fileError) {
      setError(fileError instanceof Error ? fileError.message : 'Could not read the spreadsheet.');
    }
  };

  const downloadTemplate = () => {
    const blob = new Blob(['Name,Number,Email,Source,Sales Person,Remark\r\n'], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'maztro-leads-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="bg-[#111827] border border-[#1E293B] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl">
        <div className="p-5 border-b border-[#1E293B] bg-[#0B1020] flex items-center justify-between">
          <h3 className="text-base font-semibold text-white">Upload Lead List to {selectedProject.name}</h3>
          <button type="button" onClick={onClose} aria-label="Close lead import" className="text-[#94A3B8] hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4 text-xs">
          <div className="p-3 rounded-lg bg-[#0B1020] border border-[#1E293B] flex items-center justify-between">
            <span className="text-[#94A3B8]">Target Workspace</span>
            {projects.length > 1 ? (
              <select
                value={selectedProject.id}
                onChange={(event) => {
                  setSelectedProjectId(event.target.value);
                  setFileSelected('');
                  setPreview(null);
                  setError(null);
                }}
                className="max-w-[65%] rounded-lg border border-[#1E293B] bg-[#111827] px-3 py-1.5 text-right font-semibold text-[#00C8FF]"
              >
                {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
              </select>
            ) : (
              <span className="text-[#00C8FF] font-semibold">{selectedProject.name}</span>
            )}
          </div>
          <p className="text-[#94A3B8]">
            Required columns: <strong className="text-white">Name, Number, Email, Sales Person</strong>. Source and Remark are optional.
            Sales Person must match a member name or email in the selected project. Duplicate rows in the file or project are skipped.
          </p>
          <button type="button" onClick={downloadTemplate} className="text-[#00C8FF] hover:underline">
            Download CSV template
          </button>
          <div className="border-2 border-dashed border-[#1E293B] rounded-xl p-6 text-center bg-[#0B1020]">
            <Upload className="w-7 h-7 text-[#00C8FF] mx-auto mb-2" />
            <div className="text-white font-medium">{fileSelected || 'Choose a .csv or .xlsx spreadsheet'}</div>
            <input
              key={selectedProject.id}
              type="file"
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(event) => void handleFileChange(event)}
              className="mt-3 text-[11px] text-[#94A3B8]"
            />
          </div>
          {error && <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-rose-200">{error}</p>}
          {preview && (
            <p className="rounded-lg border border-[#1E293B] bg-[#0B1020] p-3 text-[#94A3B8]">
              Ready to import <strong className="text-white">{preview.leads.length}</strong> leads
              {preview.duplicateCount > 0 && <> · Skipping <strong className="text-amber-300">{preview.duplicateCount}</strong> duplicate rows</>}.
            </p>
          )}
        </div>
        <div className="p-4 border-t border-[#1E293B] bg-[#0B1020] flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg bg-[#111827] border border-[#1E293B] text-xs text-white">
            Cancel
          </button>
          <button
            type="button"
            disabled={!preview || preview.leads.length === 0}
            onClick={() => preview && onImport(preview.leads)}
            className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-xs text-white font-medium disabled:opacity-50"
          >
            Upload {preview?.leads.length || 0} leads
          </button>
        </div>
      </div>
    </div>
  );
};

const ProjectFormModal: React.FC<{
  mode: 'create' | 'edit';
  initialProject?: Project;
  teamMembers: TeamMember[];
  onClose: () => void;
  onSave: (data: Omit<Project, 'id' | 'createdAt'> & { teamMemberIds?: string[] }) => void;
}> = ({ mode, initialProject, teamMembers, onClose, onSave }) => {
  const [name, setName] = useState(initialProject?.name || '');
  const [location, setLocation] = useState(initialProject?.location || '');
  const [developer, setDeveloper] = useState(initialProject?.developer || '');
  const [propertyType, setPropertyType] = useState(initialProject?.propertyType || '');
  const [priceRange, setPriceRange] = useState(initialProject?.priceRange || '');
  const [status, setStatus] = useState<ProjectStatus>(initialProject?.status || 'Active');
  const [distributionMode, setDistributionMode] = useState<Project['distributionMode']>(
    initialProject?.distributionMode || 'Round Robin'
  );
  const [slaMinutes, setSlaMinutes] = useState(initialProject?.slaMinutes || 30);
  const [iconKey, setIconKey] = useState<ProjectIconKey>(initialProject?.iconKey || 'building');
  const [accentGradient, setAccentGradient] = useState(
    initialProject?.accentGradient || 'from-[#2563EB] to-[#00C8FF]'
  );
  const [selectedTeamMemberIds, setSelectedTeamMemberIds] = useState<Set<string>>(new Set());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !location.trim()) return;
    const projectData = {
      name,
      location,
      developer,
      propertyType,
      priceRange,
      status,
      distributionMode,
      slaMinutes,
      iconKey,
      accentGradient,
    };
    onSave(mode === 'create'
      ? { ...projectData, teamMemberIds: Array.from(selectedTeamMemberIds) }
      : projectData);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-[#111827] border border-[#1E293B] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl"
      >
        <div className="p-5 border-b border-[#1E293B] bg-[#0B1020] flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-white">
              {mode === 'create' ? 'Create New Project Workspace' : 'Edit / Rename Project Workspace'}
            </h3>
            <p className="text-[11px] text-[#94A3B8]">
              {mode === 'create'
                ? 'Create a workspace and choose which existing team members can access it'
                : 'Update project metadata & emblem'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-[#94A3B8] hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-3.5 text-xs">
          <div>
            <label className="block text-[#94A3B8] mb-1">Project Workspace Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Horizon Bay Residences"
              className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-[#94A3B8] mb-1">Location / Micro-Market *</label>
            <input
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., Sector 62, Gurugram"
              className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#94A3B8] mb-1">Workspace Emblem Icon</label>
              <div className="flex gap-2">
                {(['trees', 'compass', 'hexagon', 'building'] as ProjectIconKey[]).map((ik) => (
                  <button
                    type="button"
                    key={ik}
                    onClick={() => setIconKey(ik)}
                    className={`p-2 rounded-lg border ${
                      iconKey === ik ? 'border-[#00C8FF] bg-[#0B1020]' : 'border-[#1E293B] bg-[#0B1020]/50'
                    }`}
                  >
                    <ProjectEmblem iconKey={ik} gradient={accentGradient} size="sm" />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Emblem Accent</label>
              <select
                value={accentGradient}
                onChange={(e) => setAccentGradient(e.target.value)}
                className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
              >
                <option value="from-[#2563EB] to-[#00C8FF]">Electric Cyan Blue</option>
                <option value="from-emerald-500 to-teal-400">Emerald Forest</option>
                <option value="from-indigo-500 to-purple-500">Royal Indigo</option>
                <option value="from-cyan-500 to-blue-600">Oceanic Cobalt</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[#94A3B8] mb-1">Property Configuration</label>
              <input
                type="text"
                value={propertyType}
                onChange={(e) => setPropertyType(e.target.value)}
                className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Price Range</label>
              <input
                type="text"
                value={priceRange}
                onChange={(e) => setPriceRange(e.target.value)}
                className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Project Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
              >
                {(['Active', 'Pre-Launch', 'Completed', 'On Hold'] as ProjectStatus[]).map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Lead Routing Mode</label>
              <select
                value={distributionMode}
                onChange={(e) => setDistributionMode(e.target.value as Project['distributionMode'])}
                className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
              >
                <option value="Round Robin">Round Robin</option>
                <option value="Load Balanced">Load Balanced</option>
                <option value="Manual">Manual</option>
              </select>
            </div>
          </div>
          {mode === 'create' && (
            <section className="rounded-lg border border-[#1E293B] bg-[#0B1020] p-3">
              <h4 className="text-xs font-semibold text-white">Select existing team members</h4>
              <p className="mt-1 text-[11px] text-[#94A3B8]">
                Selected members use their existing login and get Sales Executive access to this project.
              </p>
              {teamMembers.length > 0 ? (
                <div className="mt-2 max-h-36 space-y-1 overflow-y-auto">
                  {teamMembers.map((member) => (
                    <label key={member.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs text-[#CBD5E1] hover:bg-[#111827]">
                      <input
                        type="checkbox"
                        checked={selectedTeamMemberIds.has(member.id)}
                        onChange={(event) => {
                          setSelectedTeamMemberIds((previous) => {
                            const next = new Set(previous);
                            if (event.target.checked) next.add(member.id);
                            else next.delete(member.id);
                            return next;
                          });
                        }}
                        className="accent-blue-500"
                      />
                      <span className="min-w-0 flex-1 truncate">{member.name}</span>
                      <span className="truncate text-[10px] text-[#64748B]">{member.email}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-[11px] text-[#64748B]">
                  No existing team members available. Invite members from the Team section first.
                </p>
              )}
            </section>
          )}
        </div>
        <div className="p-4 border-t border-[#1E293B] bg-[#0B1020] flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg bg-[#111827] border border-[#1E293B] text-xs text-white">
            Cancel
          </button>
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-xs text-white font-medium">
            {mode === 'create' ? 'Create & Enter Workspace' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
};

const CrmTeamInviteModal: React.FC<{
  projects: Project[];
  onClose: () => void;
  onSave: (member: {
    name: string;
    email: string;
    phone: string;
    role: UserRole;
    projectIds: string[];
  }) => Promise<void>;
}> = ({ projects, onClose, onSave }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('Sales Executive');
  const [selectedProjectIds, setSelectedProjectIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (selectedProjectIds.size === 0) {
      setError('Select at least one project for this team member.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onSave({ name: name.trim(), email: email.trim(), phone: phone.trim(), role, projectIds: [...selectedProjectIds] });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not invite team member.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-lg overflow-hidden rounded-xl border border-[#1E293B] bg-[#111827] shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#1E293B] bg-[#0B1020] p-5">
          <div>
            <h2 className="text-base font-semibold text-white">Add CRM Team Member</h2>
            <p className="mt-1 text-xs text-[#94A3B8]">Create one CRM login and grant access to selected projects.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close add CRM team member" className="text-[#94A3B8] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-4 p-5">
          {error && <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs text-[#94A3B8]">
              Full name
              <input required value={name} onChange={(event) => setName(event.target.value)} className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2 text-sm text-white" />
            </label>
            <label className="block text-xs text-[#94A3B8]">
              Phone
              <input required type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2 text-sm text-white" />
            </label>
            <label className="block text-xs text-[#94A3B8] sm:col-span-2">
              Work email
              <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2 text-sm text-white" />
            </label>
            <label className="block text-xs text-[#94A3B8] sm:col-span-2">
              Role in selected projects
              <select value={role} onChange={(event) => setRole(event.target.value as UserRole)} className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2 text-sm text-white">
                <option value="Sales Executive">Sales Executive</option>
                <option value="Team Leader">Team Leader</option>
                <option value="Admin">Admin</option>
              </select>
            </label>
          </div>
          <fieldset>
            <legend className="mb-2 text-xs font-medium text-[#94A3B8]">Project access</legend>
            <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-[#1E293B] bg-[#0B1020] p-2">
              {projects.map((project) => (
                <label key={project.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-xs text-white hover:bg-[#111827]">
                  <input
                    type="checkbox"
                    checked={selectedProjectIds.has(project.id)}
                    onChange={(event) => {
                      setSelectedProjectIds((previous) => {
                        const next = new Set(previous);
                        if (event.target.checked) next.add(project.id);
                        else next.delete(project.id);
                        return next;
                      });
                    }}
                    className="accent-blue-500"
                  />
                  <span>{project.name}</span>
                </label>
              ))}
              {projects.length === 0 && <p className="p-3 text-center text-xs text-[#94A3B8]">No projects are available for your admin account.</p>}
            </div>
          </fieldset>
        </div>
        <div className="flex justify-end gap-2 border-t border-[#1E293B] bg-[#0B1020] p-4">
          <button type="button" onClick={onClose} className="rounded-lg border border-[#1E293B] bg-[#111827] px-4 py-2 text-xs text-white">
            Cancel
          </button>
          <button type="submit" disabled={submitting || projects.length === 0} className="rounded-lg bg-[#C5A059] px-4 py-2 text-xs font-medium text-[#080B12] disabled:opacity-50">
            {submitting ? 'Sending…' : 'Send Invitation'}
          </button>
        </div>
      </form>
    </div>
  );
};

const ExistingTeamMemberModal: React.FC<{
  activeProject: Project;
  members: TeamMember[];
  onClose: () => void;
  onSave: (memberIds: string[], role: UserRole) => void;
}> = ({ activeProject, members, onClose, onSave }) => {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [role, setRole] = useState<UserRole>('Sales Executive');
  const [search, setSearch] = useState('');
  const filteredMembers = members.filter((member) => {
    const query = search.trim().toLowerCase();
    return !query || member.name.toLowerCase().includes(query) || member.email.toLowerCase().includes(query);
  });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (selectedIds.size > 0) onSave(Array.from(selectedIds), role);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-lg overflow-hidden rounded-xl border border-[#1E293B] bg-[#111827] shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#1E293B] bg-[#0B1020] p-5">
          <div>
            <h2 className="text-base font-semibold text-white">Add existing members</h2>
            <p className="mt-1 text-xs text-[#94A3B8]">Select CRM accounts to add to {activeProject.name}. They keep their current login.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close existing member selection" className="text-[#94A3B8] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-4 p-5">
          {members.length > 0 ? (
            <>
              <label className="block text-xs text-[#94A3B8]">
                Search team
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Name or email"
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2 text-sm text-white"
                />
              </label>
              <div className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-[#1E293B] bg-[#0B1020] p-2">
                {filteredMembers.map((member) => (
                  <label key={member.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 hover:bg-[#111827]">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(member.id)}
                      onChange={(event) => {
                        setSelectedIds((previous) => {
                          const next = new Set(previous);
                          if (event.target.checked) next.add(member.id);
                          else next.delete(member.id);
                          return next;
                        });
                      }}
                      className="accent-blue-500"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-white">{member.name}</span>
                      <span className="block truncate text-[11px] text-[#64748B]">{member.email}</span>
                    </span>
                    <span className="text-[10px] text-[#94A3B8]">{member.availability}</span>
                  </label>
                ))}
                {filteredMembers.length === 0 && (
                  <p className="p-3 text-center text-xs text-[#64748B]">No members match that search.</p>
                )}
              </div>
              <label className="block text-xs text-[#94A3B8]">
                Role in {activeProject.name} for selected members
                <select
                  value={role}
                  onChange={(event) => setRole(event.target.value as UserRole)}
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2 text-sm text-white"
                >
                  <option value="Sales Executive">Sales Executive</option>
                  <option value="Team Leader">Team Leader</option>
                  <option value="Admin">Admin</option>
                </select>
              </label>
            </>
          ) : (
            <div className="rounded-lg border border-dashed border-[#1E293B] p-6 text-center">
              <Users className="mx-auto h-7 w-7 text-[#64748B]" />
              <p className="mt-2 text-sm font-medium text-white">No existing members available</p>
              <p className="mt-1 text-xs text-[#94A3B8]">Use “Add New Member” to invite someone to the CRM first.</p>
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-[#1E293B] bg-[#0B1020] p-4">
          <span className="text-xs text-[#94A3B8]">{selectedIds.size} selected</span>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-[#1E293B] bg-[#111827] px-4 py-2 text-xs text-white">
              Cancel
            </button>
            <button type="submit" disabled={selectedIds.size === 0} className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-medium text-white disabled:opacity-50">
              Add selected members
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

const TeamMemberModal: React.FC<{
  mode: 'add' | 'edit';
  initialMember?: TeamMember;
  activeProject: Project;
  onClose: () => void;
  onSave: (data: {
    name: string;
    email: string;
    phone: string;
    roleInProject: UserRole;
    availability: AvailabilityStatus;
    targetMonthly: number;
  }) => void | Promise<void>;
}> = ({ mode, initialMember, activeProject, onClose, onSave }) => {
  const initialRole =
    initialMember?.memberships.find((m) => m.projectId === activeProject.id)?.role || 'Sales Executive';
  const [name, setName] = useState(initialMember?.name || '');
  const [email, setEmail] = useState(initialMember?.email || '');
  const [phone, setPhone] = useState(initialMember?.phone || '');
  const [roleInProject, setRoleInProject] = useState<UserRole>(initialRole);
  const [availability, setAvailability] = useState<AvailabilityStatus>(initialMember?.availability || 'Active');
  const [targetMonthly, setTargetMonthly] = useState(initialMember?.targetMonthly || 15);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      await onSave({ name, email, phone, roleInProject, availability, targetMonthly });
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Could not save team member.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-[#111827] border border-[#1E293B] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl"
      >
        <div className="p-5 border-b border-[#1E293B] bg-[#0B1020] flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-white">
              {mode === 'add' ? `Invite New Member to ${activeProject.name}` : `Edit Member in ${activeProject.name}`}
            </h3>
            <p className="text-[11px] text-[#00C8FF]">
              {mode === 'add'
                ? 'Creates a new CRM login and sends an invitation.'
                : `Role applies specifically to ${activeProject.name}.`}
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-[#94A3B8] hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-3.5 text-xs">
          {submitError && <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-rose-200">{submitError}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[#94A3B8] mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Phone Number *</label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Work Email *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Role in {activeProject.name}</label>
              <select
                value={roleInProject}
                onChange={(e) => setRoleInProject(e.target.value as UserRole)}
                className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
              >
                <option value="Sales Executive">Sales Executive</option>
                <option value="Team Leader">Team Leader</option>
                <option value="Admin">Admin</option>
              </select>
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Availability</label>
              <select
                value={availability}
                onChange={(e) => setAvailability(e.target.value as AvailabilityStatus)}
                className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
              >
                <option value="Active">Active</option>
                <option value="Absent">Absent</option>
                <option value="On Leave">On Leave</option>
                <option value="Deactivated">Deactivated</option>
              </select>
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Monthly Target</label>
              <input
                type="number"
                min="0"
                value={targetMonthly}
                onChange={(e) => setTargetMonthly(Math.max(0, Number(e.target.value) || 0))}
                className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
              />
            </div>
          </div>
        </div>
        <div className="p-4 border-t border-[#1E293B] bg-[#0B1020] flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={submitting} className="px-4 py-2 rounded-lg bg-[#111827] border border-[#1E293B] text-xs text-white disabled:opacity-50">
            Cancel
          </button>
          <button type="submit" disabled={submitting} className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-xs text-white font-medium disabled:opacity-50">
            {submitting ? 'Saving…' : mode === 'add' ? 'Send Invitation' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
};

const ResetPasswordModal: React.FC<{
  member: TeamMember;
  project: Project;
  onClose: () => void;
  onSave: (password: string) => Promise<void>;
}> = ({ member, project, onClose, onSave }) => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password !== confirmPassword) {
      setSubmitError('Passwords do not match.');
      return;
    }
    setSubmitError(null);
    setSubmitting(true);
    try {
      await onSave(password);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Could not reset the password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-md space-y-4 rounded-xl border border-[#1E293B] bg-[#111827] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">Reset team member password</h2>
            <p className="mt-1 text-xs text-[#94A3B8]">{member.name} · {member.email} · {project.name}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close password reset" className="text-[#94A3B8] hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          Set a new password of at least 12 characters and share it with the member. This signs them out on all devices.
        </p>
        {submitError && <p role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{submitError}</p>}
        <label className="block text-xs text-[#94A3B8]">
          New password
          <input
            required
            type="password"
            minLength={12}
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2.5 text-sm text-white"
          />
        </label>
        <label className="block text-xs text-[#94A3B8]">
          Confirm new password
          <input
            required
            type="password"
            minLength={12}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0B1020] px-3 py-2.5 text-sm text-white"
          />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" disabled={submitting} onClick={onClose} className="rounded-lg border border-[#1E293B] bg-[#0B1020] px-4 py-2 text-xs text-white disabled:opacity-50">
            Cancel
          </button>
          <button type="submit" disabled={submitting} className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-medium text-white disabled:opacity-50">
            {submitting ? 'Resetting…' : 'Set new password'}
          </button>
        </div>
      </form>
    </div>
  );
};