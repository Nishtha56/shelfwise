import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { z } from 'zod';
import * as auth from '../../api/auth.js';
import { Field, FormError } from '../../components/ui.jsx';
import { applyServerErrors } from '../../utils/format.js';

// Loaded separately: the 3D library is large and only these pages use it.
const ShelfScene = lazy(() => import('./ShelfScene.jsx'));

const email = z.string().trim().pipe(z.email('Enter a valid email'));
const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your email or username'),
  password: z.string().min(1, 'Enter your password'),
});
const registerSchema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(60),
  shopName: z.string().trim().min(1, 'Enter your shop name').max(80),
  email,
  password: z.string().min(8, 'Use at least 8 characters').max(72),
});

export default function AuthPage({ mode }) {
  const isRegister = mode === 'register';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(isRegister ? registerSchema : loginSchema) });

  const onSubmit = async (values) => {
    try {
      const user = await (isRegister ? auth.register(values) : auth.login(values));
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
      queryClient.setQueryData(['me'], user);
      navigate('/', { replace: true });
    } catch (error) {
      applyServerErrors(error, setError);
    }
  };

  return (
    <main className="relative grid min-h-screen place-items-center bg-linear-to-br from-emerald-950 via-emerald-800 to-teal-600 p-4">
      <Suspense fallback={null}>
        <ShelfScene />
      </Suspense>
      <div className="relative w-full max-w-sm rounded-2xl bg-white/90 p-5 shadow-xl backdrop-blur-md">
        <p className="mb-6 text-center text-slate-600">
          <span
            aria-hidden="true"
            className="mx-auto mb-2 grid size-12 place-items-center rounded-xl bg-linear-to-br from-emerald-700 to-teal-700 text-2xl font-bold text-white"
          >
            S
          </span>
          Stock, expiry and billing for your shop
        </p>
        <h1 className="title mb-4 text-center">{isRegister ? 'Create your account' : 'Log in to ShelfWise'}</h1>
        <form className="card space-y-3" onSubmit={handleSubmit(onSubmit)} noValidate>
          <FormError error={errors.root} />
          {isRegister && (
            <>
              <Field label="Your name" error={errors.name}>
                <input className="input" autoComplete="name" {...register('name')} />
              </Field>
              <Field label="Shop name" error={errors.shopName}>
                <input className="input" {...register('shopName')} />
              </Field>
            </>
          )}
          {isRegister ? (
            <Field label="Email" error={errors.email}>
              <input className="input" type="email" autoComplete="email" {...register('email')} />
            </Field>
          ) : (
            <Field label="Email or username" error={errors.identifier}>
              <input
                className="input"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                {...register('identifier')}
              />
            </Field>
          )}
          <Field label="Password" error={errors.password}>
            <input
              className="input"
              type="password"
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              {...register('password')}
            />
          </Field>
          <button type="submit" className="btn w-full" disabled={isSubmitting}>
            {isRegister ? 'Register' : 'Log in'}
          </button>
        </form>
        <p className="mt-3 text-center font-medium text-emerald-900">
          <Link className="underline" to={isRegister ? '/login' : '/register'}>
            {isRegister ? 'I already have an account' : 'Create an account'}
          </Link>
        </p>
      </div>
    </main>
  );
}
