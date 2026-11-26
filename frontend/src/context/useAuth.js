import { createContext, useContext } from 'react';

export const AuthContext = createContext({
  user: null,
  session: null,
  loading: true,
  isGuest: true,
  isPasswordRecovery: false,
  googleAuthEnabled: true,
  signInWithPassword: async () => {},
  signUp: async () => {},
  resendVerificationEmail: async () => {},
  signInWithGoogle: async () => {},
  resetPasswordForEmail: async () => {},
  updatePassword: async () => {},
  signOut: async () => {},
  deleteAccount: async () => {},
});

export const useAuth = () => useContext(AuthContext);
