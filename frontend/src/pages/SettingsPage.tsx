import { Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Badge from '../components/Badge';
import Button from '../components/Button';
import { Card, PageHeader, Tabs } from '../components/common';
import { SelectField, TextField } from '../components/Form';
import Modal, { ConfirmDialog } from '../components/Modal';
import { useAuth } from '../hooks/useAuth';
import { required, useForm } from '../hooks/useForm';
import { errorMessage } from '../services/api';
import { authApi, servicesApi, usersApi } from '../services/endpoints';
import type { ServiceCategory, User } from '../types';
import { formatDate, isEmail } from '../utils/format';

type Tab = 'profile' | 'users' | 'services';

export default function SettingsPage() {
  const { isAdmin } = useAuth();
  const [tab, setTab] = useState<Tab>('profile');
  const tabs: { id: Tab; label: string }[] = [{ id: 'profile', label: 'Profile & password' }, ...(isAdmin ? [{ id: 'users' as Tab, label: 'Users' }, { id: 'services' as Tab, label: 'Service categories' }] : [])];
  return (
    <>
      <PageHeader title="Settings" subtitle="Manage your account and workspace" />
      <Tabs<Tab> tabs={tabs} active={tab} onChange={setTab} />
      {tab === 'profile' && <ProfileTab />}
      {tab === 'users' && isAdmin && <UsersTab />}
      {tab === 'services' && isAdmin && <ServicesTab />}
    </>
  );
}

function ProfileTab() {
  const { user, setUser } = useAuth();
  const profile = useForm({ name: user?.name ?? '' });
  const pw = useForm({ currentPassword: '', newPassword: '', confirm: '' });

  const saveProfile = profile.handleSubmit(
    (v) => ({ name: required(v.name, 'Name') }),
    async (v) => {
      setUser(await authApi.updateProfile(v.name.trim()));
      toast.success('Profile updated');
    }
  );
  const savePassword = pw.handleSubmit(
    (v) => ({
      currentPassword: required(v.currentPassword, 'Current password'),
      newPassword: v.newPassword.length < 8 ? 'At least 8 characters' : !/[A-Za-z]/.test(v.newPassword) || !/[0-9]/.test(v.newPassword) ? 'Must contain a letter and a number' : undefined,
      confirm: v.confirm !== v.newPassword ? 'Passwords do not match' : undefined,
    }),
    async (v) => {
      await authApi.changePassword(v.currentPassword, v.newPassword);
      toast.success('Password changed');
      pw.setValues({ currentPassword: '', newPassword: '', confirm: '' });
    }
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="Profile">
        <form onSubmit={saveProfile} className="space-y-4" noValidate>
          <TextField label="Name" required {...profile.bind('name')} />
          <TextField label="Email" value={user?.email ?? ''} disabled readOnly hint="Your email is your login and cannot be changed here." />
          <div className="flex items-center gap-2 text-sm text-slate-600">Role: {user && <Badge value={user.role} />}</div>
          <Button type="submit" loading={profile.submitting}>Save profile</Button>
        </form>
      </Card>
      <Card title="Change password">
        <form onSubmit={savePassword} className="space-y-4" noValidate>
          <TextField label="Current password" type="password" autoComplete="current-password" required {...pw.bind('currentPassword')} />
          <TextField label="New password" type="password" autoComplete="new-password" required hint="At least 8 characters with a letter and a number" {...pw.bind('newPassword')} />
          <TextField label="Confirm new password" type="password" autoComplete="new-password" required {...pw.bind('confirm')} />
          <Button type="submit" loading={pw.submitting}>Update password</Button>
        </form>
      </Card>
    </div>
  );
}

function UserFormModal({ user, onClose, onSaved }: { user: User | null; onClose: () => void; onSaved: () => void }) {
  const f = useForm({ name: user?.name ?? '', email: user?.email ?? '', role: user?.role ?? 'EMPLOYEE', password: '', isActive: user?.isActive ?? true });
  const submit = f.handleSubmit(
    (v) => ({
      name: required(v.name, 'Name'),
      email: user ? undefined : !isEmail(v.email) ? 'Enter a valid email address' : undefined,
      password: !user && v.password.length < 8 ? 'At least 8 characters' : v.password && (!/[A-Za-z]/.test(v.password) || !/[0-9]/.test(v.password) || v.password.length < 8) ? 'Min 8 characters with a letter and a number' : undefined,
    }),
    async (v) => {
      if (user) await usersApi.update(user.id, { name: v.name, role: v.role, isActive: v.isActive, ...(v.password ? { password: v.password } : {}) });
      else await usersApi.create({ name: v.name, email: v.email, role: v.role, password: v.password });
      toast.success(user ? 'User updated' : 'User created');
      onSaved();
    }
  );
  return (
    <Modal open title={user ? 'Edit user' : 'Add user'} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose} disabled={f.submitting}>Cancel</Button><Button onClick={() => submit()} loading={f.submitting}>{user ? 'Save changes' : 'Create user'}</Button></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <TextField label="Name" required {...f.bind('name')} />
        <TextField label="Email" type="email" required disabled={!!user} {...f.bind('email')} />
        <SelectField label="Role" options={[{ value: 'EMPLOYEE', label: 'Employee' }, { value: 'ADMIN', label: 'Admin' }]} {...f.bind('role')} />
        <TextField label={user ? 'New password (leave blank to keep)' : 'Password'} type="password" autoComplete="new-password" required={!user} {...f.bind('password')} />
        {user && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={!!f.values.isActive} onChange={(e) => f.setValues((v) => ({ ...v, isActive: e.target.checked }))} className="h-4 w-4 rounded border-slate-300 text-brand-600" /> Account active
          </label>
        )}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}

