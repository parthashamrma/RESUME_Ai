import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
  FileText,
  Download,
  Trash2,
  Edit2,
  Eye,
  ArrowLeft,
  Loader2,
  AlertCircle,
  CheckCircle2,
  X,
  Target,
  Sparkles,
  Search,
  GitCompare,
  Copy,
  Check,
  ArrowUpDown,
} from 'lucide-react';
import { api } from '../services/api';
import Header from '../components/Header';
import { useToast } from '../context/useToast';
import { extractZodMessage, renameResumeSchema } from '../utils/validators';

const MyResumes = () => {
  const toast = useToast();
  const [resumes, setResumes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('newest');

  // Detailed Analysis Modal
  const [selectedResume, setSelectedResume] = useState(null);
  const [copiedKw, setCopiedKw] = useState(null);

  // Side-by-side comparison selection
  const [compareIds, setCompareIds] = useState([]);
  const [showCompareModal, setShowCompareModal] = useState(false);

  // Rename Modal State
  const [renameTarget, setRenameTarget] = useState(null);
  const [newFileName, setNewFileName] = useState('');
  const [renameError, setRenameError] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);

  // Download State
  const [downloadingId, setDownloadingId] = useState(null);

  // Delete State
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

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
      setError(err.error || 'Failed to load your resumes.');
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
      }
    } catch (err) {
      toast.error(err.error || 'Could not generate download link.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleOpenRename = (resume) => {
    setRenameTarget(resume);
    setNewFileName(resume.file_name);
    setRenameError('');
  };

  const handleSaveRename = async (e) => {
    e.preventDefault();
    if (!renameTarget) return;

    const validation = renameResumeSchema.safeParse({ fileName: newFileName });
    if (!validation.success) {
      setRenameError(extractZodMessage(validation.error, 'Invalid file name.'));
      return;
    }

    try {
      setIsRenaming(true);
      setRenameError('');
      const updated = await api.renameResume(renameTarget.id, newFileName);
      setResumes((prev) =>
        prev.map((r) => (r.id === renameTarget.id ? { ...r, file_name: updated.file_name } : r))
      );
      setRenameTarget(null);
      toast.success(`Renamed to "${updated.file_name}"`);
    } catch (err) {
      setRenameError(err.error || 'Failed to rename resume.');
    } finally {
      setIsRenaming(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;

    try {
      setIsDeleting(true);
      await api.deleteResume(deleteTarget.id, deleteTarget.file_path);
      const deletedName = deleteTarget.file_name;
      setResumes((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      setCompareIds((prev) => prev.filter((cid) => cid !== deleteTarget.id));
      setDeleteTarget(null);
      toast.success(`Deleted "${deletedName}"`);
    } catch (err) {
      toast.error(err.error || 'Failed to delete resume.');
    } finally {
      setIsDeleting(false);
    }
  };

  const toggleCompareSelection = (id) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const handleCopyKeyword = async (kw, key) => {
    try {
      await navigator.clipboard.writeText(kw);
      setCopiedKw(key);
      toast.success(`Copied "${kw}"`, 2000);
      setTimeout(() => setCopiedKw((prev) => (prev === key ? null : prev)), 1600);
    } catch {
      toast.error('Clipboard permission denied.');
    }
  };

  const filteredResumes = useMemo(() => {
    const query = searchQuery.toLowerCase();
    const list = resumes.filter((r) => r.file_name.toLowerCase().includes(query));
    return [...list].sort((a, b) => {
      if (sortBy === 'score_desc') {
        return (b.analysis_result?.ats_score ?? 0) - (a.analysis_result?.ats_score ?? 0);
      }
      if (sortBy === 'score_asc') {
        return (a.analysis_result?.ats_score ?? 0) - (b.analysis_result?.ats_score ?? 0);
      }
      if (sortBy === 'name') {
        return a.file_name.localeCompare(b.file_name);
      }
      return new Date(b.created_at) - new Date(a.created_at);
    });
  }, [resumes, searchQuery, sortBy]);

  const comparePair = useMemo(
    () => compareIds.map((id) => resumes.find((r) => r.id === id)).filter(Boolean),
    [compareIds, resumes]
  );

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary">
      <Header />

      <main className="pt-28 pb-20 px-6 max-w-7xl mx-auto flex flex-col gap-8">
        <div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo transition-colors mb-4"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Dashboard
          </Link>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
                My Saved <span className="text-indigo">Resumes</span>
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                View, download, rename, compare, and manage all your stored resume analyses
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {compareIds.length === 2 && (
                <button
                  type="button"
                  onClick={() => setShowCompareModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo text-white text-xs font-bold rounded-xl shadow-md shadow-indigo/25 hover:bg-indigo-600 transition-all"
                >
                  <GitCompare className="w-3.5 h-3.5" />
                  Compare Selected (2)
                </button>
              )}

              <div className="relative flex-1 sm:flex-none sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search resumes..."
                  className="w-full bg-white border border-gray-200 rounded-xl pl-9 pr-4 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo/10 focus:border-indigo"
                />
              </div>

              <div className="relative">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Sort saved resumes"
                  className="bg-white border border-gray-200 rounded-xl pl-8 pr-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo/10 focus:border-indigo"
                >
                  <option value="newest">Newest First</option>
                  <option value="score_desc">Highest ATS Score</option>
                  <option value="score_asc">Lowest ATS Score</option>
                  <option value="name">Name (A–Z)</option>
                </select>
              </div>
            </div>
          </div>

          {resumes.length >= 2 && (
            <p className="text-[11px] text-slate-400 mt-3 font-medium">
              Tip: Check any 2 resumes to compare their ATS score breakdowns side-by-side.
            </p>
          )}
        </div>

        {/* Content Table */}
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 text-indigo animate-spin" />
            <p className="text-xs font-semibold text-slate-500">Loading your saved resumes...</p>
          </div>
        ) : error ? (
          <div className="p-4 bg-red-50 border border-red-100 text-red-600 rounded-2xl text-sm font-semibold flex items-center gap-3">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <p>{error}</p>
          </div>
        ) : filteredResumes.length === 0 ? (
          <div className="bg-white border border-dashed border-gray-200 rounded-3xl p-16 text-center flex flex-col items-center justify-center gap-4">
            <div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {searchQuery ? 'No resumes matching search' : 'No saved resumes found'}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {searchQuery
                  ? 'Try searching with a different term'
                  : 'Start by uploading and evaluating a resume in the analyzer.'}
              </p>
            </div>
            <Link
              to="/analyzer"
              className="px-4 py-2 bg-indigo text-white text-xs font-semibold rounded-xl hover:bg-indigo-600 transition-all shadow-sm"
            >
              Go to Analyzer
            </Link>
          </div>
        ) : (
          <div className="bg-white border border-gray-200/60 rounded-3xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-100 bg-slate-50/50 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    <th className="py-4 pl-6 pr-2 w-10">Compare</th>
                    <th className="py-4 px-4">File Name</th>
                    <th className="py-4 px-6">ATS Score</th>
                    <th className="py-4 px-6">Date Saved</th>
                    <th className="py-4 px-6">Size</th>
                    <th className="py-4 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-xs">
                  {filteredResumes.map((resume) => {
                    const score = resume.analysis_result?.ats_score ?? 0;
                    const date = new Date(resume.created_at).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    });
                    const sizeKb = Math.max(1, Math.round((resume.file_size || 0) / 1024));
                    const isChecked = compareIds.includes(resume.id);

                    return (
                      <tr key={resume.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-4 pl-6 pr-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleCompareSelection(resume.id)}
                            aria-label={`Select ${resume.file_name} for comparison`}
                            className="w-4 h-4 rounded border-slate-300 text-indigo focus:ring-indigo cursor-pointer"
                          />
                        </td>

                        <td className="py-4 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-indigo/5 text-indigo flex items-center justify-center flex-shrink-0">
                              <FileText className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <span
                                className="font-semibold text-slate-900 block max-w-xs truncate"
                                title={resume.file_name}
                              >
                                {resume.file_name}
                              </span>
                              {resume.analysis_result?.job_title_detected && (
                                <span className="text-[11px] text-slate-400">
                                  {resume.analysis_result.job_title_detected}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="py-4 px-6">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold ${
                              score >= 75
                                ? 'bg-green-50 text-green-700'
                                : score >= 50
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {score}%
                          </span>
                        </td>

                        <td className="py-4 px-6 text-slate-500">{date}</td>

                        <td className="py-4 px-6 text-slate-400">{sizeKb} KB</td>

                        <td className="py-4 px-6 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedResume(resume)}
                              className="p-1.5 text-slate-500 hover:text-indigo hover:bg-indigo-50 rounded-lg transition-colors"
                              title="View Full Analysis"
                            >
                              <Eye className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDownload(resume)}
                              disabled={downloadingId === resume.id}
                              className="p-1.5 text-slate-500 hover:text-indigo hover:bg-indigo-50 rounded-lg transition-colors"
                              title="Download File"
                            >
                              {downloadingId === resume.id ? (
                                <Loader2 className="w-4 h-4 animate-spin text-indigo" />
                              ) : (
                                <Download className="w-4 h-4" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenRename(resume)}
                              className="p-1.5 text-slate-500 hover:text-indigo hover:bg-indigo-50 rounded-lg transition-colors"
                              title="Rename File"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => setDeleteTarget(resume)}
                              className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Delete Resume"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* Analysis Details Modal */}
      <AnimatePresence>
        {selectedResume && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setSelectedResume(null)}
          >
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl p-6 sm:p-8 max-w-2xl w-full max-h-[85vh] overflow-y-auto shadow-2xl border border-gray-100 space-y-6"
            >
              <div className="flex items-center justify-between pb-4 border-b border-gray-100">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-indigo/10 text-indigo flex items-center justify-center flex-shrink-0">
                    <Target className="w-5 h-5 stroke-[2.5px]" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-900 truncate max-w-sm">
                      {selectedResume.file_name}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {selectedResume.analysis_result?.job_title_detected || 'Analysis Snapshot'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedResume(null)}
                  className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="bg-indigo-50/50 border border-indigo-100 rounded-2xl p-5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-indigo uppercase tracking-wider">
                    ATS Compatibility
                  </p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">
                    {selectedResume.analysis_result?.ats_score}%
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownload(selectedResume)}
                  className="flex items-center gap-1.5 px-3 py-2 bg-white border border-indigo-200 text-indigo text-xs font-semibold rounded-xl hover:bg-indigo-50 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download File
                </button>
              </div>

              {selectedResume.analysis_result?.score_breakdown && (
                <div className="grid grid-cols-2 gap-3">
                  {[
                    ['keyword_match', 'Keyword Match'],
                    ['skills_alignment', 'Skills Alignment'],
                    ['experience_relevance', 'Experience Fit'],
                    ['formatting_impact', 'Formatting'],
                  ].map(([k, label]) => (
                    <div key={k} className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                        <span>{label}</span>
                        <span className="text-indigo">
                          {selectedResume.analysis_result.score_breakdown[k] ?? 0}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div>
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Executive Summary
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-4 rounded-xl border border-gray-100">
                  {selectedResume.analysis_result?.summary}
                </p>
              </div>

              {selectedResume.analysis_result?.strengths?.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-green-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-green-500" />
                    Key Strengths
                  </h4>
                  <ul className="space-y-1.5">
                    {selectedResume.analysis_result.strengths.map((str, i) => (
                      <li key={i} className="text-xs text-slate-600 flex items-start gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-green-500 mt-1.5 flex-shrink-0" />
                        <span>{str}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedResume.analysis_result?.missing_keywords?.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-amber-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    Missing Keywords (Click to Copy)
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedResume.analysis_result.missing_keywords.map((kw, i) => {
                      const key = `modal-${i}`;
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => handleCopyKeyword(kw, key)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-200/60 hover:border-amber-400 rounded-lg text-xs font-medium transition-colors"
                        >
                          <span>{kw}</span>
                          {copiedKw === key ? (
                            <Check className="w-3 h-3 text-green-600" />
                          ) : (
                            <Copy className="w-3 h-3 opacity-60" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedResume.analysis_result?.improvement_tips?.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-indigo uppercase tracking-wider mb-2">
                    Actionable Recommendations
                  </h4>
                  <ul className="space-y-1.5">
                    {selectedResume.analysis_result.improvement_tips.map((tip, i) => (
                      <li key={i} className="text-xs text-slate-600 flex items-start gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo mt-1.5 flex-shrink-0" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Side-by-Side Saved Resumes Comparison Modal */}
      <AnimatePresence>
        {showCompareModal && comparePair.length === 2 && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setShowCompareModal(false)}
          >
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl p-6 sm:p-8 max-w-4xl w-full max-h-[85vh] overflow-y-auto shadow-2xl border border-gray-100 space-y-6"
            >
              <div className="flex items-center justify-between pb-4 border-b border-gray-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo/10 text-indigo flex items-center justify-center">
                    <GitCompare className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Saved Resume Comparison</h3>
                    <p className="text-xs text-slate-400">Side-by-side ATS metrics comparison</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCompareModal(false)}
                  className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {comparePair.map((r) => {
                  const score = r.analysis_result?.ats_score ?? 0;
                  const breakdown = r.analysis_result?.score_breakdown;
                  return (
                    <div key={r.id} className="p-5 bg-slate-50/70 rounded-2xl border border-slate-200/70 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-sm font-bold text-slate-900 truncate" title={r.file_name}>
                          {r.file_name}
                        </h4>
                        <span
                          className={`px-3 py-1 rounded-xl text-sm font-extrabold ${
                            score >= 75
                              ? 'bg-green-100 text-green-700'
                              : score >= 50
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {score}%
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed">
                        {r.analysis_result?.summary}
                      </p>

                      {breakdown && (
                        <div className="space-y-2 bg-white p-3.5 rounded-xl border border-slate-100">
                          {[
                            ['keyword_match', 'Keywords'],
                            ['skills_alignment', 'Skills'],
                            ['experience_relevance', 'Experience'],
                            ['formatting_impact', 'Formatting'],
                          ].map(([k, lbl]) => (
                            <div key={k} className="flex items-center justify-between text-xs">
                              <span className="text-slate-500 font-medium">{lbl}</span>
                              <span className="font-bold text-slate-800">{breakdown[k] ?? 0}%</span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div>
                        <p className="text-[11px] font-bold uppercase text-amber-700 mb-1.5">
                          Missing Keywords ({r.analysis_result?.missing_keywords?.length ?? 0})
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {(r.analysis_result?.missing_keywords || []).map((kw, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 bg-white border border-amber-200 text-amber-800 rounded-md text-[11px] font-medium"
                            >
                              {kw}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Rename Modal */}
      <AnimatePresence>
        {renameTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-gray-100 space-y-4"
            >
              <h3 className="text-base font-bold text-slate-900">Rename Resume</h3>

              {renameError && (
                <div className="p-3 bg-red-50 text-red-600 rounded-xl text-xs font-semibold">
                  {renameError}
                </div>
              )}

              <form onSubmit={handleSaveRename} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                    File Name
                  </label>
                  <input
                    type="text"
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    className="w-full bg-slate-50 border border-gray-200 rounded-xl px-4 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo/10 focus:border-indigo"
                    autoFocus
                  />
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setRenameTarget(null)}
                    className="flex-1 py-2 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isRenaming}
                    className="flex-1 py-2 px-4 bg-indigo hover:bg-indigo-600 text-white text-xs font-semibold rounded-xl transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {isRenaming ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}
                  </button>
                </div>
              </form>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-6 sm:p-8 max-w-sm w-full shadow-2xl border border-red-100 space-y-4 text-center"
            >
              <div className="w-12 h-12 bg-red-100 text-red-600 rounded-2xl flex items-center justify-center mx-auto">
                <Trash2 className="w-6 h-6" />
              </div>

              <div>
                <h3 className="text-base font-bold text-slate-900">Delete Resume?</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Are you sure you want to delete{' '}
                  <span className="font-semibold text-slate-800">{deleteTarget.file_name}</span>?
                  This will remove the file from secure storage.
                </p>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  disabled={isDeleting}
                  className="flex-1 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isDeleting}
                  className="flex-1 py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-xl transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Delete'}
                </button>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default MyResumes;
