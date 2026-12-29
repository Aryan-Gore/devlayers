import { useContext } from 'react';
import { AuthContext } from '../context/AuthContext';

/** { status, user, isLoading, isAuthenticated, apiAvailable, login, logout, logoutEverywhere, refreshUser } */
export default function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}
