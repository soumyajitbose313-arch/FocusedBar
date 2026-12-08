import React, { useEffect, useState } from 'react';
import { AppProviders } from './app/AppProviders';
import { RootErrorBoundary } from './app/RootErrorBoundary';
import { FocusRoomPage } from './pages/FocusRoomPage';
import { useAuth } from './features/auth/authState';
import { AccountWorkspaceProvider } from './features/account/AccountWorkspaceProvider';
import { AuthProvider } from './features/auth/AuthProvider';
import { AuthPage } from './features/auth/AuthPage';
import { OpeningTransition } from './components/ui/OpeningTransition';

const pages = { '/login': 'login', '/signup': 'signup', '/forgot-password': 'forgot', '/update-password': 'update-password', '/auth/callback': 'callback' } as const;

function WorkspaceRoom() {
  const { userId, generation } = useAuth();
  return <FocusRoomPage key={userId ? userId + ':' + generation : 'guest'} />;
}

export const App: React.FC = () => {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const updatePath = () => setPath(window.location.pathname);
    window.addEventListener('popstate', updatePath);
    return () => window.removeEventListener('popstate', updatePath);
  }, []);
  const authPage = pages[path as keyof typeof pages];
  return (
    <RootErrorBoundary>
      <AuthProvider>
        <AccountWorkspaceProvider>
          <AppProviders>
            <OpeningTransition>
              {authPage ? <AuthPage key={authPage} page={authPage} /> : <WorkspaceRoom />}
            </OpeningTransition>
          </AppProviders>
        </AccountWorkspaceProvider>
      </AuthProvider>
    </RootErrorBoundary>
  );
};
export default App;
