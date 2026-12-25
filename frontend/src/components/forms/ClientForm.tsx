import toast from 'react-hot-toast';
import Button from '../Button';
import { TextAreaField, TextField } from '../Form';
import Modal from '../Modal';
import { useForm, required } from '../../hooks/useForm';
import { clientsApi } from '../../services/endpoints';
import type { Client } from '../../types';
import { isEmail } from '../../utils/format';

interface Props {
  open: boolean;
  client?: Client | null;
  onClose: () => void;
  onSaved: (c: Client) => void;
}

export default function ClientForm({ open, client, onClose, onSaved }: Props) {
  if (!open) return null;
  return <Inner client={client} onClose={onClose} onSaved={onSaved} />;
}

function Inner({ client, onClose, onSaved }: Omit<Props, 'open'>) {
  const f = useForm({
    companyName: client?.companyName ?? '',
    contactPerson: client?.contactPerson ?? '',
    email: client?.email ?? '',
    phone: client?.phone ?? '',
    website: client?.website ?? '',
    location: client?.location ?? '',
    address: client?.address ?? '',
    serviceRequirements: client?.serviceRequirements ?? '',
    notes: client?.notes ?? '',
  });

  const submit = f.handleSubmit(
    (v) => ({
      companyName: required(v.companyName, 'Company name'),
      contactPerson: required(v.contactPerson, 'Contact person'),
      email: !v.email.trim() ? 'Email is required' : !isEmail(v.email) ? 'Enter a valid email address' : undefined,
      phone: v.phone && !/^[0-9+()\-\s.]+$/.test(v.phone) ? 'Phone may contain digits, spaces, + ( ) - only' : undefined,
    }),
    async (v) => {
      const saved = client ? await clientsApi.update(client.id, v) : await clientsApi.create(v);
      toast.success(client ? 'Client updated' : 'Client added');
      onSaved(saved);
    }
  );

  return (
    <Modal
      open
      title={client ? 'Edit client' : 'Add client'}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={f.submitting}>
            Cancel
          </Button>
          <Button onClick={() => submit()} loading={f.submitting}>
            {client ? 'Save changes' : 'Add client'}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
        <TextField label="Company name" required {...f.bind('companyName')} />
        <TextField label="Contact person" required {...f.bind('contactPerson')} />
        <TextField label="Email" type="email" required {...f.bind('email')} />
        <TextField label="Phone number" type="tel" {...f.bind('phone')} />
        <TextField label="Website" placeholder="example.com" {...f.bind('website')} />
        <TextField label="Location" placeholder="City, Country" {...f.bind('location')} />
        <TextField label="Address" wrapperClassName="sm:col-span-2" {...f.bind('address')} />
        <TextAreaField label="Service requirements" wrapperClassName="sm:col-span-2" {...f.bind('serviceRequirements')} />
        <TextAreaField label="Additional notes" wrapperClassName="sm:col-span-2" {...f.bind('notes')} />
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
