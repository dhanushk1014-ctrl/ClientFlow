import { execFileSync } from 'node:child_process';
import path from 'node:path';
import type { APIRequestContext } from '@playwright/test';
import { requireCredentials, testEnv } from './testEnv';

export const RUN = `${Date.now().toString(36)}${Math.random().toString(16).slice(2, 6)}`;
let counter = 0;
/** Unique, recognisable test data. Everything starting with ZZTEST is removed by the cleanup. */
export const uniq = (label = 'item') => `ZZTEST ${label} ${RUN}-${++counter}`;
export const uniqEmail = (label = 'user') => `zztest.${label}.${RUN}.${++counter}@example.test`;
export const dateOnly = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);

/** Removes leftover ZZTEST records (and only those) through the backend's own test helper. */
export function sweepTestData() {
  const dbUrl = testEnv.databaseUrl;
  if (!dbUrl) return;
  execFileSync(process.execPath, ['-e', "const h=require('./tests/support/helpers');h.cleanup({all:true}).then(()=>h.disconnect()).catch((e)=>{console.error(e);process.exit(1)})"], {
    cwd: path.resolve(process.cwd(), '../backend'),
    env: { ...process.env, DATABASE_URL: dbUrl, JWT_SECRET: 'cleanup-only', NODE_ENV: 'test', API_URL: 'http://127.0.0.1:0/api' },
    stdio: 'inherit',
  });
}

type Json = Record<string, unknown>;

/** Small authenticated client for the real API (through the Vite proxy) used to arrange and verify data. */
export class Api {
  private token?: string;
  constructor(private request: APIRequestContext) {}

  private async auth() {
    if (!this.token) {
      const { email, password } = requireCredentials();
      const res = await this.request.post('/api/auth/login', { data: { email, password } });
      if (!res.ok()) throw new Error(`API login failed: ${res.status()}`);
      this.token = (await res.json()).token as string;
    }
    return { Authorization: `Bearer ${this.token}` };
  }

  async get<T = any>(url: string): Promise<T> {
    const res = await this.request.get(`/api${url}`, { headers: await this.auth() });
    if (!res.ok()) throw new Error(`GET ${url} -> ${res.status()}`);
    return (await res.json()).data as T;
  }
  async getFull<T = any>(url: string): Promise<T> {
    const res = await this.request.get(`/api${url}`, { headers: await this.auth() });
    if (!res.ok()) throw new Error(`GET ${url} -> ${res.status()}`);
    return (await res.json()) as T;
  }
  async post<T = any>(url: string, data: Json = {}): Promise<T> {
    const res = await this.request.post(`/api${url}`, { headers: await this.auth(), data });
    if (!res.ok()) throw new Error(`POST ${url} -> ${res.status()} ${await res.text()}`);
    return (await res.json()).data as T;
  }

  async uploadDocument(projectId: string, name: string, content: string, mimeType = 'text/plain') {
    const res = await this.request.post(`/api/projects/${projectId}/documents`, {
      headers: await this.auth(),
      multipart: { category: 'Other', file: { name, mimeType, buffer: Buffer.from(content) } },
    });
    if (!res.ok()) throw new Error(`upload -> ${res.status()} ${await res.text()}`);
    return (await res.json()).data;
  }

  createClient(o: Json = {}) {
    return this.post('/clients', { companyName: uniq('Client'), contactPerson: 'Asha Verma', email: uniqEmail('client'), phone: '9876543210', ...o });
  }
  createEnquiry(o: Json = {}) {
    return this.post('/enquiries', { title: uniq('Enquiry'), companyName: uniq('Prospect'), contactPerson: 'Ravi Kumar', email: uniqEmail('prospect'), source: 'WEBSITE', ...o });
  }
  createProject(clientId: string, o: Json = {}) {
    return this.post('/projects', { title: uniq('Project'), clientId, startDate: dateOnly(0), deadline: dateOnly(30), priority: 'MEDIUM', ...o });
  }
  createMilestone(projectId: string, o: Json = {}) {
    return this.post(`/projects/${projectId}/milestones`, { title: uniq('Milestone'), ...o });
  }
  createTask(projectId: string, o: Json = {}) {
    return this.post('/tasks', { projectId, title: uniq('Task'), ...o });
  }
}
