import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
import { PieChart, Pie, Cell, Label } from 'recharts';
import {
  CheckCircle2,
  Info,
  Sparkles,
  Wand2,
  AlertCircle,
  FileDown,
  LoaderCircle,
  Award,
  Target,
  ArrowUpRight,
  BookmarkCheck,
  FolderPlus,
  Loader2,
  Copy,
  Check,
  FileText,
  Mail,
  Phone,
  Link2,
  BarChart3,
  MessageSquareText,
  GitCompare,
  Trophy,
  Download,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { useAuth } from '../context/useAuth';
import { useToast } from '../context/useToast';
import { api } from '../services/api';

function getScoreTheme(score) {
  if (score >= 75) {
    return {
      primary: '#16A34A',
      track: 'rgba(22, 163, 74, 0.12)',
      pdfRgb: [22, 163, 74],
      badgeBg: 'bg-green-50 text-green-700 border-green-200',
      label: 'Strong Match',
      textClass: 'text-green-600',
      barClass: 'bg-green-500',
    };
  }
  if (score >= 50) {
    return {
      primary: '#D97706',
      track: 'rgba(217, 119, 6, 0.12)',
      pdfRgb: [217, 119, 6],
      badgeBg: 'bg-amber-50 text-amber-700 border-amber-200',
      label: 'Moderate Fit',
      textClass: 'text-amber-600',
      barClass: 'bg-amber-500',
    };
  }
  return {
    primary: '#DC2626',
    track: 'rgba(220, 38, 38, 0.12)',
    pdfRgb: [220, 38, 38],
    badgeBg: 'bg-red-50 text-red-700 border-red-200',
    label: 'Needs Work',
    textClass: 'text-red-600',
    barClass: 'bg-red-500',
  };
}

const BREAKDOWN_LABELS = [
  { key: 'keyword_match', label: 'Keyword Alignment' },
  { key: 'skills_alignment', label: 'Technical & Role Skills' },
  { key: 'experience_relevance', label: 'Experience Relevance' },
  { key: 'formatting_impact', label: 'Formatting & Impact' },
];

const ResultsDashboard = ({
  result,
  compareResult,
  isLoading,
  file,
  jobDescription = '',
}) => {
  const { user } = useAuth();
  const toast = useToast();

  // Compare active tab ('a' | 'b') when compareResult is shown
  const [compareInspect, setCompareInspect] = useState('a');
  const activeResult = useMemo(() => {
    if (compareResult) {
      return compareInspect === 'b' ? compareResult.resume_b : compareResult.resume_a;
    }
    return result;
  }, [compareResult, compareInspect, result]);

  const [activeTab, setActiveTab] = useState('scorecard');
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [copiedId, setCopiedId] = useState(null);

  // Cover letter generator state
  const [coverTone, setCoverTone] = useState('professional');
  const [candidateName, setCandidateName] = useState('');
  const [coverLetterData, setCoverLetterData] = useState(null);
  const [isGeneratingCL, setIsGeneratingCL] = useState(false);

  const strengths = useMemo(() => activeResult?.strengths ?? [], [activeResult]);
  const matchedKeywords = useMemo(() => activeResult?.matched_keywords ?? [], [activeResult]);
  const missingKeywords = useMemo(() => activeResult?.missing_keywords ?? [], [activeResult]);
  const improvementTips = useMemo(() => activeResult?.improvement_tips ?? [], [activeResult]);
  const rewriteSuggestions = useMemo(() => activeResult?.rewrite_suggestions ?? [], [activeResult]);
  const interviewQuestions = useMemo(() => activeResult?.interview_questions ?? [], [activeResult]);
  const scoreBreakdown = useMemo(() => activeResult?.score_breakdown ?? null, [activeResult]);
  const atsChecks = useMemo(() => activeResult?.ats_checks ?? null, [activeResult]);

  const handleCopy = async (text, id, label = 'Copied to clipboard') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success(label, 2200);
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      toast.error('Could not access clipboard.');
    }
  };

  const handleSaveResume = async () => {
    if (!file || !result || isSaving || saveSuccess) return;

    try {
      setIsSaving(true);
      setSaveError('');
      await api.saveResume({
        file,
        fileName: file.name,
        analysisResult: result,
        mimeType: file.type,
        fileSize: file.size,
      });
      setSaveSuccess(true);
      toast.success('Resume and ATS report saved to My Resumes!');
    } catch (err) {
      const msg = err.error || 'Failed to save resume.';
      setSaveError(msg);
      toast.error(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleGenerateCoverLetter = async () => {
    if (!file || !jobDescription || isGeneratingCL) return;
    try {
      setIsGeneratingCL(true);
      const data = await api.generateCoverLetter({
        file,
        jobDescription,
        tone: coverTone,
        candidateName,
      });
      setCoverLetterData(data);
      toast.success('Tailored cover letter generated!');
    } catch (err) {
      toast.error(err.error || 'Failed to generate cover letter.');
    } finally {
      setIsGeneratingCL(false);
    }
  };

  const handleDownloadCoverLetterTxt = () => {
    if (!coverLetterData?.cover_letter) return;
    const content = `Subject: ${coverLetterData.subject_line}\n\n${coverLetterData.cover_letter}`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Cover-Letter-${coverTone}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Cover letter downloaded!');
  };

  const downloadPDF = async () => {
    if (!activeResult || isExporting) return;

    try {
      setIsExporting(true);
      setExportError('');
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const theme = getScoreTheme(activeResult.ats_score);
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 16;
      const contentWidth = pageWidth - margin * 2;
      let cursorY = 20;

      const ensureSpace = (neededHeight = 10) => {
        if (cursorY + neededHeight > pageHeight - 18) {
          pdf.addPage();
          cursorY = 18;
        }
      };

      const addWrappedText = (text, options = {}) => {
        const {
          size = 10.5,
          color = '#475569',
          indent = 0,
          gapAfter = 5,
          maxWidth = contentWidth - indent,
          weight = 'normal',
        } = options;

        pdf.setFont('helvetica', weight);
        pdf.setFontSize(size);
        pdf.setTextColor(color);

        const lines = pdf.splitTextToSize(String(text ?? ''), maxWidth);
        const lineHeight = size * 0.44 + 1.6;
        ensureSpace(lines.length * lineHeight + gapAfter);
        pdf.text(lines, margin + indent, cursorY);
        cursorY += lines.length * lineHeight + gapAfter;
      };

      const addSectionTitle = (title, accentHex = '#0f172a') => {
        ensureSpace(14);
        pdf.setDrawColor('#e2e8f0');
        pdf.line(margin, cursorY, pageWidth - margin, cursorY);
        cursorY += 7;
        addWrappedText(title, {
          size: 12.5,
          color: accentHex,
          weight: 'bold',
          gapAfter: 4,
        });
      };

      const addBulletList = (items, emptyMessage, bulletColor = '#334155') => {
        if (!items.length) {
          addWrappedText(emptyMessage, { size: 10, color: '#64748b' });
          return;
        }
        items.forEach((item) => {
          addWrappedText(`• ${item}`, { size: 10, color: bulletColor, gapAfter: 3.5 });
        });
      };

      // Color-coded Header Banner
      const [r, g, b] = theme.pdfRgb;
      pdf.setFillColor(r, g, b);
      pdf.roundedRect(margin, 12, contentWidth, 28, 4, 4, 'F');
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(17);
      pdf.setTextColor('#ffffff');
      pdf.text(`ATS Scorecard • ${activeResult.ats_score}% (${theme.label})`, margin + 6, 22);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9.5);
      const roleLine = activeResult.job_title_detected
        ? `Target Role: ${activeResult.job_title_detected}`
        : 'AI Resume Analysis';
      const fileLabel = activeResult.file_info?.name || file?.name || 'Resume';
      pdf.text(`${roleLine} | File: ${fileLabel}`, margin + 6, 29);
      pdf.text(`Generated: ${new Date().toLocaleDateString()}`, margin + 6, 35);
      cursorY = 48;

      addWrappedText(activeResult.summary || 'No summary available.', {
        size: 10.5,
        color: '#334155',
        gapAfter: 6,
      });

      if (scoreBreakdown) {
        addSectionTitle('Category Score Breakdown', '#4f46e5');
        BREAKDOWN_LABELS.forEach(({ key, label }) => {
          const val = scoreBreakdown[key] ?? 0;
          ensureSpace(8);
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(9.5);
          pdf.setTextColor('#334155');
          pdf.text(`${label}: ${val}%`, margin, cursorY);
          pdf.setFillColor(241, 245, 249);
          pdf.roundedRect(margin + 65, cursorY - 3, contentWidth - 65, 3.5, 1.5, 1.5, 'F');
          const [br, bg, bb] = getScoreTheme(val).pdfRgb;
          pdf.setFillColor(br, bg, bb);
          pdf.roundedRect(
            margin + 65,
            cursorY - 3,
            Math.max(2, ((contentWidth - 65) * val) / 100),
            3.5,
            1.5,
            1.5,
            'F'
          );
          cursorY += 7;
        });
      }

      if (atsChecks) {
        addSectionTitle('ATS Telemetry & Contact Audit', '#0f172a');
        const auditLines = [
          `Word Count: ${atsChecks.word_count} words (~${atsChecks.estimated_pages} page(s))`,
          `Contact Info: Email ${atsChecks.has_email ? 'Detected' : 'Missing'} | Phone ${
            atsChecks.has_phone ? 'Detected' : 'Missing'
          } | Links ${atsChecks.has_links ? 'Detected' : 'Missing'}`,
          `Quantified Achievements Found: ${atsChecks.quantified_metrics_count} | Strong Action Verbs: ${atsChecks.action_verb_count}`,
        ];
        addBulletList(auditLines, '', '#475569');
      }

      addSectionTitle('Strengths Identified', '#15803d');
      addBulletList(strengths, 'No standout strengths were returned for this scan.', '#1e293b');

      if (matchedKeywords.length) {
        addSectionTitle('Matched Keywords', '#15803d');
        addWrappedText(matchedKeywords.join('  •  '), { size: 10, color: '#166534', gapAfter: 5 });
      }

      addSectionTitle('Missing Keywords to Add', '#b45309');
      if (missingKeywords.length) {
        addWrappedText(missingKeywords.join('  •  '), { size: 10, color: '#92400e', gapAfter: 5 });
      } else {
        addWrappedText('No major keyword gaps detected.', { size: 10, color: '#166534' });
      }

      if (rewriteSuggestions.length) {
        addSectionTitle('Suggested Bullet Rewrites', '#4f46e5');
        rewriteSuggestions.forEach((rw, idx) => {
          addWrappedText(`${idx + 1}. [${rw.section}] Improved:`, {
            size: 10,
            color: '#0f172a',
            weight: 'bold',
            gapAfter: 1.5,
          });
          if (rw.before) {
            addWrappedText(`Before: ${rw.before}`, {
              size: 9.5,
              color: '#94a3b8',
              indent: 3,
              gapAfter: 1.5,
            });
          }
          addWrappedText(`After: ${rw.after}`, {
            size: 10,
            color: '#1e293b',
            indent: 3,
            gapAfter: 4,
          });
        });
      }

      addSectionTitle('Neural Recommendations', '#4f46e5');
      if (improvementTips.length) {
        improvementTips.forEach((tip, index) => {
          const [title, ...rest] = String(tip).split(':');
          const heading = rest.length ? title : `Recommendation ${index + 1}`;
          const body = rest.length ? rest.join(':').trim() : tip;
          addWrappedText(`${index + 1}. ${heading}`, {
            size: 10.5,
            color: '#0f172a',
            weight: 'bold',
            gapAfter: 1.5,
          });
          addWrappedText(body, {
            size: 10,
            color: '#475569',
            indent: 4,
            gapAfter: 4,
          });
        });
      }

      // Add footer across all pages
      const pageCount = pdf.internal.getNumberOfPages();
      for (let i = 1; i <= pageCount; i += 1) {
        pdf.setPage(i);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8.5);
        pdf.setTextColor('#94a3b8');
        pdf.text(
          `ResumeAI ATS Report • ${new Date().toLocaleDateString()}`,
          margin,
          pageHeight - 8
        );
        pdf.text(`Page ${i} of ${pageCount}`, pageWidth - margin - 18, pageHeight - 8);
      }

      pdf.save(`ATS-Scorecard-${activeResult.ats_score}.pdf`);
      toast.success('PDF Scorecard downloaded!');
    } catch (error) {
      console.error('PDF Generation Error:', error);
      setExportError('Could not generate the PDF. Please try downloading again.');
      toast.error('Failed to generate PDF report.');
    } finally {
      setIsExporting(false);
    }
  };

  const SkeletonState = () => (
    <div className="relative h-full flex flex-col p-8 opacity-50 pointer-events-none select-none">
      <div className="flex items-center justify-between mb-10">
        <div className="flex-1 space-y-4">
          <div className="h-4 w-32 bg-slate-200 rounded-full animate-pulse" />
          <div className="h-8 w-64 bg-slate-200 rounded-xl animate-pulse" />
          <div className="h-16 w-full bg-slate-100 rounded-2xl animate-pulse" />
        </div>
        <div className="w-40 h-40 rounded-full border-8 border-slate-100 flex-shrink-0" />
      </div>
      <div className="grid grid-cols-2 gap-6 mb-10">
        <div className="h-48 bg-slate-100 rounded-2xl animate-pulse" />
        <div className="h-48 bg-slate-100 rounded-2xl animate-pulse" />
      </div>
      <div className="h-40 bg-slate-100 rounded-2xl animate-pulse" />
    </div>
  );

  if (!activeResult && !isLoading) {
    return (
      <Motion.div
        className="relative h-full bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden"
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
      >
        <SkeletonState />
        <div className="absolute inset-0 backdrop-blur-sm bg-white/60 flex flex-col items-center justify-center p-8">
          <Motion.div
            className="p-8 text-center flex flex-col items-center gap-6 max-w-sm"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-indigo-100 to-purple-50 shadow-lg flex items-center justify-center text-indigo">
              <Target className="w-10 h-10" />
            </div>
            <div>
              <h3 className="text-2xl font-bold text-slate-900 mb-2">Your Analysis Awaits</h3>
              <p className="text-sm text-slate-500 leading-relaxed">
                Upload your resume (PDF or DOCX) and paste a target job description to unlock ATS scoring, bullet rewrites, cover letter generation, and interview prep.
              </p>
            </div>
            <div className="flex flex-wrap justify-center items-center gap-3 text-xs text-slate-500 font-medium">
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />
                ATS Breakdown
              </span>
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />
                Bullet Rewrites
              </span>
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />
                Cover Letter AI
              </span>
            </div>
          </Motion.div>
        </div>
      </Motion.div>
    );
  }

  if (isLoading) {
    return (
      <Motion.div
        className="h-full bg-white rounded-3xl border border-slate-200 shadow-xl flex flex-col items-center justify-center p-12 text-center gap-8 relative overflow-hidden"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-50/50 via-white to-purple-50/30" />

        <Motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          className="relative z-10"
        >
          <div className="w-28 h-28 border-[5px] border-indigo-100 border-t-indigo-500 rounded-full animate-spin" />
          <div className="absolute inset-0 flex items-center justify-center">
            <Motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 8, repeat: Infinity, ease: 'linear' }}
            >
              <Sparkles className="w-8 h-8 text-indigo" />
            </Motion.div>
          </div>
        </Motion.div>

        <div className="space-y-3 relative z-10">
          <h3 className="text-xl font-bold text-slate-900">AI Analyzing Your Resume</h3>
          <div className="flex flex-col gap-2 font-mono text-xs text-slate-500">
            <Motion.div
              className="flex items-center justify-center gap-2"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.25 }}
            >
              <CheckCircle2 className="w-4 h-4 text-green-500" />
              <span>Parsing structure & contact headers</span>
            </Motion.div>
            <Motion.div
              className="flex items-center justify-center gap-2"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.55 }}
            >
              <div className="w-4 h-4 border-2 border-indigo-200 border-t-indigo-500 rounded-full animate-spin" />
              <span>Evaluating ATS breakdown & keywords</span>
            </Motion.div>
            <Motion.div
              className="flex items-center justify-center gap-2 text-slate-400"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.85 }}
            >
              <div className="w-4 h-4 rounded-full border-2 border-slate-200" />
              <span>Drafting bullet rewrites & interview prep</span>
            </Motion.div>
          </div>
        </div>
      </Motion.div>
    );
  }

  const scoreTheme = getScoreTheme(activeResult.ats_score);
  const pieData = [
    { name: 'Match', value: activeResult.ats_score },
    { name: 'Gap', value: Math.max(0, 100 - activeResult.ats_score) },
  ];

  const tabs = [
    { id: 'scorecard', label: 'Scorecard', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: 'rewrites', label: 'Rewrites & Tips', icon: <Wand2 className="w-3.5 h-3.5" /> },
    ...(!compareResult
      ? [{ id: 'cover-letter', label: 'Cover Letter', icon: <FileText className="w-3.5 h-3.5" /> }]
      : []),
    { id: 'interview', label: 'Interview Prep', icon: <MessageSquareText className="w-3.5 h-3.5" /> },
  ];

  return (
    <Motion.div
      className="linear-card h-full p-6 md:p-8 overflow-y-auto custom-scrollbar flex flex-col gap-6 relative"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      {/* A/B Comparison Winner Banner */}
      {compareResult && (
        <div className="bg-gradient-to-r from-indigo-50 via-white to-purple-50 border border-indigo-200/70 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo text-white flex items-center justify-center">
                <Trophy className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-indigo">
                  A/B Resume Comparison
                </p>
                <p className="text-sm font-bold text-slate-900">
                  {compareResult.winner === 'tie'
                    ? `Tie at ${compareResult.resume_a.ats_score}% ATS match`
                    : `${
                        compareResult.winner === 'a'
                          ? compareResult.resume_a.file_info?.name
                          : compareResult.resume_b.file_info?.name
                      } leads by +${compareResult.score_delta}%`}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-indigo-100 rounded-full text-xs font-bold text-indigo">
              <GitCompare className="w-3.5 h-3.5" />
              Side-by-Side
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { id: 'a', label: 'Resume A', item: compareResult.resume_a },
              { id: 'b', label: 'Resume B', item: compareResult.resume_b },
            ].map(({ id, label, item }) => {
              const t = getScoreTheme(item.ats_score);
              const isWinner = compareResult.winner === id;
              const isSelected = compareInspect === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCompareInspect(id)}
                  className={`text-left p-4 rounded-xl border transition-all ${
                    isSelected
                      ? 'bg-white border-indigo shadow-md ring-2 ring-indigo/10'
                      : 'bg-white/70 border-slate-200 hover:border-indigo-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {label} {isWinner ? '• Winner' : ''}
                    </span>
                    <span className={`px-2 py-0.5 rounded-md text-xs font-extrabold border ${t.badgeBg}`}>
                      {item.ats_score}%
                    </span>
                  </div>
                  <p className="text-xs font-bold text-slate-900 truncate" title={item.file_info?.name}>
                    {item.file_info?.name}
                  </p>
                  <p className="text-[11px] text-indigo font-semibold mt-1">
                    {isSelected ? 'Viewing full breakdown below' : 'Click to inspect full report'}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Guest Mode Banner */}
      {!user && (
        <div className="no-print bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200/80 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center flex-shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-amber-900">Guest Mode (In-Memory Only)</p>
              <p className="text-xs text-amber-700 font-medium">
                Log in to save resumes, track score trends, and unlock 60 scans/hour.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto flex-shrink-0">
            <Link
              to="/login"
              className="px-3 py-1.5 bg-white border border-amber-200 text-amber-900 text-xs font-bold rounded-xl hover:bg-amber-100 transition-colors"
            >
              Log In
            </Link>
            <Link
              to="/signup"
              className="px-3 py-1.5 bg-indigo text-white text-xs font-bold rounded-xl hover:bg-indigo-600 transition-colors shadow-sm"
            >
              Sign Up
            </Link>
          </div>
        </div>
      )}

      {/* Header Action Bar + Score Gauge */}
      <div className="flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between xl:gap-8">
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-2.5 mb-4">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${scoreTheme.badgeBg}`}>
              <Award className="w-3.5 h-3.5" />
              {scoreTheme.label}
            </span>

            {activeResult.job_title_detected && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo">
                {activeResult.job_title_detected}
              </span>
            )}

            <button
              type="button"
              onClick={downloadPDF}
              disabled={isExporting}
              className="no-print inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-slate-200 rounded-full text-xs font-bold text-slate-600 hover:bg-slate-50 hover:text-indigo transition-all shadow-sm disabled:opacity-60"
            >
              {isExporting ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
              {isExporting ? 'Exporting...' : 'Download PDF'}
            </button>

            {user && file && !compareResult && (
              <>
                {saveSuccess ? (
                  <Link
                    to="/my-resumes"
                    className="no-print inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-green-50 border border-green-200 text-green-700 rounded-full text-xs font-bold hover:bg-green-100 transition-colors"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5 text-green-600" />
                    Saved (View)
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={handleSaveResume}
                    disabled={isSaving}
                    className="no-print inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo text-white rounded-full text-xs font-bold shadow-md shadow-indigo/25 hover:bg-indigo-600 transition-all disabled:opacity-60"
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <FolderPlus className="w-3.5 h-3.5" />
                        Save Resume
                      </>
                    )}
                  </button>
                )}
              </>
            )}
          </div>

          {saveError && (
            <p className="no-print mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
              {saveError}
            </p>
          )}

          <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight mb-3">
            ATS Scorecard
          </h2>
          <p className="text-sm font-medium text-slate-500 leading-relaxed italic border-l-4 border-slate-200 pl-4">
            &ldquo;{activeResult.summary}&rdquo;
          </p>
          {exportError && (
            <p className="no-print mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-700">
              {exportError}
            </p>
          )}
        </div>

        {/* Dynamic Color Pie Gauge */}
        <div className="w-44 h-44 flex items-center justify-center flex-shrink-0 relative self-center">
          <PieChart width={176} height={176}>
            <Pie
              data={pieData}
              cx={88}
              cy={88}
              innerRadius={54}
              outerRadius={72}
              dataKey="value"
              stroke="none"
              startAngle={90}
              endAngle={-270}
            >
              <Cell fill={scoreTheme.primary} cornerRadius={10} />
              <Cell fill={scoreTheme.track} />
              <Label
                value={`${activeResult.ats_score}%`}
                position="center"
                fill="#0f172a"
                className="text-3xl font-extrabold tracking-tighter"
              />
            </Pie>
          </PieChart>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="no-print flex flex-wrap items-center gap-1.5 bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/60">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 min-w-[115px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === tab.id
                ? 'bg-white text-indigo shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: SCORECARD, BREAKDOWN, TELEMETRY & KEYWORDS */}
      {activeTab === 'scorecard' && (
        <div className="space-y-7">
          {/* Category Score Breakdown */}
          {scoreBreakdown && (
            <section className="p-5 bg-slate-50/70 rounded-2xl border border-slate-100 space-y-4">
              <h4 className="text-xs font-extrabold uppercase tracking-widest text-slate-500 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-indigo" />
                Category Score Breakdown
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {BREAKDOWN_LABELS.map(({ key, label }) => {
                  const val = scoreBreakdown[key] ?? 0;
                  const t = getScoreTheme(val);
                  return (
                    <div key={key} className="bg-white p-3.5 rounded-xl border border-slate-100 space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-700">{label}</span>
                        <span className={t.textClass}>{val}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <Motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${val}%` }}
                          transition={{ duration: 0.6, ease: 'easeOut' }}
                          className={`h-full rounded-full ${t.barClass}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Deterministic ATS Telemetry Checks */}
          {atsChecks && (
            <section className="p-5 bg-white rounded-2xl border border-slate-200/70 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h4 className="text-xs font-extrabold uppercase tracking-widest text-slate-500">
                  ATS Formatting &amp; Contact Audit
                </h4>
                <span className="text-[11px] font-semibold text-slate-500">
                  {atsChecks.word_count} words • ~{atsChecks.estimated_pages} page(s) •{' '}
                  {atsChecks.file_format}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                    atsChecks.has_email
                      ? 'bg-green-50 text-green-700 border-green-100'
                      : 'bg-red-50 text-red-700 border-red-100'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  Email {atsChecks.has_email ? 'Found' : 'Missing'}
                </span>

                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                    atsChecks.has_phone
                      ? 'bg-green-50 text-green-700 border-green-100'
                      : 'bg-amber-50 text-amber-700 border-amber-100'
                  }`}
                >
                  <Phone className="w-3.5 h-3.5" />
                  Phone {atsChecks.has_phone ? 'Found' : 'Missing'}
                </span>

                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                    atsChecks.has_links
                      ? 'bg-green-50 text-green-700 border-green-100'
                      : 'bg-amber-50 text-amber-700 border-amber-100'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  Portfolio / LinkedIn {atsChecks.has_links ? 'Found' : 'Not Detected'}
                </span>

                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                    atsChecks.quantified_metrics_count >= 3
                      ? 'bg-green-50 text-green-700 border-green-100'
                      : 'bg-amber-50 text-amber-700 border-amber-100'
                  }`}
                >
                  {atsChecks.quantified_metrics_count} Quantified Metrics
                </span>

                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-50 text-indigo border border-indigo-100">
                  {atsChecks.action_verb_count} Strong Action Verbs
                </span>
              </div>

              {atsChecks.sections_detected?.length > 0 && (
                <div className="text-[11px] text-slate-500 font-medium">
                  Sections detected:{' '}
                  <span className="text-slate-700 font-semibold">
                    {atsChecks.sections_detected.join(' • ')}
                  </span>
                </div>
              )}
            </section>
          )}

          {/* Strengths + Keywords Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section>
              <h4 className="text-xs font-extrabold uppercase tracking-widest flex items-center gap-2 mb-4 text-slate-500">
                <CheckCircle2 className="w-4 h-4 text-green-500" />
                Strengths Identified
              </h4>
              <div className="space-y-2.5">
                {strengths.length ? (
                  strengths.map((strength, index) => (
                    <Motion.div
                      key={`${strength}-${index}`}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.06 }}
                      className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100 flex items-start gap-3"
                    >
                      <div className="w-2 h-2 rounded-full bg-indigo mt-1.5 flex-shrink-0" />
                      <span className="text-sm font-semibold text-slate-700">{strength}</span>
                    </Motion.div>
                  ))
                ) : (
                  <div className="rounded-2xl border border-slate-100 bg-slate-50 px-4 py-5 text-sm font-medium text-slate-500">
                    No standout strengths were returned for this scan.
                  </div>
                )}
              </div>
            </section>

            <section className="space-y-5">
              {/* Matched Keywords */}
              {matchedKeywords.length > 0 && (
                <div>
                  <h4 className="text-xs font-extrabold uppercase tracking-widest flex items-center gap-2 mb-3 text-slate-500">
                    <CheckCircle2 className="w-4 h-4 text-green-500" />
                    Matched Keywords ({matchedKeywords.length})
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {matchedKeywords.map((kw, index) => (
                      <span
                        key={`matched-${kw}-${index}`}
                        className="px-3 py-1.5 bg-green-50 border border-green-200/70 rounded-xl text-xs font-bold text-green-700"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Missing Keywords with Copy Buttons */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-xs font-extrabold uppercase tracking-widest flex items-center gap-2 text-slate-500">
                    <AlertCircle className="w-4 h-4 text-amber-500" />
                    Missing Keywords ({missingKeywords.length})
                  </h4>
                  {missingKeywords.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          missingKeywords.join(', '),
                          'copy-all-kw',
                          'Copied all missing keywords!'
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo hover:text-indigo-700"
                    >
                      {copiedId === 'copy-all-kw' ? (
                        <Check className="w-3.5 h-3.5 text-green-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      Copy All
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {missingKeywords.length ? (
                    missingKeywords.map((keyword, index) => {
                      const copyKey = `kw-${index}`;
                      const isCopied = copiedId === copyKey;
                      return (
                        <button
                          key={`${keyword}-${index}`}
                          type="button"
                          onClick={() =>
                            handleCopy(keyword, copyKey, `Copied "${keyword}"`)
                          }
                          title="Click to copy keyword"
                          className="group inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 hover:border-indigo rounded-xl text-xs font-bold text-slate-700 transition-all shadow-xs"
                        >
                          <span>{keyword}</span>
                          {isCopied ? (
                            <Check className="w-3.5 h-3.5 text-green-600" />
                          ) : (
                            <Copy className="w-3 h-3 text-slate-400 group-hover:text-indigo transition-colors" />
                          )}
                        </button>
                      );
                    })
                  ) : (
                    <span className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
                      No major keyword gaps detected.
                    </span>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: BULLET REWRITES & NEURAL RECOMMENDATIONS */}
      {activeTab === 'rewrites' && (
        <div className="space-y-6">
          {/* AI Bullet Point Rewrites */}
          <div className="space-y-4">
            <h4 className="text-xs font-extrabold uppercase tracking-widest text-slate-500 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo" />
              AI Bullet Point Rewrites
            </h4>

            {rewriteSuggestions.length ? (
              <div className="space-y-4">
                {rewriteSuggestions.map((rw, idx) => {
                  const copyKey = `rw-${idx}`;
                  const isCopied = copiedId === copyKey;
                  return (
                    <div
                      key={idx}
                      className="p-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo text-[11px] font-bold rounded-lg">
                          {rw.section}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(rw.after, copyKey, 'Copied improved bullet!')}
                          className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-50 hover:bg-indigo-50 text-slate-600 hover:text-indigo rounded-lg text-xs font-bold transition-colors"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-green-600" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Copy Rewrite
                            </>
                          )}
                        </button>
                      </div>

                      {rw.before && (
                        <div className="p-3 bg-red-50/50 border border-red-100 rounded-xl">
                          <span className="text-[10px] font-extrabold uppercase text-red-500 block mb-1">
                            Before
                          </span>
                          <p className="text-xs text-slate-600 leading-relaxed">{rw.before}</p>
                        </div>
                      )}

                      <div className="p-3.5 bg-green-50/60 border border-green-100 rounded-xl">
                        <span className="text-[10px] font-extrabold uppercase text-green-700 block mb-1">
                          ATS-Optimized Upgrade
                        </span>
                        <p className="text-xs sm:text-sm font-semibold text-slate-800 leading-relaxed">
                          {rw.after}
                        </p>
                      </div>

                      {rw.reason && (
                        <p className="text-[11px] text-slate-500 italic">Why: {rw.reason}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-5 bg-slate-50 rounded-2xl border border-slate-100 text-xs text-slate-500">
                No specific bullet rewrite suggestions were returned for this scan.
              </div>
            )}
          </div>

          {/* Neural Recommendations */}
          <div className="p-6 rounded-3xl relative overflow-hidden bg-violet-50/70 border border-violet-200/70">
            <div className="absolute top-0 right-0 p-8 text-indigo/5 pointer-events-none">
              <Wand2 className="w-24 h-24 rotate-[15deg]" />
            </div>

            <h4 className="text-xs font-extrabold uppercase tracking-[0.18em] flex items-center gap-2 mb-5 text-indigo relative z-10">
              <Info className="w-4 h-4" />
              Neural Recommendations
            </h4>
            <div className="grid grid-cols-1 gap-3.5 relative z-10">
              {improvementTips.length ? (
                improvementTips.map((tip, index) => {
                  const [title, ...rest] = String(tip).split(':');
                  const formattedTip = rest.length ? rest.join(':').trim() : tip;
                  return (
                    <div
                      key={`${title}-${index}`}
                      className="flex items-start gap-4 p-4 bg-white rounded-2xl border border-indigo-50 shadow-xs"
                    >
                      <div className="mt-0.5 w-6 h-6 rounded-lg bg-indigo text-white flex items-center justify-center text-[10px] font-extrabold flex-shrink-0">
                        {index + 1}
                      </div>
                      <div>
                        <h5 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-1">
                          {rest.length ? title : 'Insight'}
                        </h5>
                        <p className="text-sm font-medium text-slate-600 leading-relaxed">
                          {formattedTip}
                        </p>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="rounded-2xl bg-white px-5 py-5 text-sm font-medium text-slate-600">
                  Improvement suggestions will appear here once returned by analysis.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: TAILORED COVER LETTER GENERATOR */}
      {activeTab === 'cover-letter' && !compareResult && (
        <div className="space-y-5">
          <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200/70 space-y-4">
            <div>
              <h4 className="text-sm font-bold text-slate-900">AI Cover Letter Generator</h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Drafts a personalized cover letter matching your resume achievements to this target role without fabricating experience.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                  Tone
                </label>
                <div className="grid grid-cols-3 gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
                  {['professional', 'enthusiastic', 'concise'].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setCoverTone(t)}
                      className={`py-1.5 rounded-lg text-xs font-bold capitalize transition-colors ${
                        coverTone === t
                          ? 'bg-indigo text-white'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                  Your Name (Optional)
                </label>
                <input
                  type="text"
                  value={candidateName}
                  onChange={(e) => setCandidateName(e.target.value)}
                  placeholder="Auto-detected from resume"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo/15 focus:border-indigo"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleGenerateCoverLetter}
              disabled={!file || !jobDescription || isGeneratingCL}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo text-white text-xs font-bold rounded-xl shadow-md shadow-indigo/20 hover:bg-indigo-600 transition-all disabled:opacity-50"
            >
              {isGeneratingCL ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Drafting Cover Letter...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  {coverLetterData ? 'Regenerate Cover Letter' : 'Generate Cover Letter'}
                </>
              )}
            </button>
          </div>

          {coverLetterData && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Suggested Subject Line
                  </span>
                  <p className="text-xs font-bold text-slate-900 mt-0.5">
                    {coverLetterData.subject_line}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        coverLetterData.cover_letter,
                        'copy-cl',
                        'Cover letter copied!'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo hover:bg-indigo-100 rounded-xl text-xs font-bold transition-colors"
                  >
                    {copiedId === 'copy-cl' ? (
                      <Check className="w-3.5 h-3.5 text-green-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCoverLetterTxt}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-bold transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    .TXT
                  </button>
                </div>
              </div>

              <textarea
                value={coverLetterData.cover_letter}
                onChange={(e) =>
                  setCoverLetterData((prev) => ({ ...prev, cover_letter: e.target.value }))
                }
                rows={12}
                className="w-full text-xs sm:text-sm text-slate-700 leading-relaxed bg-slate-50/50 border border-slate-200 rounded-xl p-4 focus:outline-none focus:ring-2 focus:ring-indigo/15 focus:border-indigo"
              />
            </div>
          )}
        </div>
      )}

      {/* TAB 4: TAILORED INTERVIEW PREP */}
      {activeTab === 'interview' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-extrabold uppercase tracking-widest text-slate-500 flex items-center gap-2">
              <MessageSquareText className="w-4 h-4 text-indigo" />
              Likely Interview Questions ({interviewQuestions.length})
            </h4>
          </div>

          {interviewQuestions.length ? (
            <div className="space-y-3.5">
              {interviewQuestions.map((item, idx) => (
                <div
                  key={idx}
                  className="p-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo text-[11px] font-bold rounded-lg">
                      Focus: {item.focus}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(item.question, `iq-${idx}`, 'Question copied!')
                      }
                      className="text-slate-400 hover:text-indigo transition-colors"
                      title="Copy question"
                    >
                      {copiedId === `iq-${idx}` ? (
                        <Check className="w-3.5 h-3.5 text-green-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <p className="text-sm font-bold text-slate-900">{item.question}</p>
                  {item.tip && (
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs text-slate-600 leading-relaxed">
                      <span className="font-bold text-slate-800">How to answer: </span>
                      {item.tip}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="p-5 bg-slate-50 rounded-2xl border border-slate-100 text-xs text-slate-500">
              Interview preparation questions will appear here on your next analysis scan.
            </div>
          )}
        </div>
      )}

      {/* Footer Back-to-top */}
      <div className="mt-auto pt-4 text-center no-print">
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-indigo transition-all"
        >
          <ArrowUpRight className="w-4 h-4" />
          Back to top
        </button>
      </div>
    </Motion.div>
  );
};

export default ResultsDashboard;
