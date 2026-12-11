'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Field, describedBy } from '@/components/auth/field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { UserRole } from '@/domain/types';
import { postJson } from '@/lib/api-client';
import { staffLoginSchema, type StaffLoginValues } from '@/lib/auth-schemas';
import { roleHome } from '@/lib/redirect';

interface StaffLoginResponse {
  user: { id: string; email: string; displayName: string; role: UserRole };
}

export function StaffLoginForm() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<StaffLoginValues>({ resolver: zodResolver(staffLoginSchema), defaultValues: { email: '', password: '' } });

  async function onSubmit(values: StaffLoginValues) {
    setFormError(null);
    const result = await postJson<StaffLoginResponse>('/api/auth/staff/login', values);
    if (!result.ok) {
      setFormError(result.error.message);
      return;
    }
    router.replace(roleHome(result.data.user.role));
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      <Field id="email" label="Email" error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="username" aria-invalid={!!errors.email} aria-describedby={describedBy('email', errors.email?.message)} {...register('email')} />
      </Field>
      <Field id="password" label="Kata sandi" error={errors.password?.message}>
        <Input id="password" type="password" autoComplete="current-password" aria-invalid={!!errors.password} aria-describedby={describedBy('password', errors.password?.message)} {...register('password')} />
      </Field>
      {formError && (
        <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-ink">
          {formError}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? 'Memeriksa…' : 'Masuk'}
      </Button>
      <p className="text-sm text-muted">Akun dibuat oleh koordinator.</p>
    </form>
  );
}
