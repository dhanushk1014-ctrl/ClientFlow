import { useState } from 'react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import Button from './Button';
import Badge from './Badge';
import Modal from './Modal';
import { enquiriesApi } from '../services/endpoints';
import { errorBody, errorMessage } from '../services/api';
import type { ApiErrorBody, Client, Enquiry } from '../types';

interface Props {
  enquiry: Enquiry | null;
  onClose: () => void;
  onConverted: (client: Client) => void;
}

/** Converts a confirmed enquiry into a client, guarding against duplicate clients. */
export default function ConvertEnquiry({ enquiry, onClose, onConverted }: Props) {
  const [busy, setBusy] = useState(false);
  const [duplicate, setDuplicate] = useState<ApiErrorBody | null>(null);

  if (!enquiry) return null;

  const run = async (body: Record<string, unknown> = {}) => {
    setBusy(true);
    try {
      const res = await enquiriesApi.convert(enquiry.id, body);
      toast.success(`${res.client.companyName} is now a client`);
      onConverted(res.client);
    } catch (err) {
      const b = errorBody(err);
      if (b?.code === 'DUPLICATE_CLIENT') setDuplicate(b);
      else toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    setDuplicate(null);
    onClose();
  };

  return (
    <Modal
      open
      title="Convert enquiry to client"
      onClose={busy ? () => undefined : close}
      footer={
        duplicate ? (
          <>
            <Button variant="secondary" onClick={close} disabled={busy}>
              Cancel
            </Button>
            {duplicate.canForceCreate && (
              <Button variant="secondary" onClick={() => run({ forceCreate: true })} loading={busy}>
                Create new client anyway
              </Button>
            )}
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => run()} loading={busy}>
              Convert to client
            </Button>
          </>
        )
      }
    >
      {!duplicate ? (
        <div className="space-y-3 text-sm text-slate-600">
          <p>
            A new client will be created from <b className="text-slate-900">{enquiry.companyName}</b> ({enquiry.contactPerson}, {enquiry.email}). Existing follow-ups stay attached.
          </p>
          <p>If a similar client already exists you will be asked whether to link to it instead, so duplicates are never created by accident.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{duplicate.message}</div>
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {duplicate.matches?.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <div className="min-w-0">
                  <Link to={`/clients/${m.id}`} className="link" onClick={close}>
                    {m.companyName}
                  </Link>
                  <p className="truncate text-xs text-slate-500">
                    {m.contactPerson} · {m.email}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {m.status === 'ARCHIVED' && <Badge value="ARCHIVED" />}
                  <Button size="sm" onClick={() => run({ linkToClientId: m.id })} loading={busy}>
                    Link to this client
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}
