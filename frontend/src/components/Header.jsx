import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Target,
  ArrowLeft,
  Sparkles,
  LogOut,
  LayoutDashboard,
  FileText,
  Menu,
  X,
} from 'lucide-react';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/useAuth';
import { useToast } from '../context/useToast';

const Header = ({ onBack, showBackButton = false }) => {
  const { user, signOut } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSignOut = async () => {
    setMobileMenuOpen(false);
    // Leave protected routes before clearing auth state so ProtectedRoute does not redirect back to /login
    navigate('/', { replace: true });
    try {
      await signOut();
      toast.success('Signed out successfully.');
    } catch (err) {
      toast.error(err?.message || 'Could not sign out. Please try again.');
    }
  };

  const isActive = (path) => location.pathname === path;

  return (
    <Motion.header
      className="fixed top-0 left-0 right-0 z-50 bg-white/90 backdrop-blur-xl border-b border-gray-100/50 px-6 py-4"
      initial={{ y: -100, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        <div className="flex items-center gap-3">
          {showBackButton && onBack ? (
            <Motion.button
              type="button"
              onClick={onBack}
              className="mr-2 p-2 text-slate-500 hover:text-indigo hover:bg-indigo-50 rounded-xl transition-all"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              title="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </Motion.button>
          ) : null}

          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo to-purple-600 flex items-center justify-center text-white shadow-lg shadow-indigo/25 group-hover:scale-105 transition-transform">
              <Target className="w-5 h-5 stroke-[2.5px]" />
            </div>
            <div className="flex flex-col">
              <h1 className="text-sm font-bold tracking-tight text-slate-900 leading-none">
                Resume<span className="text-indigo">AI</span>
              </h1>
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mt-0.5 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-amber-400" />
                AI-Powered ATS Scorer
              </p>
            </div>
          </Link>
        </div>

        {/* Desktop Nav */}
        <nav className="flex items-center gap-2 sm:gap-3">
          {user ? (
            <>
              <Link
                to="/dashboard"
                className={`hidden sm:flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all ${
                  isActive('/dashboard')
                    ? 'text-indigo bg-indigo-50'
                    : 'text-slate-600 hover:text-indigo hover:bg-indigo-50'
                }`}
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                Dashboard
              </Link>

              <Link
                to="/my-resumes"
                className={`hidden sm:flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all ${
                  isActive('/my-resumes')
                    ? 'text-indigo bg-indigo-50'
                    : 'text-slate-600 hover:text-indigo hover:bg-indigo-50'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                My Resumes
              </Link>

              <Link
                to="/analyzer"
                className={`hidden sm:flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all ${
                  isActive('/analyzer')
                    ? 'text-white bg-indigo shadow-md shadow-indigo/20'
                    : 'text-indigo bg-indigo-50 hover:bg-indigo-100'
                }`}
              >
                Analyze
              </Link>

              <div className="h-4 w-[1px] bg-gray-200 mx-1 hidden sm:block" />

              <div className="hidden sm:flex items-center gap-2">
                <span
                  className="hidden md:inline text-xs font-semibold text-slate-700 max-w-[140px] truncate"
                  title={user.email}
                >
                  {user.email?.split('@')[0]}
                </span>

                <button
                  type="button"
                  onClick={handleSignOut}
                  className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                  title="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <div className="hidden sm:flex items-center gap-3">
              <Link
                to="/analyzer"
                className={`px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors ${
                  isActive('/analyzer')
                    ? 'text-indigo bg-indigo-50'
                    : 'text-slate-600 hover:text-indigo'
                }`}
              >
                Analyzer
              </Link>
              <Link
                to="/login"
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-indigo transition-colors"
              >
                Sign In
              </Link>

              <Link
                to="/signup"
                className="px-4 py-2 bg-indigo text-white text-xs font-semibold rounded-full shadow-md shadow-indigo/25 hover:bg-indigo-600 transition-all"
              >
                Get Started
              </Link>
            </div>
          )}

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="sm:hidden p-2 text-slate-600 hover:text-indigo hover:bg-indigo-50 rounded-xl transition-colors"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </nav>
      </div>

      {/* Mobile Dropdown Navigation */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <Motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="sm:hidden overflow-hidden border-t border-gray-100 mt-3 pt-3"
          >
            <div className="flex flex-col gap-1.5">
              {user ? (
                <>
                  <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 truncate">
                    Signed in as {user.email}
                  </div>
                  <Link
                    to="/dashboard"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo rounded-xl"
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    Dashboard
                  </Link>
                  <Link
                    to="/my-resumes"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo rounded-xl"
                  >
                    <FileText className="w-4 h-4" />
                    My Resumes
                  </Link>
                  <Link
                    to="/analyzer"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2.5 text-xs font-semibold text-indigo bg-indigo-50 rounded-xl"
                  >
                    <Sparkles className="w-4 h-4" />
                    Analyze Resume
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="flex items-center gap-2 px-3 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-xl text-left"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/analyzer"
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo rounded-xl"
                  >
                    Analyze Resume
                  </Link>
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo rounded-xl"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/signup"
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-3 py-2.5 text-xs font-semibold text-white bg-indigo rounded-xl text-center"
                  >
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </Motion.div>
        )}
      </AnimatePresence>
    </Motion.header>
  );
};

export default Header;