function UsersTab() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [editing, setEditing] = useState<User | null>(null);
  const [open, setOpen] = useState(false);
  const load = useCallback(() => {
    usersApi.list(true).then(setUsers).catch((e) => toast.error(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  return (
    <Card title="Users" actions={<Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => { setEditing(null); setOpen(true); }}>Add user</Button>} padded={false}>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50"><tr>{['Name', 'Email', 'Role', 'Status', 'Created', ''].map((h) => <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3 font-medium text-slate-800">{u.name}{u.id === me?.id && <span className="ml-2 text-xs text-slate-400">(you)</span>}</td>
                <td className="px-4 py-3 text-slate-600">{u.email}</td>
                <td className="px-4 py-3"><Badge value={u.role} /></td>
                <td className="px-4 py-3"><Badge value={u.isActive ? 'ACTIVE' : 'ARCHIVED'} text={u.isActive ? 'Active' : 'Disabled'} /></td>
                <td className="px-4 py-3 text-slate-600">{formatDate(u.createdAt)}</td>
                <td className="px-4 py-3 text-right"><Button size="sm" variant="secondary" onClick={() => { setEditing(u); setOpen(true); }}>Edit</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open && <UserFormModal user={editing} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); load(); }} />}
    </Card>
  );
}

function ServicesTab() {
  const [services, setServices] = useState<ServiceCategory[]>([]);
  const [name, setName] = useState('');
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<ServiceCategory | null>(null);
  const load = useCallback(() => {
    servicesApi.list().then(setServices).catch((e) => toast.error(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setAdding(true);
    try {
      await servicesApi.create(name.trim());
      setName('');
      toast.success('Service category added');
      load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setAdding(false);
    }
  };

  return (
    <Card title="Service categories">
      <form onSubmit={add} className="mb-4 flex gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New service category" aria-label="New service category" className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200" />
        <Button type="submit" loading={adding} icon={<Plus className="h-4 w-4" />}>Add</Button>
      </form>
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {services.map((s) => (
          <li key={s.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
            {s.name}
            <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50" icon={<Trash2 className="h-4 w-4" />} onClick={() => setDeleting(s)} aria-label={`Delete ${s.name}`} />
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={!!deleting}
        title="Delete service category?"
        message={<>Existing enquiries and projects using <b>{deleting?.name}</b> will simply show no service category.</>}
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await servicesApi.remove(deleting!.id);
            toast.success('Service category deleted');
            load();
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
        onClose={() => setDeleting(null)}
      />
    </Card>
  );
}
