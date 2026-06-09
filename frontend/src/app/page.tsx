import { Navigate } from 'react-router';

export default function Home() {
  // [2026-05-17] engineer@sistem.id
  // CHANGE  : Redirect root path '/' to '/login'.
  // REASON  : Ensures unauthenticated users land on the login page immediately. Authenticated users will be redirected to '/dashboard' by AuthGuard on login.
  // IMPACT  : Root landing page routing.
  // REF     : none
  return <Navigate to='/login' replace />;}
