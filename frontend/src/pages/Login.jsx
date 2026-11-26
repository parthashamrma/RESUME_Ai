import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
import {
  Target,
  Mail,
  Lock,
  ArrowRight,
  Loader2,
  AlertCircle,
  Eye,
  EyeOff,
  Send,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useToast } from '../context/useToast';
import { extractUrlAuthError, extractZodFieldErrors, loginSchema } from '../utils/validators';

const Login = () => {
  const {
    user,
    googleAuthEnabled,
    signInWithPassword,
    signInWithGoogle,
    resendVerificationEmail,
  } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const fromState = location.state?.from;
  const candidateFrom = fromState
    ? `${fromState.pathname || '/dashboard'}${fromState.search || ''}`
    : '/dashboard';
  const from = candidateFrom.startsWith('/') ? candidateFrom : '/dashboard';

  const urlError = extractUrlAuthError(location);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [authError, setAuthError] = useState(urlError);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  if (user) {
    return <Navigate to={from} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setAuthError('');
    setNeedsConfirmation(false);

    const validation = loginSchema.safeParse({ email, password });
    if (!validation.success) {
      setFieldErrors(extractZodFieldErrors(validation.error));
      return;
    }

    try {
      setIsLoading(true);
      await signInWithPassword(email, password);
      toast.success('Signed in successfully!');
      navigate(from, { replace: true });
    } catch (err) {
      const msg = err.message || '';
      if (msg.toLowerCase().includes('email not confirmed')) {
        setNeedsConfirmation(true);
        setAuthError(
          'Please verify your email address before logging in. Check your inbox for the confirmation link.'
        );
      } else if (msg.toLowerCase().includes('invalid login credentials')) {
        setAuthError(
          'Invalid email or password. If you recently signed up, verify your email confirmation link first.'
        );
      } else {
        setAuthError(msg || 'Invalid email or password.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!email.trim() || isResending) return;
    try {
      setIsResending(true);
      await resendVerificationEmail(email);
      toast.success(`Verification email re-sent to ${email.trim()}`);
    } catch (err) {
      toast.error(err.message || 'Could not resend verification email.');
    } finally {
      setIsResending(false);
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      setIsGoogleLoading(true);
      setAuthError('');
      await signInWithGoogle();
    } catch (err) {
      const msg = err.message || '';
      if (msg.includes('provider is not enabled')) {
        setAuthError(
          'Google OAuth is not enabled yet in Supabase (Authentication -> Providers -> Google). Please sign in using Email & Password below.'
        );
      } else {
        setAuthError(msg || 'Failed to authenticate with Google.');
      }
      setIsGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg-primary flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-gradient-to-b from-indigo-50/80 to-transparent rounded-full blur-3xl pointer-events-none" />

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <Link to="/" className="flex items-center justify-center gap-2.5 mb-8 group">
          <div className="w-10 h-10 rounded-xl bg-indigo flex items-center justify-center text-white shadow-lg shadow-indigo/25 group-hover:scale-105 transition-transform">
            <Target className="w-5 h-5 stroke-[2.5px]" />
          </div>
          <span className="text-xl font-bold tracking-tight text-slate-900">
            Resume<span className="text-indigo">AI</span>
          </span>
        </Link>

        <Motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-8"
        >
          <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">
            Welcome back
          </h2>
          <p className="text-sm font-medium text-slate-500 mt-2">
            Sign in to access your saved resumes, scores, and past analyses
          </p>
        </Motion.div>
      </div>

      <Motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="sm:mx-auto sm:w-full sm:max-w-md relative z-10 px-4 sm:px-0"
      >
        <div className="bg-white py-8 px-6 sm:px-10 shadow-sm border border-gray-200/60 rounded-3xl">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isGoogleLoading || isLoading}
            className={`w-full flex items-center justify-center gap-3 px-4 py-3 border border-gray-200 rounded-xl font-semibold text-sm bg-white transition-all disabled:opacity-60 ${
              googleAuthEnabled
                ? 'text-slate-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-indigo/20'
                : 'text-slate-400 hover:bg-slate-50'
            }`}
          >
            {isGoogleLoading ? (
              <Loader2 className="w-5 h-5 animate-spin text-indigo" />
            ) : (
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
            )}
            <span>Continue with Google</span>
            {!googleAuthEnabled && (
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 bg-slate-100 text-slate-500 rounded-md">
                Not Enabled
              </span>
            )}
          </button>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-gray-100" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-3 text-slate-400 font-bold tracking-wider">
                Or with email
              </span>
            </div>
          </div>

          {authError && (
            <div className="mb-6 p-4 bg-red-50 border border-red-100 rounded-2xl text-red-600 text-sm font-semibold space-y-2.5">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                <p>{authError}</p>
              </div>
              {needsConfirmation && email.trim() && (
                <button
                  type="button"
                  onClick={handleResendConfirmation}
                  disabled={isResending}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo hover:text-indigo-700 bg-white border border-indigo-200 px-3 py-1.5 rounded-xl transition-colors"
                >
                  {isResending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  Resend verification email
                </button>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className={`w-full bg-slate-50/50 border rounded-xl pl-11 pr-4 py-3 text-sm focus:outline-none focus:ring-2 transition-all ${
                    fieldErrors.email
                      ? 'border-red-300 focus:ring-red-100 focus:border-red-500'
                      : 'border-gray-200 focus:ring-indigo/10 focus:border-indigo'
                  }`}
                />
              </div>
              {fieldErrors.email && (
                <p className="text-xs text-red-500 mt-1.5 font-medium">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-semibold text-indigo hover:text-indigo-700 transition-colors"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className={`w-full bg-slate-50/50 border rounded-xl pl-11 pr-11 py-3 text-sm focus:outline-none focus:ring-2 transition-all ${
                    fieldErrors.password
                      ? 'border-red-300 focus:ring-red-100 focus:border-red-500'
                      : 'border-gray-200 focus:ring-indigo/10 focus:border-indigo'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="text-xs text-red-500 mt-1.5 font-medium">{fieldErrors.password}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading || isGoogleLoading}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-indigo text-white font-semibold text-sm rounded-xl shadow-lg shadow-indigo/25 hover:bg-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo/50 transition-all disabled:opacity-60"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  Sign In
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 text-center text-xs text-slate-500 font-medium">
            Don&apos;t have an account yet?{' '}
            <Link to="/signup" className="font-semibold text-indigo hover:underline">
              Create an account
            </Link>
          </div>
        </div>
      </Motion.div>
    </div>
  );
};

export default Login;
