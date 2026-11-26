import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
import {
  Target,
  Lock,
  ArrowRight,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import {
  extractUrlAuthError,
  extractZodFieldErrors,
  getPasswordStrength,
  resetPasswordSchema,
} from '../utils/validators';

const ResetPassword = () => {
  const { user, loading: authLoading, updatePassword } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const callbackError = extractUrlAuthError(location);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!isSuccess) return;
    const timer = setTimeout(() => {
      navigate('/dashboard');
    }, 2200);
    return () => clearTimeout(timer);
  }, [isSuccess, navigate]);

  const strength = getPasswordStrength(password);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});

    const validation = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!validation.success) {
      setFieldErrors(extractZodFieldErrors(validation.error));
      return;
    }

    try {
      setIsLoading(true);
      await updatePassword(password);
      setIsSuccess(true);
    } catch (err) {
      setError(err.message || 'Failed to update your password. Your recovery link may have expired.');
    } finally {
      setIsLoading(false);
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
            Create new password
          </h2>
          <p className="text-sm font-medium text-slate-500 mt-2">
            Enter your new secure password below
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
          {authLoading ? (
            <div className="py-8 flex flex-col items-center gap-3 text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-indigo" />
              <p className="text-xs font-semibold">Verifying recovery session...</p>
            </div>
          ) : !user && !isSuccess ? (
            <div className="text-center py-4 space-y-4">
              <div className="w-12 h-12 bg-amber-50 rounded-2xl flex items-center justify-center text-amber-600 mx-auto">
                <AlertCircle className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">Recovery link required</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {callbackError ||
                  'This password reset link is invalid or has expired. Please request a fresh recovery email.'}
              </p>
              <Link
                to="/forgot-password"
                className="inline-flex items-center justify-center gap-2 w-full py-3 px-4 bg-indigo text-white font-semibold text-sm rounded-xl shadow-lg shadow-indigo/25 hover:bg-indigo-600 transition-all"
              >
                Request New Reset Link
              </Link>
            </div>
          ) : isSuccess ? (
            <div className="text-center py-4 space-y-4">
              <div className="w-12 h-12 bg-green-50 rounded-2xl flex items-center justify-center text-green-600 mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">Password updated!</h3>
              <p className="text-sm text-slate-600">
                Your password has been changed successfully. Redirecting you to your dashboard...
              </p>
            </div>
          ) : (
            <>
              {error && (
                <div className="mb-6 p-4 bg-red-50 border border-red-100 rounded-2xl text-red-600 text-sm font-semibold flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                  <p>{error}</p>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                    New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 8 chars with letter & number"
                      autoComplete="new-password"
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
                  {password && (
                    <div className="mt-2 space-y-1">
                      <div className="grid grid-cols-4 gap-1.5">
                        {[1, 2, 3, 4].map((step) => (
                          <div
                            key={step}
                            className={`h-1.5 rounded-full transition-colors ${
                              strength.score >= step ? strength.color : 'bg-slate-200'
                            }`}
                          />
                        ))}
                      </div>
                      <p className={`text-[11px] font-semibold ${strength.textColor}`}>
                        Strength: {strength.label}
                      </p>
                    </div>
                  )}
                  {fieldErrors.password && (
                    <p className="text-xs text-red-500 mt-1.5 font-medium">{fieldErrors.password}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat your new password"
                      autoComplete="new-password"
                      className={`w-full bg-slate-50/50 border rounded-xl pl-11 pr-11 py-3 text-sm focus:outline-none focus:ring-2 transition-all ${
                        fieldErrors.confirmPassword
                          ? 'border-red-300 focus:ring-red-100 focus:border-red-500'
                          : 'border-gray-200 focus:ring-indigo/10 focus:border-indigo'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.confirmPassword && (
                    <p className="text-xs text-red-500 mt-1.5 font-medium">
                      {fieldErrors.confirmPassword}
                    </p>
                  )}
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-indigo text-white font-semibold text-sm rounded-xl shadow-lg shadow-indigo/25 hover:bg-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo/50 transition-all disabled:opacity-60"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Updating password...
                      </>
                    ) : (
                      <>
                        Save New Password
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </Motion.div>
    </div>
  );
};

export default ResetPassword;
