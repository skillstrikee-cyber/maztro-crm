import React, { useState, useMemo, useEffect } from 'react';
import {
  LayoutDashboard, Building2, Users, UserCheck, ShieldAlert, CalendarClock,
  BarChart3, Bell, Settings, Search, Calendar, ChevronDown, Menu, X,
  Plus, Upload, Download, Phone, MessageSquare, Clock, Filter, ArrowUpDown,
  ChevronLeft, ChevronRight, MoreVertical, Edit3, Trash2, CheckCircle2,
  AlertTriangle, XCircle, PhoneOff, WifiOff, UserPlus, RefreshCw, FileText,
  MapPin, Briefcase, Award, TrendingUp, Sliders, Shield, Mail, ExternalLink,
  Check, AlertCircle, Layers, ArrowRight, Eye, Sparkles, UserCog, LogOut,
  Trees, Compass, Hexagon, Crown, ChevronsUpDown
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend
} from 'recharts';
import { motion, AnimatePresence } from 'framer-motion';

// ============================================================================
// 1. TYPES & INTERFACES (MULTI-PROJECT ISOLATED DATA ARCHITECTURE)
// ============================================================================

export type LeadStatus =
  | 'Interested'
  | 'Not Interested'
  | 'New / Not Contacted'
  | 'Not Picked'
  | 'Cannot Reach';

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
  source: 'Meta Ads' | 'Google Search' | '99acres' | 'MagicBricks' | 'Website' | 'Referral' | 'Walk-in';
  assignedToId: string | null; // null = Unassigned
  previousAssignedToId?: string | null;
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

const INITIAL_PROJECTS: Project[] = [
  {
    id: 'proj-forest-walk',
    name: 'Forest Walk',
    location: 'NH-24, Ghaziabad · Forest Reserve Belt',
    developer: 'SkillStrike Greenlands Ltd.',
    propertyType: '3 & 4 BHK Biophilic Sky Villas',
    priceRange: '₹1.85 Cr – ₹3.60 Cr',
    status: 'Active',
    distributionMode: 'Round Robin',
    slaMinutes: 25,
    createdAt: '2025-07-12',
    iconKey: 'trees',
    accentGradient: 'from-emerald-500 to-teal-400',
  },
  {
    id: 'proj-alpha',
    name: 'Project Alpha',
    location: 'Sector 150, Noida Expressway',
    developer: 'SkillStrike Realty Group',
    propertyType: 'Ultra-Luxury Penthouses & Duplexes',
    priceRange: '₹3.10 Cr – ₹6.40 Cr',
    status: 'Active',
    distributionMode: 'Load Balanced',
    slaMinutes: 30,
    createdAt: '2025-09-20',
    iconKey: 'compass',
    accentGradient: 'from-[#2563EB] to-[#00C8FF]',
  },
  {
    id: 'proj-beta',
    name: 'Project Beta',
    location: 'Golf Course Ext. Road, Gurugram',
    developer: 'Apex Commercial Ventures',
    propertyType: 'Grade-A IT Suites & High-Street Retail',
    priceRange: '₹1.40 Cr – ₹5.80 Cr',
    status: 'Pre-Launch',
    distributionMode: 'Round Robin',
    slaMinutes: 20,
    createdAt: '2026-01-15',
    iconKey: 'hexagon',
    accentGradient: 'from-indigo-500 to-purple-500',
  },
  {
    id: 'proj-emerald',
    name: 'Emerald Heights',
    location: 'Bandra West, Mumbai',
    developer: 'Harborfront Developers',
    propertyType: 'Sea-Facing Signature Residences',
    priceRange: '₹7.50 Cr – ₹15.0 Cr',
    status: 'Active',
    distributionMode: 'Manual',
    slaMinutes: 15,
    createdAt: '2025-04-08',
    iconKey: 'building',
    accentGradient: 'from-cyan-500 to-blue-600',
  },
];

const INITIAL_TEAM: TeamMember[] = [
  {
    id: 'tm-arjun',
    name: 'Arjun Mehta',
    email: 'arjun.mehta@skillstrikecrm.io',
    phone: '+91 98112 44019',
    availability: 'Active',
    memberships: [
      { projectId: 'proj-forest-walk', role: 'Admin' },
      { projectId: 'proj-alpha', role: 'Team Leader' },
      { projectId: 'proj-beta', role: 'Admin' },
      { projectId: 'proj-emerald', role: 'Admin' },
    ],
    avatarInitials: 'AM',
    targetMonthly: 30,
    joinedDate: '2023-11-01',
  },
  {
    id: 'tm-vikram',
    name: 'Vikram Malhotra',
    email: 'vikram.malhotra@skillstrikecrm.io',
    phone: '+91 98188 65432',
    availability: 'Active',
    // Demonstrates different roles in different projects!
    memberships: [
      { projectId: 'proj-forest-walk', role: 'Team Leader' },
      { projectId: 'proj-alpha', role: 'Sales Executive' },
      { projectId: 'proj-beta', role: 'Team Leader' },
    ],
    avatarInitials: 'VM',
    targetMonthly: 22,
    joinedDate: '2024-02-15',
  },
  {
    id: 'tm-rohan',
    name: 'Rohan Kapoor',
    email: 'rohan.kapoor@skillstrikecrm.io',
    phone: '+91 99581 77620',
    availability: 'Active',
    // Demonstrates employee who ONLY sees Forest Walk and Project Alpha
    memberships: [
      { projectId: 'proj-forest-walk', role: 'Sales Executive' },
      { projectId: 'proj-alpha', role: 'Sales Executive' },
    ],
    avatarInitials: 'RK',
    targetMonthly: 18,
    joinedDate: '2024-06-10',
  },
  {
    id: 'tm-priya',
    name: 'Priya Sharma',
    email: 'priya.sharma@skillstrikecrm.io',
    phone: '+91 98710 33214',
    availability: 'Active',
    memberships: [
      { projectId: 'proj-forest-walk', role: 'Sales Executive' },
      { projectId: 'proj-emerald', role: 'Team Leader' },
    ],
    avatarInitials: 'PS',
    targetMonthly: 20,
    joinedDate: '2024-05-01',
  },
  {
    id: 'tm-ananya',
    name: 'Ananya Nair',
    email: 'ananya.nair@skillstrikecrm.io',
    phone: '+91 98204 11908',
    availability: 'On Leave',
    memberships: [
      { projectId: 'proj-alpha', role: 'Sales Executive' },
      { projectId: 'proj-beta', role: 'Sales Executive' },
    ],
    avatarInitials: 'AN',
    targetMonthly: 16,
    joinedDate: '2024-08-19',
  },
  {
    id: 'tm-kabir',
    name: 'Kabir Verma',
    email: 'kabir.verma@skillstrikecrm.io',
    phone: '+91 97175 90812',
    availability: 'Absent',
    memberships: [
      { projectId: 'proj-forest-walk', role: 'Sales Executive' },
      { projectId: 'proj-beta', role: 'Sales Executive' },
      { projectId: 'proj-emerald', role: 'Sales Executive' },
    ],
    avatarInitials: 'KV',
    targetMonthly: 16,
    joinedDate: '2024-10-12',
  },
];

