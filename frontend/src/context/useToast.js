import { createContext, useContext } from 'react';

const NOOP_TOAST = {
  toast: () => {},
  success: () => {},
  error: () => {},
  info: () => {},
  dismiss: () => {},
};

export const ToastContext = createContext(NOOP_TOAST);

export const useToast = () => {
  const ctx = useContext(ToastContext);
  return ctx || NOOP_TOAST;
};
