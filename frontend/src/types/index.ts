export type Role = 'ADMIN' | 'EMPLOYEE';
export type ClientStatus = 'ACTIVE' | 'ARCHIVED';
export type EnquiryStatus = 'NEW' | 'CONTACTED' | 'FOLLOW_UP_REQUIRED' | 'CONFIRMED' | 'REJECTED';
export type EnquirySource = 'WEBSITE' | 'REFERRAL' | 'SOCIAL_MEDIA' | 'EMAIL' | 'PHONE' | 'OTHER';
export type FollowUpStatus = 'PENDING' | 'COMPLETED' | 'CANCELLED';
export type CommunicationMethod = 'PHONE' | 'EMAIL' | 'MEETING' | 'VIDEO_CALL' | 'MESSAGE' | 'OTHER';
export type ProjectStatus = 'PLANNING' | 'IN_PROGRESS' | 'UNDER_REVIEW' | 'COMPLETED' | 'ON_HOLD';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type MilestoneStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'COMPLETED';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  createdAt?: string;
}

export interface ServiceCategory {
  id: string;
  name: string;
}

export interface Progress {
  total: number;
  completed: number;
  percent: number;
}

export interface Client {
  id: string;
  companyName: string;
  contactPerson: string;
  email: string;
  phone: string | null;
  website: string | null;
  address: string | null;
  location: string | null;
  serviceRequirements: string | null;
  notes: string | null;
  status: ClientStatus;
  createdAt: string;
  updatedAt: string;
  _count?: { projects: number; enquiries: number };
}

export interface ClientOption {
  id: string;
  companyName: string;
  contactPerson: string;
  status: ClientStatus;
}

export interface Enquiry {
  id: string;
  title: string;
  companyName: string;
  contactPerson: string;
  email: string;
  phone: string | null;
  serviceCategoryId: string | null;
  serviceCategory?: ServiceCategory | null;
  source: EnquirySource;
  enquiryDate: string;
  description: string | null;
  status: EnquiryStatus;
  clientId: string | null;
  client?: { id: string; companyName: string } | null;
  convertedAt: string | null;
  followUps?: FollowUp[];
}

export interface FollowUp {
  id: string;
  clientId: string | null;
  enquiryId: string | null;
  followUpDate: string;
  notes: string;
  method: CommunicationMethod;
  nextAction: string | null;
  status: FollowUpStatus;
  completedAt: string | null;
  client?: { id: string; companyName: string } | null;
  enquiry?: { id: string; title: string; companyName?: string } | null;
  createdBy?: { id: string; name: string } | null;
}

export interface Project {
  id: string;
  title: string;
  clientId: string;
  client: { id: string; companyName: string; status?: ClientStatus };
  serviceCategoryId: string | null;
  serviceCategory?: ServiceCategory | null;
  scope: string | null;
  description: string | null;
  startDate: string | null;
  deadline: string | null;
  priority: Priority;
  status: ProjectStatus;
  budget: string | number | null;
  createdAt: string;
  progress: Progress;
  isOverdue: boolean;
}

export interface Milestone {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  status: MilestoneStatus;
  progress: Progress;
  isOverdue: boolean;
  project?: { id: string; title: string; client?: { companyName: string } };
}

export interface Task {
  id: string;
  projectId: string;
  milestoneId: string | null;
  title: string;
  description: string | null;
  assignedToId: string | null;
  dueDate: string | null;
  priority: Priority;
  status: TaskStatus;
  isOverdue: boolean;
  project?: { id: string; title: string; client?: { companyName: string } };
  milestone?: { id: string; title: string } | null;
  assignedTo?: { id: string; name: string } | null;
}

export interface DocumentItem {
  id: string;
  projectId: string;
  originalName: string;
  mimeType: string;
  size: number;
  category: string | null;
  createdAt: string;
  uploadedById: string | null;
  project?: { id: string; title: string; client?: { companyName: string } };
  uploadedBy?: { id: string; name: string } | null;
}

export interface ProjectDetail extends Omit<Project, 'client'> {
  client: Client;
  milestones: Milestone[];
  tasks: Task[];
  documents: DocumentItem[];
}

export interface ClientDetail extends Client {
  enquiries: Enquiry[];
  projects: Project[];
  followUps: FollowUp[];
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

export interface DashboardData {
  generatedAt: string;
  stats: {
    totalClients: number;
    activeClients: number;
    archivedClients: number;
    newEnquiries: number;
    pendingFollowUps: number;
    overdueFollowUps: number;
    activeProjects: number;
    completedProjects: number;
    onHoldProjects: number;
    overdueProjects: number;
    openTasks: number;
    overdueTasks: number;
  };
  charts: {
    projectStatus: { status: ProjectStatus; count: number }[];
    enquiryStatus: { status: EnquiryStatus; count: number }[];
    enquirySource: { source: EnquirySource; count: number }[];
  };
  recentEnquiries: Pick<Enquiry, 'id' | 'title' | 'companyName' | 'status' | 'source' | 'enquiryDate'>[];
  recentProjects: (Pick<Project, 'id' | 'title' | 'status' | 'priority' | 'deadline' | 'client' | 'progress'>)[];
  upcomingDeadlines: (Pick<Project, 'id' | 'title' | 'status' | 'priority' | 'deadline' | 'client' | 'progress'>)[];
  overdueTasks: { id: string; title: string; dueDate: string; priority: Priority; project: { id: string; title: string }; assignedTo: { id: string; name: string } | null }[];
  overdueFollowUps: Pick<FollowUp, 'id' | 'followUpDate' | 'method' | 'nextAction' | 'notes' | 'client' | 'enquiry'>[];
  upcomingFollowUps: Pick<FollowUp, 'id' | 'followUpDate' | 'method' | 'nextAction' | 'notes' | 'client' | 'enquiry'>[];
}

export interface ReportData {
  type: string;
  title: string;
  columns: { key: string; label: string; width: number }[];
  rows: Record<string, string | number>[];
  total: number;
  filters: string[];
}

export interface ApiErrorBody {
  success: false;
  message: string;
  code?: string;
  details?: { field: string; message: string }[];
  matches?: Pick<Client, 'id' | 'companyName' | 'contactPerson' | 'email' | 'status'>[];
  canForceCreate?: boolean;
}
