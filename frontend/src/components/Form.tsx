import clsx from 'clsx';
import { forwardRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

interface FieldProps {
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
  htmlFor?: string;
}

export function Field({ label, error, hint, required, className, children, htmlFor }: FieldProps) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-slate-700">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {children}
      {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

const control = (error?: string) =>
  clsx(
    'block w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500',
    error ? 'border-red-400 focus:ring-red-200' : 'border-slate-300 focus:border-brand-500 focus:ring-brand-200'
  );

interface BaseProps {
  label: string;
  error?: string;
  hint?: string;
  wrapperClassName?: string;
}

export const TextField = forwardRef<HTMLInputElement, BaseProps & InputHTMLAttributes<HTMLInputElement>>(function TextField(
  { label, error, hint, wrapperClassName, required, id, ...rest },
  ref
) {
  const inputId = id || `f-${label.replace(/\W+/g, '-').toLowerCase()}`;
  return (
    <Field label={label} error={error} hint={hint} required={required} className={wrapperClassName} htmlFor={inputId}>
      <input ref={ref} id={inputId} className={control(error)} aria-invalid={!!error} {...rest} />
    </Field>
  );
});

interface SelectProps extends BaseProps, SelectHTMLAttributes<HTMLSelectElement> {
  options: { value: string; label: string }[];
  placeholder?: string;
}

export function SelectField({ label, error, hint, wrapperClassName, required, options, placeholder, id, ...rest }: SelectProps) {
  const selectId = id || `f-${label.replace(/\W+/g, '-').toLowerCase()}`;
  return (
    <Field label={label} error={error} hint={hint} required={required} className={wrapperClassName} htmlFor={selectId}>
      <select id={selectId} className={control(error)} aria-invalid={!!error} {...rest}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function TextAreaField({ label, error, hint, wrapperClassName, required, id, rows = 3, ...rest }: BaseProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const areaId = id || `f-${label.replace(/\W+/g, '-').toLowerCase()}`;
  return (
    <Field label={label} error={error} hint={hint} required={required} className={wrapperClassName} htmlFor={areaId}>
      <textarea id={areaId} rows={rows} className={control(error)} aria-invalid={!!error} {...rest} />
    </Field>
  );
}

/** Compact select for filter bars (no label). */
export function FilterSelect({ value, onChange, options, placeholder, className }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; placeholder: string; className?: string }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={placeholder}
      className={clsx('rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200', className)}
    >
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function FilterDate({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className="flex items-center gap-2 text-sm text-slate-500">
      <span className="whitespace-nowrap">{label}</span>
      <input type="date" value={value} onChange={(e) => onChange(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200" />
    </label>
  );
}
