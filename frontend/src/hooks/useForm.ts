import { useState, type ChangeEvent } from 'react';
import { errorBody, errorMessage } from '../services/api';
import toast from 'react-hot-toast';

type Errors<T> = Partial<Record<keyof T, string>>;

/** Small controlled-form helper: values, per-field errors and `bind(name)` props for the form components. */
export function useForm<T extends Record<string, string | boolean>>(initial: T) {
  const [values, setValues] = useState<T>(initial);
  const [errors, setErrors] = useState<Errors<T>>({});
  const [submitting, setSubmitting] = useState(false);

  const bind = (key: keyof T & string) => ({
    value: values[key] as string,
    error: errors[key],
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const value = e.target.value;
      setValues((v) => ({ ...v, [key]: value }));
      if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }));
    },
  });

  /** Runs validate(); if it passes, runs submit() with spinner + toast error handling. */
  const handleSubmit = (validate: (v: T) => Errors<T>, submit: (v: T) => Promise<void>) => async (e?: { preventDefault: () => void }) => {
    e?.preventDefault();
    const found = validate(values);
    const hasErrors = Object.values(found).some(Boolean);
    setErrors(found);
    if (hasErrors) return;
    setSubmitting(true);
    try {
      await submit(values);
    } catch (err) {
      // Show server-side field errors next to the fields when possible
      const body = errorBody(err);
      if (body?.details?.length) {
        const mapped: Errors<T> = {};
        body.details.forEach((d) => {
          if (d.field in values) (mapped as Record<string, string>)[d.field] = d.message;
        });
        if (Object.keys(mapped).length) setErrors(mapped);
      }
      toast.error(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return { values, setValues, errors, setErrors, bind, submitting, handleSubmit };
}

export const required = (v: string, label: string) => (v.trim() ? undefined : `${label} is required`);