const INITIAL_LEADS: Lead[] = [
  // --- FOREST WALK LEADS ---
  {
    id: 'FW-201',
    name: 'Siddharth Bansal',
    phone: '+919810122334',
    altPhone: '+919810122335',
    email: 'siddharth.bansal@techcorp.in',
    projectId: 'proj-forest-walk',
    source: 'Meta Ads',
    assignedToId: 'tm-rohan',
    status: 'Interested',
    dateAdded: '2026-12-06T09:15:00',
    assignedAt: '2026-12-06T09:16:00',
    budget: '₹2.45 Cr',
    requirements: '4 BHK Forest-Facing Villa, Tower C High Floor',
    notes: 'Scheduled Sunday morning site tour with spouse. Very keen on green trail view.',
    documents: [
      { id: 'doc-1', name: 'ForestWalk_4BHK_Brochure.pdf', size: '3.1 MB', uploadedAt: '2026-12-06', type: 'Brochure' },
    ],
  },
  {
    id: 'FW-202',
    name: 'Devansh Agarwal',
    phone: '+919911234567',
    email: 'devansh.agarwal@gmail.com',
    projectId: 'proj-forest-walk',
    source: '99acres',
    assignedToId: 'tm-kabir',
    previousAssignedToId: 'tm-kabir',
    status: 'New / Not Contacted',
    dateAdded: '2026-12-06T08:05:00',
    assignedAt: '2026-12-06T08:06:00',
    escalatedAt: '2026-12-06T08:31:00',
    isEscalated: true,
    isOverdue: true,
    budget: '₹2.10 Cr',
    notes: 'SLA breached (25m) — Assigned executive Kabir Verma marked Absent.',
    documents: [],
  },
  {
    id: 'FW-203',
    name: 'Ritika Bose',
    phone: '+919830155443',
    email: 'ritika.bose@medicare.org',
    projectId: 'proj-forest-walk',
    source: 'Website',
    assignedToId: 'tm-priya',
    status: 'Not Picked',
    dateAdded: '2026-12-05T11:30:00',
    assignedAt: '2026-12-05T11:31:00',
    isOverdue: true,
    notes: 'Attempted 2 calls; rang till end. Retry scheduled for evening.',
    documents: [],
  },
  {
    id: 'FW-204',
    name: 'Harshvardhan Joshi',
    phone: '+919765432109',
    email: 'h.joshi@autoworks.in',
    projectId: 'proj-forest-walk',
    source: 'MagicBricks',
    assignedToId: null,
    status: 'New / Not Contacted',
    dateAdded: '2026-12-06T15:02:00',
    budget: '₹1.95 Cr',
    requirements: '3 BHK + Study near central park',
    notes: 'Unassigned lead waiting in Forest Walk pool.',
    documents: [],
  },
  {
    id: 'FW-205',
    name: 'Pooja Narang',
    phone: '+919811443322',
    email: 'pooja.narang@gmail.com',
    projectId: 'proj-forest-walk',
    source: 'Referral',
    assignedToId: 'tm-vikram',
    status: 'Interested',
    dateAdded: '2026-12-04T16:10:00',
    assignedAt: '2026-12-04T16:12:00',
    budget: '₹3.20 Cr',
    requirements: '4 BHK Duplex Sky Villa',
    notes: 'Referred by existing Tower A buyer. Cost sheet shared.',
    documents: [],
  },

  // --- PROJECT ALPHA LEADS ---
  {
    id: 'AL-301',
    name: 'Meera Krishnan',
    phone: '+919845066778',
    email: 'meera.k@finserve.com',
    projectId: 'proj-alpha',
    source: 'Google Search',
    assignedToId: 'tm-rohan',
    status: 'Interested',
    dateAdded: '2026-12-06T12:20:00',
    assignedAt: '2026-12-06T12:21:00',
    budget: '₹4.50 Cr',
    requirements: '4 BHK Penthouse with private deck',
    notes: 'High-net-worth buyer relocating from Bengaluru. Wants sample flat video tour.',
    documents: [
      { id: 'doc-a1', name: 'ProjectAlpha_Penthouse_Specs.pdf', size: '4.2 MB', uploadedAt: '2026-12-06', type: 'Brochure' },
    ],
  },
  {
    id: 'AL-302',
    name: 'Sneha Kulkarni',
    phone: '+919923411223',
    email: 'sneha.kulkarni@cloudnine.io',
    projectId: 'proj-alpha',
    source: 'Meta Ads',
    assignedToId: 'tm-ananya',
    previousAssignedToId: 'tm-ananya',
    status: 'Cannot Reach',
    dateAdded: '2026-12-03T10:15:00',
    assignedAt: '2026-12-03T10:18:00',
    escalatedAt: '2026-12-05T10:00:00',
    isEscalated: true,
    isOverdue: true,
    notes: 'Reason: Out of Network Coverage across 3 attempts. Advisor Ananya Nair on leave.',
    documents: [],
  },
  {
    id: 'AL-303',
    name: 'Tarun Khanna',
    phone: '+919811988776',
    email: 'tarun.khanna@exports.com',
    projectId: 'proj-alpha',
    source: 'Walk-in',
    assignedToId: 'tm-vikram',
    status: 'Not Interested',
    dateAdded: '2026-12-02T13:10:00',
    assignedAt: '2026-12-02T13:10:00',
    notes: 'Rejection Reason: Budget Mismatch — Looking for sub-₹1.5 Cr inventory.',
    documents: [],
  },
  {
    id: 'AL-304',
    name: 'Farhan Qureshi',
    phone: '+919820077665',
    email: 'farhan.q@logisticspro.in',
    projectId: 'proj-alpha',
    source: '99acres',
    assignedToId: null,
    status: 'New / Not Contacted',
    dateAdded: '2026-12-06T14:50:00',
    budget: '₹3.80 Cr',
    requirements: 'Corner 4 BHK Expressway facing',
    notes: 'Fresh inquiry in Project Alpha unassigned pool.',
    documents: [],
  },

  // --- PROJECT BETA LEADS ---
  {
    id: 'BT-401',
    name: 'Arjun Sengupta',
    phone: '+919831099887',
    email: 'arjun.sengupta@capital.in',
    projectId: 'proj-beta',
    source: 'Google Search',
    assignedToId: 'tm-vikram',
    status: 'Interested',
    dateAdded: '2026-12-05T17:45:00',
    assignedAt: '2026-12-05T17:46:00',
    budget: '₹4.20 Cr',
    requirements: '4,500 sq.ft. bare-shell Grade-A office floor plate',
    notes: 'Pre-launch EOI cheque discussion scheduled for Monday.',
    documents: [],
  },
  {
    id: 'BT-402',
    name: 'Kavita Choudhary',
    phone: '+919810944332',
    email: 'kavita.c@edutech.in',
    projectId: 'proj-beta',
    source: 'Meta Ads',
    assignedToId: 'tm-kabir',
    previousAssignedToId: 'tm-kabir',
    status: 'Not Picked',
    dateAdded: '2026-12-04T12:00:00',
    assignedAt: '2026-12-04T12:05:00',
    isOverdue: true,
    notes: 'Busy on call; requested callback after 6 PM.',
    documents: [],
  },

  // --- EMERALD HEIGHTS LEADS ---
  {
    id: 'EH-501',
    name: 'Nandini Deshmukh',
    phone: '+919822098765',
    email: 'nandini.d@designstudio.co',
    projectId: 'proj-emerald',
    source: 'Referral',
    assignedToId: 'tm-priya',
    status: 'Interested',
    dateAdded: '2026-12-05T16:40:00',
    assignedAt: '2026-12-05T16:42:00',
    budget: '₹11.5 Cr',
    requirements: 'Sea-facing duplex residence, 22nd floor+',
    notes: 'Reviewed bespoke payment schedule with Priya Sharma.',
    documents: [
      { id: 'doc-e1', name: 'EmeraldHeights_2201_CostSheet.xlsx', size: '540 KB', uploadedAt: '2026-12-05', type: 'Quote' },
    ],
  },
];

const INITIAL_ACTIVITIES: LeadActivity[] = [
  {
    id: 'act-1',
    leadId: 'FW-201',
    projectId: 'proj-forest-walk',
    actorName: 'Rohan Kapoor',
    type: 'status_change',
    title: 'Marked as Interested',
    description: 'Client confirmed ₹2.45 Cr budget for Forest Walk 4 BHK. Site visit locked for Sunday.',
    timestamp: '2026-12-06T10:05:00',
  },
  {
    id: 'act-2',
    leadId: 'FW-202',
    projectId: 'proj-forest-walk',
    actorName: 'SLA Escalation Engine',
    type: 'reassignment',
    title: 'SLA Breach Escalation Triggered',
    description: 'First-contact deadline of 25 mins exceeded while assigned to Kabir Verma.',
    timestamp: '2026-12-06T08:31:00',
  },
  {
    id: 'act-3',
    leadId: 'AL-301',
    projectId: 'proj-alpha',
    actorName: 'Rohan Kapoor',
    type: 'whatsapp',
    title: 'Shared Project Alpha Penthouse Deck on WhatsApp',
    description: 'Sent ProjectAlpha_Penthouse_Specs.pdf and aerial drone walkthrough.',
    timestamp: '2026-12-06T12:40:00',
  },
  {
    id: 'act-4',
    leadId: 'BT-401',
    projectId: 'proj-beta',
    actorName: 'Vikram Malhotra',
    type: 'followup_scheduled',
    title: 'Scheduled EOI Pre-Launch Briefing',
    description: 'Booked boardroom session to finalize 4,500 sq.ft. commercial floor plate.',
    timestamp: '2026-12-05T18:10:00',
  },
  {
    id: 'act-5',
    leadId: 'EH-501',
    projectId: 'proj-emerald',
    actorName: 'Priya Sharma',
    type: 'status_change',
    title: 'Marked as Interested',
    description: 'Client shortlisted Sea-Facing Duplex 2201 at Emerald Heights.',
    timestamp: '2026-12-05T17:15:00',
  },
];

