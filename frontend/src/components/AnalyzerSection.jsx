import React, { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  CloudUpload,
  CheckCircle2,
  RotateCcw,
  FileText,
  Sparkles,
  AlertCircle,
  ArrowRight,
  GitCompare,
  Trash2,
  Wand2,
} from 'lucide-react';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import { MAX_COMPARE_UPLOAD_BYTES, MAX_SINGLE_UPLOAD_BYTES } from '../utils/validators';

const SAMPLE_JOB_DESCRIPTION = `We are seeking a Senior Full-Stack Engineer to build scalable, low-latency SaaS products.

Requirements:
- 4+ years of production experience with React, TypeScript/JavaScript, and modern state management
- Strong backend experience with Python (FastAPI) or Node.js, designing RESTful APIs and microservices
- Hands-on proficiency with PostgreSQL, query optimization, Row-Level Security (RLS), and cloud object storage
- Experience deploying containerized workloads on AWS, GCP, or Vercel with CI/CD pipelines
- Familiarity with LLM integration, prompt engineering, and automated testing (Pytest / Jest)
- Strong communication skills and track record of shipping measurable product impact.`;

const formatBytes = (bytes) => {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const DropzoneSlot = ({ label, badgeNum, file, onSelectFile, onClearFile, isLoading, compact = false }) => {
  const [slotError, setSlotError] = useState('');

  const onDrop = useCallback(
    (acceptedFiles, rejectedFiles) => {
      setSlotError('');

      if (rejectedFiles.length > 0) {
        setSlotError('Please upload a valid PDF or DOCX file (max 4MB).');
        return;
      }

      if (acceptedFiles.length > 0) {
        const uploadedFile = acceptedFiles[0];
        if (uploadedFile.size === 0) {
          setSlotError('Uploaded file cannot be empty.');
          return;
        }
        if (uploadedFile.size > MAX_SINGLE_UPLOAD_BYTES) {
          setSlotError('File size must be 4MB or less.');
          return;
        }
        onSelectFile(uploadedFile);
      }
    },
    [onSelectFile]
  );

  const { getRootProps, getInputProps, isDragActive, isDragReject } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
    },
    multiple: false,
    maxSize: MAX_SINGLE_UPLOAD_BYTES,
  });

  const fileExt = file?.name?.split('.').pop()?.toUpperCase() || 'FILE';

  return (
    <div className="flex flex-col gap-2.5">
      <label className="text-sm font-bold text-slate-700 flex items-center gap-2">
        <div className="w-6 h-6 flex items-center justify-center rounded-full bg-indigo text-white text-xs font-bold">
          {badgeNum}
        </div>
        {label}
      </label>

      <div
        {...getRootProps()}
        className={`relative ${
          compact ? 'h-40 p-5' : 'h-56 p-8'
        } border-2 border-dashed rounded-2xl transition-all duration-300 flex flex-col items-center justify-center text-center cursor-pointer overflow-hidden group
          ${isDragActive && !isDragReject ? 'border-indigo bg-indigo-50 scale-[1.01]' : ''}
          ${isDragReject ? 'border-red-400 bg-red-50' : ''}
          ${!isDragActive && !file ? 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50/50' : ''}
          ${file ? 'border-green-400 bg-green-50/30' : ''}
        `}
      >
        <input {...getInputProps()} />

        <AnimatePresence mode="wait">
          {isLoading && (
            <Motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="laser-line"
            />
          )}
        </AnimatePresence>

        {!file ? (
          <Motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center gap-3"
          >
            <Motion.div
              className={`${
                compact ? 'w-11 h-11 rounded-xl' : 'w-16 h-16 rounded-2xl'
              } bg-indigo-100 flex items-center justify-center text-indigo group-hover:scale-110 group-hover:rotate-3 transition-all duration-300`}
            >
              {isDragReject ? (
                <AlertCircle className={compact ? 'w-6 h-6 text-red-500' : 'w-8 h-8 text-red-500'} />
              ) : (
                <CloudUpload className={compact ? 'w-6 h-6' : 'w-8 h-8'} />
              )}
            </Motion.div>
            <div>
              <p className={`text-sm sm:text-base font-bold ${isDragReject ? 'text-red-600' : 'text-slate-800'}`}>
                {isDragActive
                  ? 'Drop your resume here'
                  : isDragReject
                  ? 'Invalid file type'
                  : 'Drag & Drop Resume'}
              </p>
              <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                or click to browse PDF or DOCX
              </p>
            </div>
            {!compact && (
              <span className="px-3 py-1 bg-white border border-slate-200 text-xs font-medium text-slate-500 rounded-full">
                Max Size: 4MB • PDF & DOCX
              </span>
            )}
          </Motion.div>
        ) : (
          <Motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center gap-3"
          >
            <div className="relative group">
              <Motion.div
                className={`${
                  compact ? 'w-12 h-12 rounded-xl' : 'w-16 h-16 rounded-2xl'
                } bg-gradient-to-br from-green-100 to-emerald-50 flex items-center justify-center text-green-600`}
                whileHover={{ rotate: 6, scale: 1.05 }}
                transition={{ type: 'spring', stiffness: 300 }}
              >
                <FileText className={compact ? 'w-6 h-6' : 'w-8 h-8'} />
              </Motion.div>
              <Motion.div
                className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-green-500 text-white flex items-center justify-center border-2 border-white shadow-md"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.15, type: 'spring' }}
              >
                <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5px]" />
              </Motion.div>
            </div>

            <div className="flex flex-col items-center">
              <p className="text-sm font-bold text-slate-900 max-w-[240px] truncate" title={file.name}>
                {file.name}
              </p>
              <div className="flex items-center gap-2 mt-1">
                <span className="px-2 py-0.5 bg-green-100 text-green-700 text-[10px] font-bold rounded-md">
                  {fileExt}
                </span>
                <span className="text-xs text-slate-500 font-medium">{formatBytes(file.size)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClearFile();
                setSlotError('');
              }}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo transition-colors px-3 py-1 rounded-full hover:bg-slate-100"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Change File
            </button>
          </Motion.div>
        )}
      </div>

      <AnimatePresence>
        {slotError && (
          <Motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-2 p-3 bg-red-50 border border-red-100 rounded-xl text-red-600 text-sm"
          >
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <p className="text-xs font-medium">{slotError}</p>
          </Motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const AnalyzerSection = ({ onAnalyze, onCompare, isLoading, mode = 'single', onModeChange }) => {
  const [file, setFile] = useState(null);
  const [fileB, setFileB] = useState(null);
  const [jobDescription, setJobDescription] = useState('');

  const isCompare = mode === 'compare';
  const trimmedJd = jobDescription.trim();
  const charCount = trimmedJd.length;
  const wordCount = trimmedJd ? trimmedJd.split(/\s+/).length : 0;

  // Aligned strictly with backend (min 20, max 10000) & combined 4MB compare upload limit
  const jdValid = charCount >= 20 && charCount <= 10000;
  const combinedCompareSize = (file?.size ?? 0) + (fileB?.size ?? 0);
  const compareSizeExceeded = isCompare && file && fileB && combinedCompareSize > MAX_COMPARE_UPLOAD_BYTES;
  const filesReady = isCompare ? Boolean(file && fileB && !compareSizeExceeded) : Boolean(file);
  const canSubmit = filesReady && jdValid && !isLoading;

  // Progress bar targeting 120 words for rich analysis quality
  const jdProgressPct = Math.min(100, Math.round((wordCount / 120) * 100));
  const jdProgressColor =
    charCount < 20
      ? 'bg-amber-400'
      : wordCount >= 50
      ? 'bg-green-500'
      : 'bg-indigo';

  const handleSubmit = () => {
    if (!canSubmit) return;
    if (isCompare && onCompare) {
      onCompare({ fileA: file, fileB, jobDescription: trimmedJd });
    } else if (onAnalyze) {
      onAnalyze({ file, jobDescription: trimmedJd });
    }
  };

  return (
    <Motion.div
      className="flex flex-col gap-6 h-full"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      {/* Mode Switcher: Single Analysis vs A/B Resume Comparison */}
      <div className="bg-white border border-gray-200/70 p-1.5 rounded-2xl flex items-center gap-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => onModeChange?.('single')}
          disabled={isLoading}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all ${
            !isCompare
              ? 'bg-indigo text-white shadow-md shadow-indigo/20'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          Single Resume
        </button>
        <button
          type="button"
          onClick={() => onModeChange?.('compare')}
          disabled={isLoading}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all ${
            isCompare
              ? 'bg-indigo text-white shadow-md shadow-indigo/20'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <GitCompare className="w-3.5 h-3.5" />
          A/B Compare
        </button>
      </div>

      {/* 1. Resume Upload Dropzone(s) */}
      <DropzoneSlot
        label={isCompare ? 'Upload Resume A (PDF or DOCX)' : 'Upload Resume (PDF or DOCX)'}
        badgeNum="1"
        file={file}
        onSelectFile={setFile}
        onClearFile={() => setFile(null)}
        isLoading={isLoading}
        compact={isCompare}
      />

      {isCompare && (
        <DropzoneSlot
          label="Upload Resume B (PDF or DOCX)"
          badgeNum="2"
          file={fileB}
          onSelectFile={setFileB}
          onClearFile={() => setFileB(null)}
          isLoading={isLoading}
          compact={true}
        />
      )}

      {compareSizeExceeded && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-100 rounded-xl text-red-600 text-xs font-medium">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>Combined size of both resumes must be 4MB or less for A/B comparison.</span>
        </div>
      )}

      {/* Job Description Input */}
      <div className="flex flex-col gap-3 flex-grow">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <label className="text-sm font-bold text-slate-700 flex items-center gap-2">
            <div className="w-6 h-6 flex items-center justify-center rounded-full bg-indigo text-white text-xs font-bold">
              {isCompare ? '3' : '2'}
            </div>
            Target Job Description
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setJobDescription(SAMPLE_JOB_DESCRIPTION)}
              disabled={isLoading}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-lg transition-colors"
            >
              <Wand2 className="w-3 h-3" />
              Sample JD
            </button>
            {jobDescription && (
              <button
                type="button"
                onClick={() => setJobDescription('')}
                disabled={isLoading}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-red-600 bg-slate-100 hover:bg-red-50 px-2.5 py-1 rounded-lg transition-colors"
              >
                <Trash2 className="w-3 h-3" />
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="relative">
          <textarea
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
            maxLength={10000}
            placeholder="Paste the job requirements, responsibilities, and qualifications here (minimum 20 characters). More detail produces higher accuracy..."
            className="w-full flex-grow modern-input inner-shadow text-sm leading-relaxed p-5 resize-none min-h-[180px] md:min-h-[200px] pb-10"
          />
          <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-[11px] font-medium text-slate-400 pointer-events-none">
            <span>{charCount} / 10,000 chars</span>
            <span className={wordCount >= 50 ? 'text-green-600 font-semibold' : 'text-slate-400'}>
              {wordCount} words
            </span>
          </div>
        </div>

        {/* JD Quality Progress Bar */}
        <div className="space-y-1.5">
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${jdProgressColor}`}
              style={{ width: `${jdProgressPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between px-0.5">
            <div className="flex items-center gap-2">
              {charCount > 0 && charCount < 20 && (
                <span className="text-xs text-amber-600 flex items-center gap-1 font-medium">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Need {20 - charCount} more characters to analyze
                </span>
              )}
              {charCount >= 20 && wordCount < 50 && (
                <span className="text-xs text-indigo flex items-center gap-1 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Minimum met — add more skills for deeper insights
                </span>
              )}
              {wordCount >= 50 && (
                <Motion.span
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="text-xs text-green-600 flex items-center gap-1 font-medium"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Rich job description ready
                </Motion.span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50 px-2.5 py-1 rounded-full border border-slate-100">
              <Sparkles className="w-3 h-3 text-amber-400" />
              AI Analysis
            </div>
          </div>
        </div>
      </div>

      {/* Ready Banner */}
      <AnimatePresence>
        {canSubmit && (
          <Motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="flex items-center gap-3 p-3.5 bg-green-50 border border-green-100 rounded-xl"
          >
            <div className="w-9 h-9 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0">
              <CheckCircle2 className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <p className="text-xs font-bold text-green-800">
                {isCompare ? 'Both resumes ready to compare' : 'Ready to analyze'}
              </p>
              <p className="text-[11px] text-green-600">
                Click below to run ATS scoring & keyword analysis
              </p>
            </div>
          </Motion.div>
        )}
      </AnimatePresence>

      {/* Primary Action Button */}
      <Motion.button
        type="button"
        disabled={!canSubmit}
        onClick={handleSubmit}
        className={`w-full py-4 rounded-2xl font-bold flex items-center justify-center gap-3 group transition-all relative overflow-hidden ${
          !canSubmit
            ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
            : 'bg-gradient-to-r from-indigo to-purple-600 text-white shadow-xl shadow-indigo/25 hover:shadow-indigo/40 active:scale-[0.98]'
        }`}
        whileHover={canSubmit ? { scale: 1.01 } : {}}
        whileTap={canSubmit ? { scale: 0.98 } : {}}
      >
        <AnimatePresence mode="wait">
          {isLoading ? (
            <Motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-3"
            >
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span className="uppercase tracking-wider text-sm">
                {isCompare ? 'Comparing Resumes...' : 'AI Analyzing...'}
              </span>
            </Motion.div>
          ) : (
            <Motion.div
              key="ready"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-2"
            >
              {isCompare ? <GitCompare className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
              <span className="uppercase tracking-wider text-sm">
                {isCompare ? 'Compare Both Resumes' : 'Analyze Resume'}
              </span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Motion.div>
          )}
        </AnimatePresence>
      </Motion.button>
    </Motion.div>
  );
};

export default AnalyzerSection;
