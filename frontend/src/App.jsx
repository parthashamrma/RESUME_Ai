import React, { useState, useRef } from 'react';
import { BrowserRouter, Routes, Route, useNavigate, Navigate } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import { ShieldCheck, ArrowRight, ArrowLeft, AlertCircle } from 'lucide-react';
import LandingPage from './components/LandingPage';
import Header from './components/Header';
import AnalyzerSection from './components/AnalyzerSection';
import ResultsDashboard from './components/ResultsDashboard';
import ProtectedRoute from './components/ProtectedRoute';
import ErrorBoundary from './components/ErrorBoundary';
import InfoModal from './components/InfoModal';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { useToast } from './context/useToast';
import { api } from './services/api';

// Pages
import Login from './pages/Login';
import Signup from './pages/Signup';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Dashboard from './pages/Dashboard';
import MyResumes from './pages/MyResumes';

function AnalyzerView() {
  const navigate = useNavigate();
  const toast = useToast();
  const [mode, setMode] = useState('single');
  const [currentFile, setCurrentFile] = useState(null);
  const [currentJD, setCurrentJD] = useState('');
  const [result, setResult] = useState(null);
  const [compareResult, setCompareResult] = useState(null);
  const [analysisRunKey, setAnalysisRunKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoTopic, setInfoTopic] = useState(null);
  const abortControllerRef = useRef(null);

  const handleAnalyze = async ({ file, jobDescription }) => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setError('');
    setCurrentFile(file);
    setCurrentJD(jobDescription);
    setCompareResult(null);

    if (window.innerWidth < 1024) {
      document.getElementById('results-view')?.scrollIntoView({ behavior: 'smooth' });
    }

    try {
      const data = await api.analyzeResume({
        file,
        jobDescription,
        signal: controller.signal,
      });
      setResult(data);
      setAnalysisRunKey((k) => k + 1);
      toast.success(`Analysis complete: ${data.ats_score}% ATS match`);
    } catch (requestError) {
      if (requestError?.code === 'REQUEST_CANCELLED') return;
      console.error('Analysis Error:', requestError);
      const msg =
        requestError.error ||
        requestError.detail ||
        'Analysis failed. Please ensure the backend is running and try again.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleCompare = async ({ fileA, fileB, jobDescription }) => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setError('');
    setCurrentFile(fileA);
    setCurrentJD(jobDescription);
    setResult(null);

    if (window.innerWidth < 1024) {
      document.getElementById('results-view')?.scrollIntoView({ behavior: 'smooth' });
    }

    try {
      const data = await api.compareResumes({
        fileA,
        fileB,
        jobDescription,
        signal: controller.signal,
      });
      setCompareResult(data);
      setAnalysisRunKey((k) => k + 1);
      toast.success('Comparison complete!');
    } catch (requestError) {
      if (requestError?.code === 'REQUEST_CANCELLED') return;
      console.error('Compare Error:', requestError);
      const msg =
        requestError.error ||
        requestError.detail ||
        'Comparison failed. Please ensure the backend is running and try again.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleBackToLanding = () => {
    navigate('/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary selection:bg-indigo/10 selection:text-indigo">
      <Header onBack={handleBackToLanding} showBackButton={true} />

      <main className="pt-24 pb-20 px-6 max-w-7xl mx-auto flex flex-col gap-12">
        <Motion.button
          type="button"
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          onClick={handleBackToLanding}
          className="flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-indigo transition-colors w-fit"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </Motion.button>

        <section className="text-center max-w-3xl mx-auto flex flex-col items-center gap-5 py-4">
          <Motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-4xl md:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.1]"
          >
            Analyze your <span className="text-indigo">resume</span>
          </Motion.h1>

          <Motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="text-lg md:text-xl font-medium text-slate-500 leading-relaxed max-w-2xl"
          >
            Upload your resume (PDF or DOCX) and paste the target job description for ATS scoring, keyword alignment, bullet rewrites, and cover letters.
          </Motion.p>

          <Motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="flex items-center gap-4 text-xs font-bold text-slate-400 uppercase tracking-widest"
          >
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-green-500" />
              Private &amp; Encrypted
            </span>
            <div className="w-1 h-1 rounded-full bg-slate-300" />
            <span>AI-Powered Insights</span>
          </Motion.div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 flex flex-col gap-6 h-full">
            <AnalyzerSection
              onAnalyze={handleAnalyze}
              onCompare={handleCompare}
              isLoading={loading}
              mode={mode}
              onModeChange={(nextMode) => {
                setMode(nextMode);
                setError('');
              }}
            />

            <AnimatePresence>
              {error && (
                <Motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="p-4 bg-red-50 border border-red-100 rounded-2xl text-red-600 text-sm font-semibold flex items-start gap-3 shadow-sm"
                >
                  <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                  <p>{error}</p>
                </Motion.div>
              )}
            </AnimatePresence>
          </div>

          <div id="results-view" className="lg:col-span-7 h-full min-h-[600px] lg:sticky lg:top-28">
            <ResultsDashboard
              key={analysisRunKey}
              result={result}
              compareResult={compareResult}
              isLoading={loading}
              file={currentFile}
              jobDescription={currentJD}
            />
          </div>
        </div>

        <div className="fixed top-0 right-0 -z-10 w-[600px] h-[600px] bg-indigo/[0.03] rounded-full blur-[100px] -mr-40 -mt-40 pointer-events-none" />
        <div className="fixed bottom-0 left-0 -z-10 w-[500px] h-[500px] bg-indigo/[0.02] rounded-full blur-[80px] -ml-40 -mb-40 pointer-events-none" />
      </main>

      <footer className="py-10 border-t border-gray-100 mt-10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400 uppercase tracking-widest">
            <span>© 2026 AI Resume Analyzer</span>
            <div className="w-1 h-1 rounded-full bg-slate-300" />
            <span>Built with Precision</span>
          </div>
          <div className="flex items-center gap-8">
            <button
              type="button"
              onClick={handleBackToLanding}
              className="text-xs font-bold text-slate-400 uppercase tracking-widest hover:text-indigo transition-colors"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => setInfoTopic('privacy')}
              className="text-xs font-bold text-slate-400 uppercase tracking-widest hover:text-indigo transition-colors"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setInfoTopic('contact')}
              className="text-xs font-bold text-slate-400 uppercase tracking-widest hover:text-indigo transition-colors flex items-center gap-1.5 group"
            >
              Support
              <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </div>
      </footer>

      <InfoModal topic={infoTopic} onClose={() => setInfoTopic(null)} />
    </div>
  );
}

function LandingWrapper() {
  const navigate = useNavigate();
  return <LandingPage onStartAnalyzing={() => navigate('/analyzer')} />;
}

function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <BrowserRouter>
          <AuthProvider>
            <Routes>
              <Route path="/" element={<LandingWrapper />} />
              <Route path="/analyzer" element={<AnalyzerView />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />

              {/* Protected Routes */}
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <Dashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/my-resumes"
                element={
                  <ProtectedRoute>
                    <MyResumes />
                  </ProtectedRoute>
                }
              />

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AuthProvider>
        </BrowserRouter>
      </ToastProvider>
    </ErrorBoundary>
  );
}

export default App;
