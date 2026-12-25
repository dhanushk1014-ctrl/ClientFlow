import { api, cleanParams } from './api';
import type {
  Client,
  ClientDetail,
  ClientOption,
  DashboardData,
  DocumentItem,
  Enquiry,
  FollowUp,
  Milestone,
  Paginated,
  Project,
  ProjectDetail,
  ReportData,
  ServiceCategory,
  Task,
  User,
} from '../types';

type Params = Record<string, unknown>;
type Body = Record<string, unknown>;

const list = <T>(url: string, params: Params = {}) => api.get<Paginated<T>>(url, { params: cleanParams(params) }).then((r) => r.data);
const one = <T>(p: Promise<{ data: { data: T } }>) => p.then((r) => r.data.data);

export const authApi = {
  login: (email: string, password: string) => api.post<{ token: string; user: User }>('/auth/login', { email, password }).then((r) => r.data),
  me: () => api.get<{ user: User }>('/auth/me').then((r) => r.data.user),
  updateProfile: (name: string) => api.put<{ user: User }>('/auth/profile', { name }).then((r) => r.data.user),
  changePassword: (currentPassword: string, newPassword: string) => api.put('/auth/password', { currentPassword, newPassword }),
};

export const usersApi = {
  list: (includeInactive = false) => one<User[]>(api.get('/users', { params: cleanParams({ includeInactive }) })),
  create: (body: Body) => one<User>(api.post('/users', body)),
  update: (id: string, body: Body) => one<User>(api.put(`/users/${id}`, body)),
};

export const servicesApi = {
  list: () => one<ServiceCategory[]>(api.get('/services')),
  create: (name: string) => one<ServiceCategory>(api.post('/services', { name })),
  remove: (id: string) => api.delete(`/services/${id}`),
};

export const clientsApi = {
  list: (params: Params) => list<Client>('/clients', params),
  options: (includeArchived = false) => one<ClientOption[]>(api.get('/clients/options', { params: cleanParams({ includeArchived }) })),
  get: (id: string) => one<ClientDetail>(api.get(`/clients/${id}`)),
  create: (body: Body) => one<Client>(api.post('/clients', body)),
  update: (id: string, body: Body) => one<Client>(api.put(`/clients/${id}`, body)),
  archive: (id: string) => one<Client>(api.patch(`/clients/${id}/archive`)),
  restore: (id: string) => one<Client>(api.patch(`/clients/${id}/restore`)),
};

export const enquiriesApi = {
  list: (params: Params) => list<Enquiry>('/enquiries', params),
  options: () => one<Pick<Enquiry, 'id' | 'title' | 'companyName' | 'status'>[]>(api.get('/enquiries/options')),
  get: (id: string) => one<Enquiry>(api.get(`/enquiries/${id}`)),
  create: (body: Body) => one<Enquiry>(api.post('/enquiries', body)),
  update: (id: string, body: Body) => one<Enquiry>(api.put(`/enquiries/${id}`, body)),
  remove: (id: string) => api.delete(`/enquiries/${id}`),
  convert: (id: string, body: Body = {}) => api.post<{ data: { client: Client; enquiry: Enquiry } }>(`/enquiries/${id}/convert`, body).then((r) => r.data.data),
};

export const followUpsApi = {
  list: (params: Params) => list<FollowUp>('/followups', params),
  create: (body: Body) => one<FollowUp>(api.post('/followups', body)),
  update: (id: string, body: Body) => one<FollowUp>(api.put(`/followups/${id}`, body)),
  complete: (id: string, body: Body = {}) => api.post(`/followups/${id}/complete`, body).then((r) => r.data.data),
  remove: (id: string) => api.delete(`/followups/${id}`),
};

export const projectsApi = {
  list: (params: Params) => list<Project>('/projects', params),
  options: () => one<{ id: string; title: string; status: string; client: { id: string; companyName: string } }[]>(api.get('/projects/options')),
  get: (id: string) => one<ProjectDetail>(api.get(`/projects/${id}`)),
  create: (body: Body) => one<Project>(api.post('/projects', body)),
  update: (id: string, body: Body) => one<Project>(api.patch(`/projects/${id}`, body)),
  remove: (id: string) => api.delete(`/projects/${id}`),
  addMilestone: (projectId: string, body: Body) => one<Milestone>(api.post(`/projects/${projectId}/milestones`, body)),
  uploadDocument: (projectId: string, file: File, category: string, onProgress?: (pct: number) => void) => {
    const form = new FormData();
    if (category) form.append('category', category); // fields must precede the file
    form.append('file', file);
    return one<DocumentItem>(
      api.post(`/projects/${projectId}/documents`, form, {
        onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)),
        timeout: 120000,
      })
    );
  },
};

export const milestonesApi = {
  list: (params: Params = {}) => one<Milestone[]>(api.get('/milestones', { params: cleanParams(params) })),
  update: (id: string, body: Body) => one<Milestone>(api.put(`/milestones/${id}`, body)),
  remove: (id: string) => api.delete(`/milestones/${id}`),
};

export const tasksApi = {
  list: (params: Params) => list<Task>('/tasks', params),
  create: (body: Body) => one<Task>(api.post('/tasks', body)),
  update: (id: string, body: Body) => one<Task>(api.put(`/tasks/${id}`, body)),
  setStatus: (id: string, status: string) => one<Task>(api.patch(`/tasks/${id}/status`, { status })),
  remove: (id: string) => api.delete(`/tasks/${id}`),
};

export const documentsApi = {
  list: (params: Params) => list<DocumentItem>('/documents', params),
  meta: () => one<{ allowedExtensions: string[]; maxFileSizeBytes: number }>(api.get('/documents/meta')),
  remove: (id: string) => api.delete(`/documents/${id}`),
};

export const dashboardApi = { get: () => one<DashboardData>(api.get('/dashboard')) };

export const reportsApi = {
  preview: (type: string, params: Params) => one<ReportData>(api.get(`/reports/${type}`, { params: cleanParams(params) })),
};
