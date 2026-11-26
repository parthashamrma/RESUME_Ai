import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  FileText,
  UploadCloud,
  TrendingUp,
  Award,
  Sparkles,
  ArrowRight,
  Trash2,
  Download,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  ShieldAlert,
  FolderOpen,
  Calendar,
  ExternalLink,
  Trophy,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useToast } from '../context/useToast';
import { api } from '../services/api';
import Header from '../components/Header';

const Dashboard = () => {
  const { user, deleteAccount } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [resumes, setResumes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloadingId, setDownloadingId] = useState(null);

  // Delete Account Modal State
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmationInput, setDeleteConfirmationInput] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState('');

  useEffect(() => {
    loadResumes();
  }, []);

  const loadResumes = async () => {
    try {
      setLoading(true);
      setError('');
      const data = await api.getSavedResumes();
      setResumes(data);
    } catch (err) {
      setError(err.error || 'Could not load your saved resumes.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async (resume) => {
    try {
      setDownloadingId(resume.id);
      const signedUrl = await api.getResumeDownloadUrl(resume.file_path, 300);
      if (signedUrl) {
        const link = document.createElement('a');
        link.href = signedUrl;
        link.download = resume.file_name;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        toast.success(`Downloading ${resume.file_name}`);
      } else {
        toast.error('Download link unavailable.');
      }
    } catch (err) {
      toast.error(err.error || 'Failed to generate download link.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmationInput !== 'DELETE') {
      setDeleteAccountError('Please type DELETE in all uppercase to confirm.');
      return;
    }

    try {
      setIsDeletingAccount(true);
      setDeleteAccountError('');
      await deleteAccount();
      toast.success('Account and all data permanently deleted.');
      navigate('/', { replace: true });
    } catch (err) {
      setDeleteAccountError(err.error || 'Failed to delete your account. Please try again.');
      setIsDeletingAccount(false);
    }
  };

  const totalSaved = resumes.length;
  const avgScore = totalSaved
    ? Math.round(
        resumes.reduce((acc, r) => acc + (r.analysis_result?.ats_score || 0), 0) / totalSaved
      )
    : 0;
  const bestScore = totalSaved
    ? Math.max(...resumes.map((r) => r.analysis_result?.ats_score ?? 0))
    : 0;

  const scoreHistoryData = useMemo(() => {
    if (!resumes.length) return [];
    return [...resumes]
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
      .map((r, idx) => ({
        index: idx + 1,
        label: new Date(r.created_at).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
        }),
        name: r.file_name,
        score: r.analysis_result?.ats_score ?? 0,
      }));
  }, [resumes]);

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary">
      <Header />

      <main className="pt-28 pb-20 px-6 max-w-7xl mx-auto flex flex-col gap-10">
        {/* Welcome Section */}
        <section className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-4 border-b border-gray-100">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-2.5 py-1 bg-indigo/10 text-indigo text-xs font-bold rounded-lg uppercase tracking-wider">
                User Dashboard
              </span>
              <span className="text-xs text-slate-400">•</span>
              <span className="text-xs text-slate-500 font-medium">{user?.email}</span>
            </div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900">
              Your Resume <span className="text-indigo">Workspace</span>
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Manage your private resume analyses, track score progress, and optimize compatibility
            </p>
          </div>

          <Link
            to="/analyzer"
            className="flex items-center justify-center gap-2 px-6 py-3 bg-indigo text-white font-semibold text-sm rounded-xl shadow-lg shadow-indigo/25 hover:bg-indigo-600 transition-all w-fit"
          >
            <UploadCloud className="w-4 h-4" />
            Analyze New Resume
          </Link>
        </section>

        {/* Stats Row (4 Cards including Best Score) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="bg-white border border-gray-200/60 p-6 rounded-2xl shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Saved Resumes
              </p>
              <div className="w-8 h-8 rounded-xl bg-indigo/10 text-indigo flex items-center justify-center">
                <FileText className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-slate-900">{totalSaved}</span>
              <span className="text-xs font-semibold text-slate-400">/ 10 quota</span>
            </div>
            <div className="w-full bg-slate-100 h-1.5 rounded-full mt-3 overflow-hidden">
              <div
                className="bg-indigo h-full rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, (totalSaved / 10) * 100)}%` }}
              />
            </div>
          </div>

          <div className="bg-white border border-gray-200/60 p-6 rounded-2xl shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Average ATS Score
              </p>
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Award className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-slate-900">{avgScore}%</span>
              <span className="text-xs font-semibold text-slate-500">
                {avgScore >= 75 ? 'Strong Match' : avgScore >= 50 ? 'Moderate' : 'Needs Work'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-2">Across saved analyses</p>
          </div>

          <div className="bg-white border border-gray-200/60 p-6 rounded-2xl shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Best ATS Score
              </p>
              <div className="w-8 h-8 rounded-xl bg-green-50 text-green-600 flex items-center justify-center">
                <Trophy className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-slate-900">{bestScore}%</span>
              <span className="text-xs font-semibold text-green-600">Personal Peak</span>
            </div>
            <p className="text-xs text-slate-400 mt-2">Highest match recorded</p>
          </div>

          <div className="bg-white border border-gray-200/60 p-6 rounded-2xl shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Storage &amp; Security
              </p>
              <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-4">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-green-50 text-green-700 text-xs font-bold rounded-md">
                <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />
                RLS Encrypted
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-3">
              Private bucket access scoped to your session
            </p>
          </div>
        </div>

        {/* ATS Score Progression History Chart */}
        {scoreHistoryData.length > 0 && (
          <section className="bg-white border border-gray-200/60 rounded-3xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-indigo" />
                  ATS Score History
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Track how your resume compatibility improves across saved revisions
                </p>
              </div>
              <span className="text-xs font-bold text-indigo bg-indigo-50 px-3 py-1 rounded-full">
                {scoreHistoryData.length} scan{scoreHistoryData.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="h-56 w-full min-w-0">
              <ResponsiveContainer width="100%" height={224} minWidth={240}>
                <AreaChart data={scoreHistoryData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="scoreGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [`${value}%`, 'ATS Score']}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.name || ''}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="#4f46e5"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#scoreGradient)"
                    dot={{ r: 4, fill: '#4f46e5', strokeWidth: 2, stroke: '#ffffff' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>
        )}

        {/* Resumes List Header */}
        <div className="flex items-center justify-between pt-2">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold text-slate-900">Saved Resumes</h2>
            <span className="px-2.5 py-0.5 bg-slate-100 text-slate-600 text-xs font-bold rounded-full">
              {totalSaved}
            </span>
          </div>

          {totalSaved > 0 && (
            <Link
              to="/my-resumes"
              className="text-xs font-bold text-indigo hover:text-indigo-700 transition-colors flex items-center gap-1"
            >
              Manage &amp; Compare All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        {/* Resume Cards / Empty State */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 text-indigo animate-spin" />
            <p className="text-xs font-semibold text-slate-500">Loading your saved resumes...</p>
          </div>
        ) : error ? (
          <div className="p-4 bg-red-50 border border-red-100 text-red-600 rounded-2xl text-sm font-semibold flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 flex-shrink-0" />
            <p>{error}</p>
          </div>
        ) : resumes.length === 0 ? (
          <div className="bg-white border border-dashed border-gray-200 rounded-3xl p-12 text-center flex flex-col items-center justify-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-indigo/10 flex items-center justify-center text-indigo">
              <FolderOpen className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">No saved resumes yet</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm">
                Upload and evaluate a resume. When logged in, your scores, keyword gaps, and files can be saved to your private cloud storage.
              </p>
            </div>
            <Link
              to="/analyzer"
              className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 bg-indigo text-white font-semibold text-xs rounded-xl shadow-md hover:bg-indigo-600 transition-all"
            >
              Analyze Your First Resume
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {resumes.slice(0, 6).map((resume) => {
              const score = resume.analysis_result?.ats_score ?? 0;
              const badgeColor =
                score >= 75
                  ? 'bg-green-50 text-green-700'
                  : score >= 50
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-red-50 text-red-700';
              const date = new Date(resume.created_at).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              });

              return (
                <div
                  key={resume.id}
                  className="bg-white border border-gray-200/60 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="w-10 h-10 rounded-xl bg-slate-50 border border-gray-100 flex items-center justify-center text-indigo flex-shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold ${badgeColor}`}>
                        <span>{score}%</span>
                        <span className="text-[10px] opacity-75">ATS</span>
                      </div>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 truncate" title={resume.file_name}>
                      {resume.file_name}
                    </h3>

                    <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                      {resume.analysis_result?.summary || 'Analysis recorded.'}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-slate-400">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {date}
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleDownload(resume)}
                        disabled={downloadingId === resume.id}
                        className="p-1.5 text-slate-500 hover:text-indigo hover:bg-indigo-50 rounded-lg transition-colors"
                        title="Download file with secure signed link"
                      >
                        {downloadingId === resume.id ? (
                          <Loader2 className="w-4 h-4 animate-spin text-indigo" />
                        ) : (
                          <Download className="w-4 h-4" />
                        )}
                      </button>

                      <Link
                        to="/my-resumes"
                        className="p-1.5 text-slate-500 hover:text-indigo hover:bg-indigo-50 rounded-lg transition-colors"
                        title="View details in My Resumes"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Danger Zone: Delete Account & Data */}
        <section className="mt-8 pt-8 border-t border-gray-100">
          <div className="bg-red-50/50 border border-red-100 rounded-2xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 text-red-600 font-bold text-sm mb-1">
                <ShieldAlert className="w-4 h-4" />
                Permanent Account &amp; Data Deletion
              </div>
              <p className="text-xs text-slate-600 max-w-xl leading-relaxed">
                Permanently purge your account, all uploaded resume files in Supabase Storage, and all database records. This action cannot be reversed.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowDeleteModal(true);
                setDeleteConfirmationInput('');
                setDeleteAccountError('');
              }}
              className="flex items-center gap-2 px-4 py-2.5 bg-white border border-red-200 text-red-600 font-semibold text-xs rounded-xl hover:bg-red-600 hover:text-white transition-all shadow-sm flex-shrink-0"
            >
              <Trash2 className="w-4 h-4" />
              Delete Account &amp; Data
            </button>
          </div>
        </section>
      </main>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {showDeleteModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-red-100 space-y-5"
            >
              <div className="w-12 h-12 bg-red-100 text-red-600 rounded-2xl flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>

              <div className="text-center space-y-2">
                <h3 className="text-lg font-bold text-slate-900">Are you absolutely sure?</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  This will immediately delete your Supabase Auth account, all {totalSaved} stored resume files, and your analysis history.
                </p>
              </div>

              {deleteAccountError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-600 rounded-xl text-xs font-semibold">
                  {deleteAccountError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Type <span className="text-red-600">DELETE</span> to confirm
                </label>
                <input
                  type="text"
                  value={deleteConfirmationInput}
                  onChange={(e) => setDeleteConfirmationInput(e.target.value)}
                  placeholder="DELETE"
                  className="w-full bg-slate-50 border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-100 focus:border-red-500 font-mono"
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(false)}
                  disabled={isDeletingAccount}
                  className="flex-1 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteAccount}
                  disabled={isDeletingAccount || deleteConfirmationInput !== 'DELETE'}
                  className="flex-1 py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-xl transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isDeletingAccount ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Deleting...
                    </>
                  ) : (
                    'Permanently Delete'
                  )}
                </button>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Dashboard;
