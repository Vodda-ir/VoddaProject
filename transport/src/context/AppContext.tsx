import React from 'react';
import { AuthProvider, useAuthState } from './AuthContext';
import { LanguageProvider, useLanguage } from './LanguageContext';
import { NavigationProvider, useNavigationState } from './NavigationContext';
import { WorkspaceProvider, useWorkspaceState } from './WorkspaceContext';

export function AppProvider({ children }: { children: React.ReactNode }) {
  return (
    <LanguageProvider>
      <NavigationProvider>
        <AuthProvider>
          <WorkspaceProvider>{children}</WorkspaceProvider>
        </AuthProvider>
      </NavigationProvider>
    </LanguageProvider>
  );
}

export function useApp() {
  const nav = useNavigationState();
  const auth = useAuthState();
  const ws = useWorkspaceState();
  const lang = useLanguage();

  return {
    ...nav,
    ...auth,
    ...ws,
    ...lang,
  };
}

export { useAuthState, useLanguage, useNavigationState, useWorkspaceState };

