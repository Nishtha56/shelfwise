import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, KeyRound, UserRound } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useOutletContext } from 'react-router';
import { z } from 'zod';
import * as profile from '../../api/profile.js';
import { Avatar } from '../../components/Avatar.jsx';
import { Field, FormError } from '../../components/ui.jsx';
import { applyServerErrors } from '../../utils/format.js';

const detailsSchema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(60),
  shopName: z.string().trim().min(1, 'Enter your shop name').max(80),
  username: z
    .string()
    .trim()
    .regex(/^([a-z0-9][a-z0-9._]{2,29})?$/i, 'Use 3 to 30 letters, numbers, dots or underscores'),
  email: z.string().trim().pipe(z.email('Enter a valid email')),
  phone: z.string().refine((s) => /^(\+?\d{10,15})?$/.test(s.replace(/[\s()-]/g, '')), 'Enter a phone number of 10 to 15 digits'),
  gstNumber: z
    .string()
    .trim()
    .regex(/^(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])?$/i, 'Enter a valid 15-character GST number'),
  currentPassword: z.string(),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z.string().min(8, 'Use at least 8 characters').max(72),
    repeatPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.repeatPassword, { path: ['repeatPassword'], message: 'The passwords do not match' });

// Crops to a square and shrinks, so any photo becomes a small file.
async function toSquare(file, size = 256) {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size, size);
  context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.85);
}

const Saved = ({ children }) => (
  <p role="status" className="text-sm font-medium text-emerald-800">
    {children}
  </p>
);

function Banner({ user, onUser }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = async (action) => {
    setBusy(true);
    setError(null);
    try {
      onUser(await action());
    } catch (err) {
      setError(err.status === undefined ? 'That file could not be read. Choose a JPG, PNG or WebP picture.' : err.message);
    }
    setBusy(false);
  };
  const onFile = (e) => {
    const [file] = e.target.files;
    e.target.value = '';
    if (file) run(async () => profile.setPicture(await toSquare(file)));
  };

  return (
    <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-emerald-950 via-emerald-800 to-teal-700 p-6 text-white shadow-lg">
      <div aria-hidden="true" className="absolute -top-24 right-0 size-72 rounded-full bg-cyan-300/20 blur-3xl" />
      <div className="relative flex flex-wrap items-center gap-5">
        <Avatar user={user} className="size-24 text-3xl" />
        <div className="mr-auto min-w-0">
          <h1 className="title break-words">{user.name}</h1>
          <p className="break-words text-emerald-100">{user.shopName}</p>
          {user.username && <p className="text-sm text-emerald-100 normal-case">@{user.username}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="btn-plain border-transparent text-slate-900 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-white">
            <Camera aria-hidden="true" className="size-4" />
            {busy ? 'Saving…' : user.picture ? 'Change picture' : 'Add picture'}
            <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={onFile} />
          </label>
          {user.picture && (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(profile.removePicture)}
              className="cursor-pointer rounded-lg border border-white/40 px-4 py-2 font-medium hover:bg-white/10"
            >
              Remove picture
            </button>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="relative mt-4 rounded-lg bg-red-50 p-2 text-red-800">
          {error}
        </p>
      )}
    </section>
  );
}

const toForm = (u) => ({
  name: u.name,
  shopName: u.shopName,
  username: u.username ?? '',
  email: u.email,
  phone: u.phone ?? '',
  gstNumber: u.gstNumber ?? '',
  currentPassword: '',
});

function DetailsForm({ user, onUser }) {
  const [saved, setSaved] = useState(false);
  const { register, handleSubmit, setError, reset, watch, formState } = useForm({
    resolver: zodResolver(detailsSchema),
    defaultValues: toForm(user),
  });
  const { errors, isSubmitting, isDirty } = formState;
  const emailChanged = watch('email').trim().toLowerCase() !== user.email;

  const onSubmit = async ({ currentPassword, ...values }) => {
    setSaved(false);
    try {
      const next = await profile.updateProfile({ ...values, currentPassword: emailChanged ? currentPassword : undefined });
      onUser(next);
      reset(toForm(next));
      setSaved(true);
    } catch (error) {
      applyServerErrors(error, setError);
    }
  };
  const input = (name, label, props) => (
    <Field label={label} error={errors[name]}>
      <input className="input" {...props} {...register(name)} />
    </Field>
  );

  return (
    <form className="card space-y-4 p-6" onSubmit={handleSubmit(onSubmit)} noValidate>
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <UserRound aria-hidden="true" className="size-5 text-emerald-700" />
        Your details
      </h2>
      <FormError error={errors.root} />
      <div className="grid gap-4 sm:grid-cols-2">
        {input('name', 'Name', { autoComplete: 'name' })}
        {input('username', 'Username', { autoCapitalize: 'none', spellCheck: false, autoComplete: 'off' })}
        {input('shopName', 'Shop name', { autoComplete: 'organization' })}
        {input('gstNumber', 'GST number', { maxLength: 15, placeholder: '22AAAAA0000A1Z5', autoComplete: 'off' })}
        {input('phone', 'Phone', { type: 'tel', autoComplete: 'tel' })}
        {input('email', 'Email', { type: 'email', autoComplete: 'email' })}
        {emailChanged &&
          input('currentPassword', 'Current password, to change email', { type: 'password', autoComplete: 'current-password' })}
      </div>
      <p className="text-sm text-slate-600">You can log in with your email or your username.</p>
      <div className="flex items-center gap-3">
        <button type="submit" className="btn" disabled={isSubmitting || !isDirty}>
          Save details
        </button>
        <Saved>{saved && !isDirty && 'Details saved'}</Saved>
      </div>
    </form>
  );
}

function PasswordForm() {
  const [saved, setSaved] = useState(false);
  const { register, handleSubmit, setError, reset, formState } = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', repeatPassword: '' },
  });
  const { errors, isSubmitting } = formState;

  const onSubmit = async ({ currentPassword, newPassword }) => {
    setSaved(false);
    try {
      await profile.changePassword({ currentPassword, newPassword });
      reset();
      setSaved(true);
    } catch (error) {
      applyServerErrors(error, setError);
    }
  };
  const input = (name, label, autoComplete) => (
    <Field label={label} error={errors[name]}>
      <input className="input" type="password" autoComplete={autoComplete} {...register(name)} />
    </Field>
  );

  return (
    <form className="card space-y-4 p-6" onSubmit={handleSubmit(onSubmit)} noValidate>
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <KeyRound aria-hidden="true" className="size-5 text-emerald-700" />
        Reset password
      </h2>
      <FormError error={errors.root} />
      {input('currentPassword', 'Current password', 'current-password')}
      {input('newPassword', 'New password', 'new-password')}
      {input('repeatPassword', 'Repeat new password', 'new-password')}
      <p className="text-sm text-slate-600">Your other devices will be logged out.</p>
      <button type="submit" className="btn" disabled={isSubmitting}>
        Change password
      </button>
      <Saved>{saved && 'Password changed'}</Saved>
    </form>
  );
}

export default function ProfilePage() {
  const { user } = useOutletContext();
  const queryClient = useQueryClient();
  const onUser = (next) => queryClient.setQueryData(['me'], next);

  return (
    <div className="space-y-4">
      <Banner user={user} onUser={onUser} />
      <div className="grid items-start gap-4 xl:grid-cols-[1fr_22rem]">
        <DetailsForm user={user} onUser={onUser} />
        <PasswordForm />
      </div>
    </div>
  );
}
