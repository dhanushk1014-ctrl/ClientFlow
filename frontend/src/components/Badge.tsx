import clsx from 'clsx';
import { BADGE_STYLES, label } from '../utils/format';

export default function Badge({ value, text, className }: { value: string; text?: string; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset', BADGE_STYLES[value] || 'bg-slate-100 text-slate-700 ring-slate-500/20', className)}>
      {text ?? label(value)}
    </span>
  );
}
