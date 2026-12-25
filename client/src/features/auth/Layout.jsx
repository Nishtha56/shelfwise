import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate } from 'react-router';
import { getMe, logout } from '../../api/auth.js';
import { ConfirmDialog, ErrorState, Loading } from '../../components/ui.jsx';
import Shell from './Shell.jsx';

// The guard for every page that needs a login.
export default function Layout() {
  const queryClient = useQueryClient();
  const [logoutFailed, setLogoutFailed] = useState(false);
  const me = useQuery({ queryKey: ['me'], queryFn: getMe, staleTime: 60_000 });

  if (me.isPending) return <Loading />;
  // Keep the page on a failed background refetch. `null` means logged out, so test for undefined.
  if (me.data === undefined) return <ErrorState error={me.error} onRetry={me.refetch} />;
  if (!me.data) return <Navigate to="/login" replace />;

  const signOut = async () => {
    await logout();
    sessionStorage.removeItem(`cart:${me.data.id}`);
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
    queryClient.setQueryData(['me'], null);
  };

  return (
    <>
      <Shell key={me.data.id} user={me.data} onSignOut={() => signOut().catch(() => setLogoutFailed(true))} />
      {logoutFailed && (
        <ConfirmDialog
          title="Could not log out"
          confirmLabel="Try again"
          busyLabel="Logging out…"
          onConfirm={signOut}
          onClose={() => setLogoutFailed(false)}
        >
          You are still logged in. Check your internet connection.
        </ConfirmDialog>
      )}
    </>
  );
}
