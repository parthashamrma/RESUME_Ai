import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { Loader2 } from 'lucide-react';

const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-bg-primary flex flex-col items-center justify-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-indigo/10 flex items-center justify-center text-indigo">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
        <p className="text-sm font-semibold text-slate-500 animate-pulse">
          Verifying security session...
        </p>
      </div>
    );
  }

  if (!user) {
    // Preserve auth error query/hash parameters (e.g. expired confirmation link) when redirecting to login
    const hasAuthCallbackError =
      location.search.includes('error') || location.hash.includes('error');
    const loginTarget = hasAuthCallbackError
      ? `/login${location.search}${location.hash}`
      : '/login';
    return <Navigate to={loginTarget} state={{ from: location }} replace />;
  }

  return children;
};

export default ProtectedRoute;
