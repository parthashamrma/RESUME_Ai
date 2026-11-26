import React from 'react';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import { X, Shield, FileText, Mail, Lock } from 'lucide-react';

const CONTENT = {
  privacy: {
    icon: <Shield className="w-5 h-5 text-indigo" />,
    title: 'Privacy & Security Policy',
    body: [
      'Guest Mode analyses run strictly in memory — uploaded files and job descriptions are discarded immediately after generating your ATS report and are never written to our database.',
      'Authenticated users can optionally save up to 10 resumes to private Supabase cloud storage encrypted at rest and enforced via PostgreSQL Row-Level Security (RLS), meaning only your verified session can view, download, or delete your files.',
      'All file downloads use short-lived 300-second signed URLs, and permanent account deletion immediately purges your storage objects, database records, and authentication credentials.',
    ],
  },
  terms: {
    icon: <FileText className="w-5 h-5 text-indigo" />,
    title: 'Terms of Use',
    body: [
      'ResumeAI provides AI-assisted resume scoring, keyword alignment insights, and cover letter drafting for informational career preparation purposes.',
      'Please review all AI-generated bullet rewrites and cover letters carefully before submitting applications to ensure factual accuracy regarding your experience.',
      'Service usage is subject to fair-use rate limits (15 analyses/hour for guests; 60 analyses/hour for authenticated accounts) and a 4MB maximum upload limit (PDF or DOCX).',
    ],
  },
  contact: {
    icon: <Mail className="w-5 h-5 text-indigo" />,
    title: 'Support & Feedback',
    body: [
      'Having trouble parsing a PDF or DOCX resume? Make sure your file is 4MB or less, not password-protected, and contains selectable text rather than scanned images.',
      'For best ATS accuracy, paste the full target job description including required skills, years of experience, and role responsibilities.',
      'Need to manage your stored data or delete your account? Sign in and visit your Dashboard anytime.',
    ],
  },
};

const InfoModal = ({ topic, onClose }) => {
  const data = topic ? CONTENT[topic] : null;

  return (
    <AnimatePresence>
      {data && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
          onClick={onClose}
        >
          <Motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl border border-gray-100 space-y-5"
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center">
                  {data.icon}
                </div>
                <h3 className="text-base font-bold text-slate-900">{data.title}</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {data.body.map((paragraph, idx) => (
                <p key={idx} className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {paragraph}
                </p>
              ))}
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-gray-100">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                <Lock className="w-3.5 h-3.5 text-green-500" />
                RLS Protected • ResumeAI
              </span>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-indigo text-white text-xs font-semibold rounded-xl hover:bg-indigo-600 transition-colors"
              >
                Got it
              </button>
            </div>
          </Motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default InfoModal;