const INITIAL_FOLLOWUPS: FollowUp[] = [
  {
    id: 'fu-1',
    leadId: 'FW-201',
    assignedToId: 'tm-rohan',
    projectId: 'proj-forest-walk',
    scheduledFor: '2026-12-06T17:30:00',
    type: 'Site Visit',
    notes: 'Confirm chauffeur pickup details for Forest Walk Sunday tour.',
    status: 'Pending',
  },
  {
    id: 'fu-2',
    leadId: 'FW-203',
    assignedToId: 'tm-priya',
    projectId: 'proj-forest-walk',
    scheduledFor: '2026-12-05T18:00:00',
    type: 'Retry Call',
    notes: '3rd call attempt — evening window.',
    status: 'Pending',
  },
  {
    id: 'fu-3',
    leadId: 'AL-301',
    assignedToId: 'tm-rohan',
    projectId: 'proj-alpha',
    scheduledFor: '2026-12-06T16:15:00',
    type: 'Proposal Review',
    notes: 'Review Project Alpha penthouse floor plan & terrace dimensions.',
    status: 'Pending',
  },
  {
    id: 'fu-4',
    leadId: 'BT-401',
    assignedToId: 'tm-vikram',
    projectId: 'proj-beta',
    scheduledFor: '2026-12-08T11:30:00',
    type: 'Call Back',
    notes: 'Share RERA registration & pre-launch payment milestones.',
    status: 'Pending',
  },
  {
    id: 'fu-5',
    leadId: 'EH-501',
    assignedToId: 'tm-priya',
    projectId: 'proj-emerald',
    scheduledFor: '2026-12-07T15:00:00',
    type: 'Proposal Review',
    notes: 'Finalize bespoke interior credit on Unit 2201.',
    status: 'Pending',
  },
];

const INITIAL_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'notif-1',
    projectId: 'proj-forest-walk',
    category: 'Lead Overdue',
    title: 'SLA Escalation: Devansh Agarwal (FW-202)',
    message: 'Lead remained uncontacted past 25m SLA under Kabir Verma in Forest Walk.',
    timestamp: '18 mins ago',
    read: false,
    relatedLeadId: 'FW-202',
  },
  {
    id: 'notif-2',
    projectId: 'proj-forest-walk',
    category: 'Lead Assigned',
    title: 'New Inbound Lead: Siddharth Bansal',
    message: 'Assigned to Rohan Kapoor in Forest Walk via Meta Ads.',
    timestamp: '1 hour ago',
    read: false,
    relatedLeadId: 'FW-201',
  },
  {
    id: 'notif-3',
    projectId: 'proj-alpha',
    category: 'Lead Overdue',
    title: 'Unreachable Escalation: Sneha Kulkarni (AL-302)',
    message: 'Advisor Ananya Nair is On Leave. Reassignment recommended for Project Alpha lead.',
    timestamp: '2 hours ago',
    read: false,
    relatedLeadId: 'AL-302',
  },
  {
    id: 'notif-4',
    projectId: 'proj-beta',
    category: 'Project Update',
    title: 'Project Beta Pre-Launch Queue Active',
    message: 'Round-robin routing activated with 20m SLA for commercial inquiries.',
    timestamp: 'Yesterday',
    read: true,
  },
  {
    id: 'notif-5',
    projectId: 'proj-emerald',
    category: 'Follow-up Reminder',
    title: 'Proposal Review: Nandini Deshmukh (EH-501)',
    message: 'Scheduled tomorrow at 3:00 PM for Emerald Heights.',
    timestamp: '4 hours ago',
    read: false,
    relatedLeadId: 'EH-501',
  },
];

const PROJECT_WEEKLY_ACTIVITY: Record<string, { day: string; newLeads: number; contacted: number; interested: number }[]> = {
  'proj-forest-walk': [
    { day: 'Mon', newLeads: 12, contacted: 10, interested: 4 },
    { day: 'Tue', newLeads: 16, contacted: 14, interested: 6 },
    { day: 'Wed', newLeads: 14, contacted: 13, interested: 5 },
    { day: 'Thu', newLeads: 19, contacted: 17, interested: 8 },
    { day: 'Fri', newLeads: 22, contacted: 20, interested: 9 },
    { day: 'Sat', newLeads: 28, contacted: 24, interested: 12 },
    { day: 'Sun', newLeads: 18, contacted: 15, interested: 7 },
  ],
  'proj-alpha': [
    { day: 'Mon', newLeads: 8, contacted: 7, interested: 3 },
    { day: 'Tue', newLeads: 11, contacted: 10, interested: 4 },
    { day: 'Wed', newLeads: 9, contacted: 8, interested: 4 },
    { day: 'Thu', newLeads: 14, contacted: 12, interested: 6 },
    { day: 'Fri', newLeads: 17, contacted: 15, interested: 7 },
    { day: 'Sat', newLeads: 21, contacted: 18, interested: 9 },
    { day: 'Sun', newLeads: 13, contacted: 11, interested: 5 },
  ],
  'proj-beta': [
    { day: 'Mon', newLeads: 5, contacted: 4, interested: 2 },
    { day: 'Tue', newLeads: 7, contacted: 6, interested: 3 },
    { day: 'Wed', newLeads: 6, contacted: 6, interested: 2 },
    { day: 'Thu', newLeads: 9, contacted: 8, interested: 4 },
    { day: 'Fri', newLeads: 12, contacted: 10, interested: 5 },
    { day: 'Sat', newLeads: 10, contacted: 9, interested: 4 },
    { day: 'Sun', newLeads: 6, contacted: 5, interested: 2 },
  ],
  'proj-emerald': [
    { day: 'Mon', newLeads: 3, contacted: 3, interested: 1 },
    { day: 'Tue', newLeads: 4, contacted: 4, interested: 2 },
    { day: 'Wed', newLeads: 5, contacted: 4, interested: 2 },
    { day: 'Thu', newLeads: 6, contacted: 6, interested: 3 },
    { day: 'Fri', newLeads: 8, contacted: 7, interested: 4 },
    { day: 'Sat', newLeads: 9, contacted: 8, interested: 4 },
    { day: 'Sun', newLeads: 5, contacted: 5, interested: 2 },
  ],
};

// ============================================================================
// 3. HELPER FUNCTIONS & STYLING TOKENS
// ============================================================================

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
    <div className={`${dims} bg-gradient-to-br ${gradient} flex items-center justify-center shrink-0 shadow-md`}>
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
  if (Number.isNaN(target)) return true;

  // Reference anchor aligned with mock dataset (Dec 6, 2026)
  const anchor = new Date('2026-12-06T23:59:59').getTime();
  const dayMs = 24 * 60 * 60 * 1000;

  switch (preset) {
    case 'Today':
      return target >= new Date('2026-12-06T00:00:00').getTime() && target <= anchor;
    case 'Yesterday':
      return (
        target >= new Date('2026-12-05T00:00:00').getTime() &&
        target < new Date('2026-12-06T00:00:00').getTime()
      );
    case 'This Week':
      return target >= anchor - 7 * dayMs;
    case 'Last Week':
      return target >= anchor - 14 * dayMs && target < anchor - 7 * dayMs;
    case 'This Month':
      return target >= new Date('2026-12-01T00:00:00').getTime();
    case 'Last Month':
      return (
        target >= new Date('2026-11-01T00:00:00').getTime() &&
        target < new Date('2026-12-01T00:00:00').getTime()
      );
    case 'Last 3 Months':
      return target >= anchor - 90 * dayMs;
    case 'Last 6 Months':
      return target >= anchor - 180 * dayMs;
    case 'This Year':
      return target >= new Date('2026-01-01T00:00:00').getTime();
    case 'Custom Range': {
      const start = customStart ? new Date(`${customStart}T00:00:00`).getTime() : 0;
      const end = customEnd ? new Date(`${customEnd}T23:59:59`).getTime() : Infinity;
      return target >= start && target <= end;
    }
    default:
      return true;
  }
}

