import { useEffect, type ReactNode } from 'react';

export default function PrivateRoute({ children }: { children: ReactNode }) {
  const token = window.localStorage.getItem('token');

  useEffect(() => {
    if (!token) {
      window.location.replace('/login');
    }
  }, [token]);

  return token ? children : null;
}
