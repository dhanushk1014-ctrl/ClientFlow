import toast from 'react-hot-toast';
import Button from '../Button';
import { SelectField, TextAreaField, TextField } from '../Form';
import Modal from '../Modal';
import { useForm, required } from '../../hooks/useForm';
import { useServices } from '../../hooks/useLookups';
import { enquiriesApi } from '../../services/endpoints';
import type { Enquiry } from '../../types';
import { ENQUIRY_SOURCES, ENQUIRY_STATUSES, isEmail, options, toDateInput, todayInput } from '../../utils/format';

interface Props {
  open: boolean;
  enquiry?: Enquiry | null;
  onClose: () => void;
  onSaved: (e: Enquiry) => void;
}

export default function EnquiryForm({ open, enquiry, onClose, onSaved }: Props) {
  if (!open) return null;
  return <Inner enquiry={enquiry} onClose={onClose} onSaved={onSaved} />;
}

function Inner({ enquiry, onClose, onSaved }: Omit<Props, 'open'>) {
  const services = useServices();
  const locked = !!enquiry?.clientId; // converted enquiries keep status CONFIRMED
  const f = useForm({
    title: enquiry?.title ?? '',
    companyName: enquiry?.companyName ?? '',
    contactPerson: enquiry?.contactPerson ?? '',
    email: enquiry?.email ?? '',
    phone: enquiry?.phone ?? '',
    serviceCategoryId: enquiry?.serviceCategoryId ?? '',
    source: enquiry?.source ?? 'WEBSITE',
    enquiryDate: enquiry ? toDateInput(enquiry.enquiryDate) : todayInput(),
    status: enquiry?.status ?? 'NEW',
    description: enquiry?.description ?? '',
  });

  const submit = f.handleSubmit(
    (v) => ({
      title: required(v.title, 'Enquiry title'),
      companyName: required(v.companyName, 'Company name'),
      contactPerson: required(v.contactPerson, 'Contact person'),
      email: !v.email.trim() ? 'Email is required' : !isEmail(v.email) ? 'Enter a valid email address' : undefined,
      phone: v.phone && !/^[0-9+()\-\s.]+$/.test(v.phone) ? 'Phone may contain digits, spaces, + ( ) - only' : undefined,
      enquiryDate: v.enquiryDate ? undefined : 'Enquiry date is required',
    }),
    async (v) => {
      const body = { ...v, serviceCategoryId: v.serviceCategoryId || null };
      const saved = enquiry ? await enquiriesApi.update(enquiry.id, body) : await enquiriesApi.create(body);
      toast.success(enquiry ? 'Enquiry updated' : 'Enquiry recorded');
      onSaved(saved);
    }
  );

  return (
    <Modal
      open
      title={enquiry ? 'Edit enquiry' : 'New enquiry'}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={f.submitting}>
            Cancel
          </Button>
          <Button onClick={() => submit()} loading={f.submitting}>
            {enquiry ? 'Save changes' : 'Record enquiry'}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
        <TextField label="Enquiry title" required wrapperClassName="sm:col-span-2" {...f.bind('title')} />
        <TextField label="Company name" required {...f.bind('companyName')} />
        <TextField label="Contact person" required {...f.bind('contactPerson')} />
        <TextField label="Email" type="email" required {...f.bind('email')} />
        <TextField label="Phone number" type="tel" {...f.bind('phone')} />
        <SelectField label="Requested service" placeholder="Select a service" options={services.map((s) => ({ value: s.id, label: s.name }))} {...f.bind('serviceCategoryId')} />
        <SelectField label="Enquiry source" options={options(ENQUIRY_SOURCES)} {...f.bind('source')} />
        <TextField label="Enquiry date" type="date" required {...f.bind('enquiryDate')} />
        <SelectField label="Status" options={options(ENQUIRY_STATUSES)} disabled={locked} hint={locked ? 'Converted enquiries stay Confirmed' : undefined} {...f.bind('status')} />
        <TextAreaField label="Description & requirements" rows={4} wrapperClassName="sm:col-span-2" {...f.bind('description')} />
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