const DateRangeFilterControl: React.FC<{
  value: DateRangePreset;
  onChange: (preset: DateRangePreset) => void;
  customStart: string;
  customEnd: string;
  onCustomChange: (start: string, end: string) => void;
}> = ({ value, onChange, customStart, customEnd, onCustomChange }) => {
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

  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-1.5 bg-[#111827] border border-[#1E293B] rounded-lg px-2.5 py-1.5">
        <Calendar className="w-3.5 h-3.5 text-[#00C8FF]" />
        <select
          value={value}
          onChange={(e) => onChange(e.target.value as DateRangePreset)}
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
        <div className="flex items-center gap-1 bg-[#111827] border border-[#1E293B] rounded-lg px-2 py-1 text-[11px]">
          <input
            type="date"
            value={customStart}
            onChange={(e) => onCustomChange(e.target.value, customEnd)}
            className="bg-transparent text-white focus:outline-none"
          />
          <span className="text-[#64748B]">→</span>
          <input
            type="date"
            value={customEnd}
            onChange={(e) => onCustomChange(customStart, e.target.value)}
            className="bg-transparent text-white focus:outline-none"
          />
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 5. MAIN APPLICATION COMPONENT (MULTI-PROJECT WORKSPACE ARCHITECTURE)
// ============================================================================

export default function App() {
  // Navigation & Layout State
  type NavRoute =
    | 'dashboard'
    | 'projects'
    | 'all-leads'
    | 'my-leads'
    | 'team'
    | 'tl-workspace'
    | 'followups'
    | 'reports'
    | 'notifications'
    | 'settings';

  const [activeRoute, setActiveRoute] = useState<NavRoute>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Instagram-Style Multi-Project Switcher Popover State
  const [switcherOpen, setSwitcherOpen] = useState(false);

  // Logged-In User Account (Single Login Across All Authorized Projects)
  const [currentUserId, setCurrentUserId] = useState<string>('tm-arjun');

  // Active Project Workspace Context (Zero Cross-Project Leakage)
  const [activeProjectId, setActiveProjectId] = useState<string>('proj-forest-walk');

  // Global Search & Date Filtering
  const [globalSearch, setGlobalSearch] = useState('');
  const [datePreset, setDatePreset] = useState<DateRangePreset>('This Year');
  const [customStartDate, setCustomStartDate] = useState('2026-11-01');
  const [customEndDate, setCustomEndDate] = useState('2026-12-06');

  // Core Domain State (Frontend Mock Store)
  const [projects, setProjects] = useState<Project[]>(INITIAL_PROJECTS);
  const [team, setTeam] = useState<TeamMember[]>(INITIAL_TEAM);
  const [leads, setLeads] = useState<Lead[]>(INITIAL_LEADS);
  const [activities, setActivities] = useState<LeadActivity[]>(INITIAL_ACTIVITIES);
  const [followUps, setFollowUps] = useState<FollowUp[]>(INITIAL_FOLLOWUPS);
  const [notifications, setNotifications] = useState<AppNotification[]>(INITIAL_NOTIFICATIONS);

  // Active Context Selections & Modals
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [updateModalLeadId, setUpdateModalLeadId] = useState<string | null>(null);
  const [reassignModalLeadId, setReassignModalLeadId] = useState<string | null>(null);
  const [addLeadModalOpen, setAddLeadModalOpen] = useState(false);
  const [importLeadModalOpen, setImportLeadModalOpen] = useState(false);
  const [projectModalState, setProjectModalState] = useState<{ mode: 'create' | 'edit'; project?: Project } | null>(null);
  const [deleteProjectConfirm, setDeleteProjectConfirm] = useState<Project | null>(null);
  const [memberModalState, setMemberModalState] = useState<{ mode: 'add' | 'edit'; member?: TeamMember } | null>(null);

  // Escalation SLA Config State (Per-Project Synced)
  const [autoEscalateOnAbsent, setAutoEscalateOnAbsent] = useState<boolean>(true);
  const [escalationTargetRole, setEscalationTargetRole] = useState<'Team Leader' | 'Round Robin Pool'>('Team Leader');

  // Toast Feedback Banner
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Current Logged-In User Object
  const currentUser = useMemo(
    () => team.find((m) => m.id === currentUserId) || team[0],
    [team, currentUserId]
  );

  // Projects the Logged-In User Is Authorized to Access
  const accessibleProjects = useMemo(() => {
    const allowedIds = new Set(currentUser.memberships.map((m) => m.projectId));
    return projects.filter((p) => allowedIds.has(p.id));
  }, [projects, currentUser]);

  // Ensure activeProjectId is always valid for the current user
  useEffect(() => {
    if (accessibleProjects.length > 0 && !accessibleProjects.some((p) => p.id === activeProjectId)) {
      setActiveProjectId(accessibleProjects[0].id);
    }
  }, [accessibleProjects, activeProjectId]);

  // Currently Active Project Object
  const activeProject = useMemo(
    () => accessibleProjects.find((p) => p.id === activeProjectId) || accessibleProjects[0] || projects[0],
    [accessibleProjects, activeProjectId, projects]
  );

  // Logged-in user's specific role INSIDE the currently selected project!
  const activeRoleInProject: UserRole = useMemo(() => {
    const membership = currentUser.memberships.find((m) => m.projectId === activeProject?.id);
    return membership?.role || 'Sales Executive';
  }, [currentUser, activeProject]);

  const canManageProject = activeRoleInProject === 'Admin' || activeRoleInProject === 'Team Leader';
  const canCreateProjects = currentUser.memberships.some((m) => m.role === 'Admin' || m.role === 'Team Leader');

  // Switch Logged-In Demo Account Persona
  const handlePersonaSwitch = (userId: string) => {
    const targetUser = team.find((m) => m.id === userId);
    if (!targetUser) return;
    setCurrentUserId(userId);
    const firstAllowedProj = targetUser.memberships[0]?.projectId;
    if (firstAllowedProj && !targetUser.memberships.some((m) => m.projectId === activeProjectId)) {
      setActiveProjectId(firstAllowedProj);
    }
    setSwitcherOpen(false);
    setSelectedLeadId(null);
    triggerToast(`Logged in as ${targetUser.name}`);
  };

  // Instagram-Style Instant Workspace Switch Handler
  const handleSelectProjectWorkspace = (projectId: string) => {
    const targetProj = projects.find((p) => p.id === projectId);
    if (!targetProj) return;
    setActiveProjectId(projectId);
    setSwitcherOpen(false);
    setSelectedLeadId(null);
    // If user is a Sales Executive in the newly selected project and was on TL Hub, move to Dashboard
    const nextRole = currentUser.memberships.find((m) => m.projectId === projectId)?.role || 'Sales Executive';
    if (nextRole === 'Sales Executive' && activeRoute === 'tl-workspace') {
      setActiveRoute('dashboard');
    }
    triggerToast(`Switched workspace to ${targetProj.name} (${nextRole})`);
  };

  // ==========================================================================
  // STRICT PROJECT-SCOPED DATA SLICES (ZERO CROSS-PROJECT DATA LEAKAGE)
  // ==========================================================================

  const projectLeads = useMemo(
    () => leads.filter((l) => l.projectId === activeProject?.id),
    [leads, activeProject]
  );

  const projectTeam = useMemo(
    () => team.filter((m) => m.memberships.some((mem) => mem.projectId === activeProject?.id)),
    [team, activeProject]
  );

  const projectActivities = useMemo(
    () => activities.filter((a) => a.projectId === activeProject?.id),
    [activities, activeProject]
  );

  const projectFollowUps = useMemo(
    () => followUps.filter((f) => f.projectId === activeProject?.id),
    [followUps, activeProject]
  );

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

  // Project-Scoped 8 KPI Metrics
  const kpiStats = useMemo(() => {
    const total = filteredProjectLeads.length;
    const interested = filteredProjectLeads.filter((l) => l.status === 'Interested').length;
    const notInterested = filteredProjectLeads.filter((l) => l.status === 'Not Interested').length;
    const newNotContacted = filteredProjectLeads.filter((l) => l.status === 'New / Not Contacted').length;
    const notPicked = filteredProjectLeads.filter((l) => l.status === 'Not Picked').length;
    const cannotReach = filteredProjectLeads.filter((l) => l.status === 'Cannot Reach').length;
    const overdue = filteredProjectLeads.filter((l) => l.isOverdue || l.isEscalated).length;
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
  }, [filteredProjectLeads]);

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
              isOverdue: newStatus === 'Interested' || newStatus === 'Not Interested' ? false : lead.isOverdue,
              isEscalated: newStatus === 'Interested' ? false : lead.isEscalated,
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

    if (payload.nextFollowUpDate) {
      const newFu: FollowUp = {
        id: 'fu-' + Date.now(),
        leadId,
        assignedToId: targetLead.assignedToId || currentUser.id,
        projectId: targetLead.projectId,
        scheduledFor: payload.nextFollowUpDate,
        type: newStatus === 'Not Picked' ? 'Retry Call' : 'Call Back',
        notes: compiledNote,
        status: 'Pending',
      };
      setFollowUps((prev) => [newFu, ...prev]);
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

  const handleTakeLead = (leadId: string) => {
    handleReassignLead(leadId, currentUser.id, 'Direct ownership claimed by Team Leader');
  };

  const handleAddLead = (newLeadData: Omit<Lead, 'id' | 'dateAdded' | 'status'>) => {
    const prefix = activeProject.name
      .split(' ')
      .map((w) => w[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
    const nextNum = 201 + leads.length;
    const newId = `${prefix || 'LD'}-${nextNum}`;
    const nowIso = new Date().toISOString();

    const createdLead: Lead = {
      ...newLeadData,
      projectId: activeProject.id, // Always scoped to active workspace!
      id: newId,
      status: 'New / Not Contacted',
      dateAdded: nowIso,
      assignedAt: newLeadData.assignedToId ? nowIso : undefined,
    };

    setLeads((prev) => [createdLead, ...prev]);
    setActivities((prev) => [
      {
        id: 'act-' + Date.now(),
        leadId: newId,
        projectId: activeProject.id,
        actorName: currentUser.name,
        type: 'created',
        title: `Lead Created in ${activeProject.name}`,
        description: `Added via CRM portal from source ${createdLead.source}.`,
        timestamp: nowIso,
      },
      ...prev,
    ]);

    setAddLeadModalOpen(false);
    triggerToast(`Created lead ${createdLead.name} (${newId}) in ${activeProject.name}`);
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
      { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
      { id: 'all-leads', label: 'Project Leads', icon: <Layers className="w-4 h-4" />, badge: projectLeads.length },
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
        badge: projectLeads.filter((l) => l.isEscalated || l.isOverdue).length || undefined,
      });
    }

    base.push(
      {
        id: 'followups',
        label: 'Follow-ups',
        icon: <CalendarClock className="w-4 h-4" />,
        badge: projectFollowUps.filter((f) => f.status === 'Pending').length || undefined,
      },
      { id: 'reports', label: 'Reports', icon: <BarChart3 className="w-4 h-4" /> },
      {
        id: 'notifications',
        label: 'Notifications',
        icon: <Bell className="w-4 h-4" />,
        badge: unreadProjectNotifCount || undefined,
      },
      { id: 'projects', label: 'All My Projects', icon: <Building2 className="w-4 h-4" /> },
      { id: 'settings', label: 'Project Settings', icon: <Settings className="w-4 h-4" /> }
    );

    return base;
  }, [projectLeads, projectFollowUps, unreadProjectNotifCount, currentUser.id, canManageProject]);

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

    const weeklySeries = PROJECT_WEEKLY_ACTIVITY[activeProject.id] || PROJECT_WEEKLY_ACTIVITY['proj-forest-walk'];

    const statCards = [
      { label: 'Total Leads', value: kpiStats.total, icon: <Layers className="w-4 h-4 text-[#3B82F6]" />, accent: 'border-l-[#3B82F6]', delta: activeProject.name },
      { label: 'Interested', value: kpiStats.interested, icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" />, accent: 'border-l-emerald-500', delta: 'Qualified' },
      { label: 'Not Interested', value: kpiStats.notInterested, icon: <XCircle className="w-4 h-4 text-rose-400" />, accent: 'border-l-rose-500', delta: 'Closed' },
      { label: 'New / Not Contacted', value: kpiStats.newNotContacted, icon: <Sparkles className="w-4 h-4 text-[#00C8FF]" />, accent: 'border-l-[#00C8FF]', delta: 'Fresh' },
      { label: 'Not Picked', value: kpiStats.notPicked, icon: <PhoneOff className="w-4 h-4 text-amber-400" />, accent: 'border-l-amber-500', delta: 'Retry' },
      { label: 'Cannot Reach', value: kpiStats.cannotReach, icon: <WifiOff className="w-4 h-4 text-purple-400" />, accent: 'border-l-purple-500', delta: 'Verify' },
      { label: 'Overdue Leads', value: kpiStats.overdue, icon: <AlertTriangle className="w-4 h-4 text-orange-400" />, accent: 'border-l-orange-500', delta: `SLA ${activeProject.slaMinutes}m` },
      { label: 'Unassigned Leads', value: kpiStats.unassigned, icon: <UserPlus className="w-4 h-4 text-cyan-400" />, accent: 'border-l-cyan-500', delta: 'Pool' },
    ];

    const projectTeamLeaders = projectTeam.filter((m) =>
      m.memberships.some((mem) => mem.projectId === activeProject.id && (mem.role === 'Team Leader' || mem.role === 'Admin'))
    );

    return (
      <div className="space-y-6">
        {/* Workspace Context Banner */}
        <div className="bg-[#111827] border border-[#1E293B] rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <ProjectEmblem iconKey={activeProject.iconKey} gradient={activeProject.accentGradient} size="lg" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-semibold text-white tracking-tight">
                  {activeProject.name} — Workspace Overview
                </h1>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 font-medium">
                  {activeProject.status}
                </span>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#2563EB]/15 text-[#00C8FF] border border-[#2563EB]/30 font-medium">
                  Your Role: {activeRoleInProject}
                </span>
              </div>
              <p className="text-xs text-[#94A3B8] mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#3B82F6]" /> {activeProject.location}
                </span>
                <span>·</span>
                <span>{activeProject.propertyType}</span>
                <span>·</span>
                <span className="text-white font-medium">{activeProject.priceRange}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setAddLeadModalOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-white text-xs font-medium transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Lead to {activeProject.name}
            </button>
            {canManageProject && (
              <button
                onClick={() => setActiveRoute('tl-workspace')}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0B1020] hover:bg-[#1E293B] border border-[#1E293B] text-white text-xs font-medium transition-colors"
              >
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                Escalations ({kpiStats.overdue})
              </button>
            )}
          </div>
        </div>

        {/* 8 Project-Scoped KPI Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map((card) => (
            <div
              key={card.label}
              className={`bg-[#111827]/90 backdrop-blur-sm border border-[#1E293B] border-l-2 ${card.accent} rounded-xl p-4 hover:border-[#3B82F6]/40 transition-all`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#94A3B8]">{card.label}</span>
                <div className="p-2 rounded-lg bg-[#0B1020] border border-[#1E293B]">{card.icon}</div>
              </div>
              <div className="mt-3 flex items-baseline justify-between">
                <span className="text-2xl font-bold text-white tracking-tight">{card.value}</span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#0B1020] text-[#94A3B8] border border-[#1E293B] truncate max-w-[110px]">
                  {card.delta}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Charts Row (Strictly Scoped to Active Project) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-[#111827] border border-[#1E293B] rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-semibold text-white">{activeProject.name} — Weekly Lead Velocity</h2>
                <p className="text-xs text-[#94A3B8]">Inbound inquiries vs. contacted & interested prospects</p>
              </div>
              <span className="text-xs text-[#00C8FF] bg-[#00C8FF]/10 border border-[#00C8FF]/20 px-2.5 py-1 rounded-md">
                {activeProject.distributionMode}
              </span>
            </div>
            <div className="h-64 w-full">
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
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#111827] border border-[#1E293B] rounded-xl p-5 flex flex-col">
            <div className="mb-2">
              <h2 className="text-sm font-semibold text-white">Funnel Status Breakdown</h2>
              <p className="text-xs text-[#94A3B8]">Isolated distribution for {activeProject.name}</p>
            </div>
            <div className="h-56 w-full flex-1">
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
            </div>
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
          </div>
        </div>

        {/* Middle Row: Project Priority Leads + Project Activity Timeline */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 bg-[#111827] border border-[#1E293B] rounded-xl overflow-hidden">
            <div className="p-5 border-b border-[#1E293B] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-white">{activeProject.name} — Recent Leads</h2>
                <p className="text-xs text-[#94A3B8]">Showing leads belonging exclusively to this workspace</p>
              </div>
              <button
                onClick={() => setActiveRoute('all-leads')}
                className="text-xs text-[#3B82F6] hover:text-[#00C8FF] font-medium inline-flex items-center gap-1"
              >
                Open Full Project Table <ArrowRight className="w-3.5 h-3.5" />
              </button>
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
            <h2 className="text-sm font-semibold text-white mb-1">{activeProject.name} Activity Log</h2>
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
                <h2 className="text-sm font-semibold text-white">{activeProject.name} Squad Performance</h2>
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
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-white">
              My Authorized Project Workspaces ({accessibleProjects.length})
            </h1>
            <p className="text-xs sm:text-sm text-[#94A3B8] mt-0.5">
              Logged in as <strong className="text-white">{currentUser.name}</strong> · Select any workspace to switch context immediately
            </p>
          </div>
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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {accessibleProjects.map((project) => {
            const pLeads = leads.filter((l) => l.projectId === project.id);
            const pInterested = pLeads.filter((l) => l.status === 'Interested').length;
            const pNew = pLeads.filter((l) => l.status === 'New / Not Contacted').length;
            const pTeamCount = team.filter((m) => m.memberships.some((mem) => mem.projectId === project.id)).length;
            const userRoleHere = currentUser.memberships.find((m) => m.projectId === project.id)?.role || 'Sales Executive';
            const isCurrentActive = project.id === activeProject.id;
            const canEditThisProject = userRoleHere === 'Admin' || userRoleHere === 'Team Leader';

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
                  <div className="grid grid-cols-4 gap-2.5 mt-4 pt-4 border-t border-[#1E293B]">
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
                    <div className="bg-[#0B1020] border border-[#1E293B] rounded-lg p-2.5 text-center">
                      <div className="text-sm font-bold text-white">{pTeamCount}</div>
                      <div className="text-[10px] text-[#94A3B8] mt-0.5">Squad Size</div>
                    </div>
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
                        Switch Workspace <ArrowRight className="w-3.5 h-3.5" />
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
            <button
              onClick={() => setMemberModalState({ mode: 'add' })}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-white text-xs font-medium transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              Add Member to {activeProject.name}
            </button>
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
                          className="p-1.5 rounded-lg bg-[#0B1020] hover:bg-[#1E293B] border border-[#1E293B] text-[#94A3B8] hover:text-white"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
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

    const escalatedLeads = projectLeads.filter((l) => l.isEscalated || l.isOverdue);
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

            <button
              onClick={() => triggerToast(`Updated ${activeProject.name} SLA deadline to ${activeProject.slaMinutes} mins`)}
              className="w-full py-2 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-white text-xs font-medium transition-colors"
            >
              Save {activeProject.name} SLA Policy
            </button>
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
            const isPast = new Date(fu.scheduledFor) < new Date('2026-12-06T12:00:00') && fu.status === 'Pending';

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

  const [settingsTab, setSettingsTab] = useState<'Workspace' | 'Distribution' | 'Escalation' | 'Profile'>('Workspace');

  const renderSettings = () => {
    return (
      <div className="space-y-6 max-w-4xl">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-white">
            {activeProject.name} — Workspace Settings
          </h1>
          <p className="text-xs sm:text-sm text-[#94A3B8] mt-0.5">
            Configure lead routing, SLA timers, and metadata specifically for {activeProject.name}
          </p>
        </div>

        <div className="flex gap-2 overflow-x-auto border-b border-[#1E293B] pb-px">
          {(['Workspace', 'Distribution', 'Escalation', 'Profile'] as const).map((t) => (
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
                {canManageProject && (
                  <button
                    onClick={() => setProjectModalState({ mode: 'edit', project: activeProject })}
                    className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit / Rename Project
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-3 rounded-lg bg-[#0B1020] border border-[#1E293B]">
                  <span className="text-[#94A3B8] block">Project Name</span>
                  <span className="text-white font-medium mt-1 block">{activeProject.name}</span>
                </div>
                <div className="p-3 rounded-lg bg-[#0B1020] border border-[#1E293B]">
                  <span className="text-[#94A3B8] block">Micro-Market Location</span>
                  <span className="text-white font-medium mt-1 block">{activeProject.location}</span>
                </div>
                <div className="p-3 rounded-lg bg-[#0B1020] border border-[#1E293B]">
                  <span className="text-[#94A3B8] block">Configuration</span>
                  <span className="text-white font-medium mt-1 block">{activeProject.propertyType}</span>
                </div>
                <div className="p-3 rounded-lg bg-[#0B1020] border border-[#1E293B]">
                  <span className="text-[#94A3B8] block">Ticket Range</span>
                  <span className="text-[#00C8FF] font-medium mt-1 block">{activeProject.priceRange}</span>
                </div>
              </div>
            </div>
          )}

          {settingsTab === 'Distribution' && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-white">{activeProject.name} — Lead Distribution Mode</h2>
              <p className="text-xs text-[#94A3B8]">
                Select how inbound leads are automatically distributed among active {activeProject.name} advisors.
              </p>
              <div className="flex flex-wrap gap-2">
                {(['Round Robin', 'Load Balanced', 'Manual'] as const).map((mode) => (
                  <button
                    key={mode}
                    disabled={!canManageProject}
                    onClick={() => {
                      setProjects((prev) =>
                        prev.map((p) => (p.id === activeProject.id ? { ...p, distributionMode: mode } : p))
                      );
                      triggerToast(`${activeProject.name} routing updated to ${mode}`);
                    }}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                      activeProject.distributionMode === mode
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
              <h2 className="text-sm font-semibold text-white">{activeProject.name} — First-Contact SLA</h2>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">SLA Window (Minutes)</label>
                <input
                  type="number"
                  disabled={!canManageProject}
                  value={activeProject.slaMinutes}
                  onChange={(e) => {
                    const val = Math.max(5, Number(e.target.value));
                    setProjects((prev) => prev.map((p) => (p.id === activeProject.id ? { ...p, slaMinutes: val } : p)));
                  }}
                  className="w-48 bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>
              {canManageProject && (
                <button
                  onClick={() => triggerToast(`Saved SLA threshold for ${activeProject.name}`)}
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
                  <span className="text-[#94A3B8] block">Role in {activeProject.name}</span>
                  <span className="text-[#00C8FF] font-medium mt-1 block">{activeRoleInProject}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  // ==========================================================================
  // ROOT APPLICATION SHELL WITH INSTAGRAM-STYLE MULTI-PROJECT SWITCHER
  // ==========================================================================

  return (
    <div className="min-h-screen bg-[#080B12] text-white flex font-sans antialiased selection:bg-[#2563EB] selection:text-white">
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 bg-[#0B1020] border border-[#00C8FF]/50 text-white px-4 py-3 rounded-xl shadow-2xl text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 text-[#00C8FF]" />
          <span>{toastMessage}</span>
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
        <div className="h-14 px-4 border-b border-[#1E293B] flex items-center justify-between">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#2563EB] to-[#00C8FF] flex items-center justify-center font-bold text-white text-xs shrink-0">
              S
            </div>
            {!sidebarCollapsed && (
              <div className="truncate">
                <span className="text-xs font-bold tracking-wider text-white">SKILLSTRIKE</span>
                <span className="text-[10px] uppercase tracking-widest text-[#00C8FF] ml-1.5">CRM</span>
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
        {/* INSTAGRAM-STYLE MULTI-PROJECT WORKSPACE SWITCHER                 */}
        {/* ================================================================ */}
        <div className="p-3 border-b border-[#1E293B] relative">
          <button
            onClick={() => setSwitcherOpen((prev) => !prev)}
            className={`w-full flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[#111827] hover:bg-[#1E293B]/80 border transition-all text-left ${
              switcherOpen ? 'border-[#3B82F6] ring-2 ring-[#2563EB]/25' : 'border-[#1E293B]'
            }`}
            title="Switch Project Workspace"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ProjectEmblem
                iconKey={activeProject.iconKey}
                gradient={activeProject.accentGradient}
                size={sidebarCollapsed ? 'sm' : 'md'}
              />
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-white truncate">{activeProject.name}</span>
                  </div>
                  <div className="text-[10px] text-[#00C8FF] font-medium truncate">
                    {activeRoleInProject} · {projectLeads.length} leads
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
                  className="absolute left-3 right-3 top-[calc(100%-4px)] z-50 bg-[#111827] border border-[#1E293B] rounded-2xl shadow-2xl overflow-hidden min-w-[260px]"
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
                      const isSelected = proj.id === activeProject.id;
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

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-1">
          {navItems.map((item) => {
            const isActive = activeRoute === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveRoute(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium transition-colors ${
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
            );
          })}
        </nav>

        {/* Logged-in User Account Footer */}
        {!sidebarCollapsed && (
          <div className="p-3 m-3 rounded-xl bg-[#111827] border border-[#1E293B]">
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
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder={`Search leads inside ${activeProject.name}...`}
                className="w-full bg-[#111827] border border-[#1E293B] focus:border-[#2563EB] rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-[#64748B] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Demo Account Persona Switcher (Test Multi-Project Access & Per-Project Roles) */}
            <div className="hidden xl:flex items-center gap-1.5 bg-[#111827] border border-[#1E293B] rounded-lg px-2.5 py-1.5">
              <UserCog className="w-3.5 h-3.5 text-[#00C8FF]" />
              <span className="text-[11px] text-[#94A3B8]">Account:</span>
              <select
                value={currentUserId}
                onChange={(e) => handlePersonaSwitch(e.target.value)}
                className="bg-transparent text-xs text-white font-medium focus:outline-none cursor-pointer"
              >
                <option value="tm-arjun" className="bg-[#0B1020]">Arjun Mehta (All 4 Projects · Admin/TL)</option>
                <option value="tm-vikram" className="bg-[#0B1020]">Vikram Malhotra (TL on Forest Walk, Exec on Alpha)</option>
                <option value="tm-rohan" className="bg-[#0B1020]">Rohan Kapoor (Exec on Forest Walk & Alpha Only)</option>
              </select>
            </div>

            {/* Global Date Range Filter */}
            <div className="hidden md:block">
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
            </div>

            {/* Project-Scoped Notification Bell */}
            <button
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
            </button>

            {/* Active Workspace Pill */}
            <button
              onClick={() => setSwitcherOpen((prev) => !prev)}
              className="hidden sm:flex items-center gap-2 pl-2.5 pr-2 py-1 rounded-lg bg-[#111827] hover:bg-[#1E293B] border border-[#1E293B] transition-colors"
            >
              <ProjectEmblem iconKey={activeProject.iconKey} gradient={activeProject.accentGradient} size="sm" />
              <div className="text-left">
                <div className="text-xs font-medium text-white leading-tight">{activeProject.name}</div>
                <div className="text-[10px] text-[#00C8FF]">{activeRoleInProject}</div>
              </div>
              <ChevronsUpDown className="w-3.5 h-3.5 text-[#94A3B8]" />
            </button>
          </div>
        </header>

        {/* Main Workspace Canvas (Strictly Scoped to activeProject) */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {activeRoute === 'dashboard' && renderDashboard()}
          {activeRoute === 'projects' && renderProjectsDirectory()}
          {activeRoute === 'all-leads' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl sm:text-2xl font-semibold text-white">
                  {activeProject.name} — All Project Leads ({filteredProjectLeads.length})
                </h1>
                <p className="text-xs sm:text-sm text-[#94A3B8] mt-0.5">
                  Isolated lead pipeline for <strong className="text-white">{activeProject.name}</strong> · Zero cross-project leakage
                </p>
              </div>
              <LeadsTableModule
                leadsData={filteredProjectLeads}
                projects={projects}
                team={projectTeam}
                fixedProjectId={activeProject.id}
                onSelectLead={(id) => setSelectedLeadId(id)}
                onUpdateLead={(id) => setUpdateModalLeadId(id)}
                onReassignLead={(id) => setReassignModalLeadId(id)}
                onOpenAddModal={() => setAddLeadModalOpen(true)}
                onOpenImportModal={() => setImportLeadModalOpen(true)}
                onExportCSV={handleExportCSV}
              />
            </div>
          )}
          {activeRoute === 'my-leads' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl sm:text-2xl font-semibold text-white">
                  {activeProject.name} — My Assigned Leads ({currentUser.name})
                </h1>
                <p className="text-xs sm:text-sm text-[#94A3B8] mt-0.5">
                  Leads assigned to {currentUser.name} inside <strong className="text-white">{activeProject.name}</strong>
                </p>
              </div>
              <LeadsTableModule
                leadsData={filteredProjectLeads.filter((l) => l.assignedToId === currentUser.id)}
                projects={projects}
                team={projectTeam}
                fixedProjectId={activeProject.id}
                onSelectLead={(id) => setSelectedLeadId(id)}
                onUpdateLead={(id) => setUpdateModalLeadId(id)}
                onReassignLead={(id) => setReassignModalLeadId(id)}
                onOpenAddModal={() => setAddLeadModalOpen(true)}
                onOpenImportModal={() => setImportLeadModalOpen(true)}
                onExportCSV={handleExportCSV}
              />
            </div>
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
        const lead = leads.find((l) => l.id === selectedLeadId);
        if (!lead) return null;
        const project = projects.find((p) => p.id === lead.projectId);
        const assignee = team.find((m) => m.id === lead.assignedToId);
        const leadActivities = activities.filter((a) => a.leadId === lead.id);
        const leadFollowUps = followUps.filter((f) => f.leadId === lead.id);
        const cleanPhone = lead.phone.replace(/[^0-9]/g, '');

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
      {updateModalLeadId && (
        <DynamicLeadUpdateModal
          lead={leads.find((l) => l.id === updateModalLeadId)!}
          onClose={() => setUpdateModalLeadId(null)}
          onSubmit={(status, payload) => handleUpdateLeadStatus(updateModalLeadId, status, payload)}
        />
      )}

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
      {/* ADD LEAD MODAL (SCOPED TO ACTIVE PROJECT)                            */}
      {/* ==================================================================== */}
      {addLeadModalOpen && (
        <AddLeadModal
          activeProject={activeProject}
          team={projectTeam}
          onClose={() => setAddLeadModalOpen(false)}
          onCreate={handleAddLead}
        />
      )}

      {/* ==================================================================== */}
      {/* IMPORT LEADS CSV MODAL (SCOPED TO ACTIVE PROJECT)                    */}
      {/* ==================================================================== */}
      {importLeadModalOpen && (
        <ImportLeadsModal
          activeProject={activeProject}
          onClose={() => setImportLeadModalOpen(false)}
          onImport={(importedCount) => {
            const newBatch: Lead[] = Array.from({ length: importedCount }).map((_, idx) => ({
              id: `IMP-${201 + leads.length + idx}`,
              name: ['Raghavendra Rao', 'Simran Kaur', 'Nikhil Chatterjee'][idx % 3],
              phone: `+9198110099${10 + idx}`,
              email: `prospect${idx + 1}@importedlead.in`,
              projectId: activeProject.id,
              source: 'Website',
              assignedToId: null,
              status: 'New / Not Contacted',
              dateAdded: new Date().toISOString(),
              notes: `Bulk imported into ${activeProject.name}.`,
              documents: [],
            }));
            setLeads((prev) => [...newBatch, ...prev]);
            setImportLeadModalOpen(false);
            triggerToast(`Imported ${importedCount} leads into ${activeProject.name}`);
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
          onClose={() => setProjectModalState(null)}
          onSave={(projData) => {
            if (projectModalState.mode === 'create') {
              const newId = 'proj-' + Date.now();
              const newProj: Project = {
                ...projData,
                id: newId,
                createdAt: new Date().toISOString().slice(0, 10),
              };
              setProjects((prev) => [...prev, newProj]);
              // Automatically grant the creator Admin access to the newly created project!
              setTeam((prev) =>
                prev.map((m) =>
                  m.id === currentUser.id
                    ? { ...m, memberships: [...m.memberships, { projectId: newId, role: 'Admin' }] }
                    : m
                )
              );
              setActiveProjectId(newId);
              setActiveRoute('dashboard');
              triggerToast(`Created & switched into "${newProj.name}" workspace`);
            } else if (projectModalState.project) {
              setProjects((prev) =>
                prev.map((p) => (p.id === projectModalState.project!.id ? { ...p, ...projData } : p))
              );
              triggerToast(`Updated project "${projData.name}"`);
            }
            setProjectModalState(null);
          }}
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

      {/* ==================================================================== */}
      {/* ADD / EDIT TEAM MEMBER MODAL (SCOPED TO ACTIVE PROJECT)              */}
      {/* ==================================================================== */}
      {memberModalState && (
        <TeamMemberModal
          mode={memberModalState.mode}
          initialMember={memberModalState.member}
          activeProject={activeProject}
          onClose={() => setMemberModalState(null)}
          onSave={(memberData) => {
            if (memberModalState.mode === 'add') {
              const initials = memberData.name
                .split(' ')
                .map((n) => n[0])
                .join('')
                .toUpperCase()
                .slice(0, 2);
              const newMem: TeamMember = {
                name: memberData.name,
                email: memberData.email,
                phone: memberData.phone,
                availability: memberData.availability,
                targetMonthly: memberData.targetMonthly,
                memberships: [{ projectId: activeProject.id, role: memberData.roleInProject }],
                id: 'tm-' + Date.now(),
                avatarInitials: initials || 'TM',
                joinedDate: new Date().toISOString().slice(0, 10),
              };
              setTeam((prev) => [...prev, newMem]);
              triggerToast(`Added ${newMem.name} to ${activeProject.name} as ${memberData.roleInProject}`);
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
  fixedProjectId?: string;
  onSelectLead: (id: string) => void;
  onUpdateLead: (id: string) => void;
  onReassignLead: (id: string) => void;
  onOpenAddModal: () => void;
  onOpenImportModal: () => void;
  onExportCSV: (rows: Lead[]) => void;
}

const LeadsTableModule: React.FC<LeadsTableModuleProps> = ({
  leadsData,
  projects,
  team,
  fixedProjectId,
  onSelectLead,
  onUpdateLead,
  onReassignLead,
  onOpenAddModal,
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
  const pageSize = 7;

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
            <button
              onClick={onOpenImportModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B1020] hover:bg-[#1E293B] border border-[#1E293B] text-xs text-white font-medium"
            >
              <Upload className="w-3.5 h-3.5 text-[#00C8FF]" /> Import CSV
            </button>
            <button
              onClick={() => onExportCSV(filteredAndSorted)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B1020] hover:bg-[#1E293B] border border-[#1E293B] text-xs text-white font-medium"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" /> Export ({filteredAndSorted.length})
            </button>
            <button
              onClick={onOpenAddModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-xs text-white font-medium"
            >
              <Plus className="w-3.5 h-3.5" /> Add Lead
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
            {(['Interested', 'New / Not Contacted', 'Not Picked', 'Cannot Reach', 'Not Interested'] as LeadStatus[]).map(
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
            {(['Meta Ads', 'Google Search', '99acres', 'MagicBricks', 'Website', 'Referral', 'Walk-in'] as const).map(
              (src) => (
                <option key={src} value={src}>{src}</option>
              )
            )}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#1E293B] bg-[#0B1020] text-[11px] uppercase tracking-wider text-[#94A3B8]">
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
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E293B] text-xs">
            {paginatedRows.map((lead) => {
              const proj = projects.find((p) => p.id === lead.projectId);
              const emp = team.find((m) => m.id === lead.assignedToId);
              return (
                <tr
                  key={lead.id}
                  onClick={() => onSelectLead(lead.id)}
                  className="hover:bg-[#1E293B]/35 cursor-pointer transition-colors"
                >
                  <td className="py-3 px-4">
                    <div className="font-medium text-white">{lead.name}</div>
                    <div className="text-[10px] font-mono text-[#64748B]">{lead.id}</div>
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
                  <td className="py-3 px-4">
                    <StatusBadge status={lead.status} />
                  </td>
                  <td className="py-3 px-4 text-[#94A3B8] whitespace-nowrap">
                    {formatDateOnly(lead.dateAdded)}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => onUpdateLead(lead.id)}
                      className="px-2.5 py-1 rounded bg-[#2563EB]/15 hover:bg-[#2563EB] text-[#3B82F6] hover:text-white border border-[#2563EB]/30 text-[11px] font-medium transition-colors"
                    >
                      Update
                    </button>
                    <button
                      onClick={() => onReassignLead(lead.id)}
                      className="px-2 py-1 rounded bg-[#0B1020] hover:bg-[#1E293B] border border-[#1E293B] text-[#94A3B8] hover:text-white text-[11px]"
                      title="Reassign Lead"
                    >
                      <RefreshCw className="w-3 h-3 inline" />
                    </button>
                  </td>
                </tr>
              );
            })}
            {paginatedRows.length === 0 && (
              <tr>
                <td colSpan={8} className="py-10 text-center text-xs text-[#94A3B8]">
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
    </div>
  );
};

// ============================================================================
// 7. DYNAMIC STATUS-DRIVEN LEAD UPDATE MODAL (WITH STRICT VALIDATION)
// ============================================================================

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
              {(['Interested', 'Not Interested', 'Not Picked', 'Cannot Reach', 'New / Not Contacted'] as LeadStatus[]).map(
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
                      <div className="text-[11px] text-[#94A3B8]">{member.role} · Active Load: {count} leads</div>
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
  team: TeamMember[];
  onClose: () => void;
  onCreate: (data: Omit<Lead, 'id' | 'dateAdded' | 'status'>) => void;
}> = ({ activeProject, team, onClose, onCreate }) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [altPhone, setAltPhone] = useState('');
  const [email, setEmail] = useState('');
  const [source, setSource] = useState<Lead['source']>('Meta Ads');
  const [assignedToId, setAssignedToId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [docName, setDocName] = useState('');
  const [error, setError] = useState<string | null>(null);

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
      projectId: activeProject.id,
      source,
      assignedToId: assignedToId || null,
      notes: notes || `Manually registered inquiry for ${activeProject.name}.`,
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
            <h3 className="text-base font-semibold text-white">Add Lead to {activeProject.name}</h3>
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
                placeholder="e.g., Vikram Malhotra"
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
              <label className="block text-[#94A3B8] mb-1">Active Project Workspace</label>
              <input
                type="text"
                disabled
                value={activeProject.name}
                className="w-full bg-[#080B12] border border-[#1E293B] rounded-lg px-3 py-2 text-[#00C8FF] font-medium"
              />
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

          <div>
            <label className="block text-[#94A3B8] mb-1">Assign {activeProject.name} Advisor (Optional)</label>
            <select
              value={assignedToId}
              onChange={(e) => setAssignedToId(e.target.value)}
              className="w-full bg-[#0B1020] border border-[#1E293B] rounded-lg px-3 py-2 text-white"
            >
              <option value="">Leave Unassigned (Route to {activeProject.name} Pool)</option>
              {team.map((m) => (
                <option key={m.id} value={m.id}>{m.name} ({m.availability})</option>
              ))}
            </select>
          </div>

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
  onClose: () => void;
  onImport: (count: number) => void;
}> = ({ activeProject, onClose, onImport }) => {
  const [fileSelected, setFileSelected] = useState(`${activeProject.name.toLowerCase().replace(/\s+/g, '_')}_leads_dec.csv`);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="bg-[#111827] border border-[#1E293B] rounded-xl max-w-md w-full overflow-hidden shadow-2xl">
        <div className="p-5 border-b border-[#1E293B] bg-[#0B1020] flex items-center justify-between">
          <h3 className="text-base font-semibold text-white">Import Leads into {activeProject.name}</h3>
          <button onClick={onClose} className="text-[#94A3B8] hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4 text-xs">
          <div className="p-3 rounded-lg bg-[#0B1020] border border-[#1E293B] flex items-center justify-between">
            <span className="text-[#94A3B8]">Target Workspace</span>
            <span className="text-[#00C8FF] font-semibold">{activeProject.name}</span>
          </div>

          <div className="border-2 border-dashed border-[#1E293B] rounded-xl p-6 text-center bg-[#0B1020]">
            <Upload className="w-7 h-7 text-[#00C8FF] mx-auto mb-2" />
            <div className="text-white font-medium">{fileSelected}</div>
            <p className="text-[11px] text-[#94A3B8] mt-1">
              Detected 3 valid prospect rows ready for {activeProject.name}
            </p>
            <input
              type="file"
              accept=".csv,.xlsx"
              onChange={(e) => {
                if (e.target.files?.[0]) setFileSelected(e.target.files[0].name);
              }}
              className="mt-3 text-[11px] text-[#94A3B8]"
            />
          </div>
        </div>
        <div className="p-4 border-t border-[#1E293B] bg-[#0B1020] flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 rounded-lg bg-[#111827] border border-[#1E293B] text-xs text-white">
            Cancel
          </button>
          <button
            onClick={() => onImport(3)}
            className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-xs text-white font-medium"
          >
            Run Mock Import (3 Leads)
          </button>
        </div>
      </div>
    </div>
  );
};

const ProjectFormModal: React.FC<{
  mode: 'create' | 'edit';
  initialProject?: Project;
  onClose: () => void;
  onSave: (data: Omit<Project, 'id' | 'createdAt'>) => void;
}> = ({ mode, initialProject, onClose, onSave }) => {
  const [name, setName] = useState(initialProject?.name || '');
  const [location, setLocation] = useState(initialProject?.location || '');
  const [developer, setDeveloper] = useState(initialProject?.developer || 'SkillStrike Realty Group');
  const [propertyType, setPropertyType] = useState(initialProject?.propertyType || '3 & 4 BHK Luxury Residences');
  const [priceRange, setPriceRange] = useState(initialProject?.priceRange || '₹2.0 Cr – ₹4.2 Cr');
  const [status, setStatus] = useState<ProjectStatus>(initialProject?.status || 'Active');
  const [distributionMode, setDistributionMode] = useState<Project['distributionMode']>(
    initialProject?.distributionMode || 'Round Robin'
  );
  const [slaMinutes, setSlaMinutes] = useState(initialProject?.slaMinutes || 30);
  const [iconKey, setIconKey] = useState<ProjectIconKey>(initialProject?.iconKey || 'building');
  const [accentGradient, setAccentGradient] = useState(
    initialProject?.accentGradient || 'from-[#2563EB] to-[#00C8FF]'
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !location.trim()) return;
    onSave({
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
            <h3 className="text-base font-semibold text-white">
              {mode === 'create' ? 'Create New Project Workspace' : 'Edit / Rename Project Workspace'}
            </h3>
            <p className="text-[11px] text-[#94A3B8]">
              {mode === 'create'
                ? 'Adds an independent workspace to your project switcher without creating a separate CRM'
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
  }) => void;
}> = ({ mode, initialMember, activeProject, onClose, onSave }) => {
  const initialRole =
    initialMember?.memberships.find((m) => m.projectId === activeProject.id)?.role || 'Sales Executive';
  const [name, setName] = useState(initialMember?.name || '');
  const [email, setEmail] = useState(initialMember?.email || '');
  const [phone, setPhone] = useState(initialMember?.phone || '');
  const [roleInProject, setRoleInProject] = useState<UserRole>(initialRole);
  const [availability, setAvailability] = useState<AvailabilityStatus>(initialMember?.availability || 'Active');
  const [targetMonthly, setTargetMonthly] = useState(initialMember?.targetMonthly || 15);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    onSave({ name, email, phone, roleInProject, availability, targetMonthly });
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
              {mode === 'add' ? `Add Member to ${activeProject.name}` : `Edit Member in ${activeProject.name}`}
            </h3>
            <p className="text-[11px] text-[#00C8FF]">Role applies specifically to {activeProject.name}</p>
          </div>
          <button type="button" onClick={onClose} className="text-[#94A3B8] hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-3.5 text-xs">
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
          </div>
        </div>
        <div className="p-4 border-t border-[#1E293B] bg-[#0B1020] flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg bg-[#111827] border border-[#1E293B] text-xs text-white">
            Cancel
          </button>
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-xs text-white font-medium">
            {mode === 'add' ? 'Add to Project' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
};