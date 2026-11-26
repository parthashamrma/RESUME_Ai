import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
import { useAuth } from '../context/useAuth';
import InfoModal from './InfoModal';
import {
  ArrowRight,
  Sparkles,
  Shield,
  Zap,
  Target,
  FileText,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  TrendingUp,
  Award,
  Brain,
  Clock,
  Lock,
  Quote,
  Star,
} from 'lucide-react';

const LandingPage = ({ onStartAnalyzing }) => {
  const { user } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [infoTopic, setInfoTopic] = useState(null);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 50);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const fadeInUp = {
    initial: { opacity: 0, y: 30 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] },
  };

  const staggerContainer = {
    animate: {
      transition: {
        staggerChildren: 0.1,
      },
    },
  };

  const features = [
    {
      icon: <Brain className="w-6 h-6" />,
      title: 'AI-Powered Analysis',
      description:
        'Neural engine evaluates role alignment, technical depth, and bullet impact the way recruiters and hiring managers do.',
    },
    {
      icon: <Target className="w-6 h-6" />,
      title: 'ATS Optimization',
      description:
        'Bypass Applicant Tracking Systems with matched vs. missing keyword analysis, contact audits, and bullet rewrites.',
    },
    {
      icon: <BarChart3 className="w-6 h-6" />,
      title: 'Multi-Metric Scorecard',
      description:
        'Get transparent category breakdowns across keywords, skills, experience relevance, and formatting quality.',
    },
    {
      icon: <Zap className="w-6 h-6" />,
      title: 'Cover Letter & Interview Prep',
      description:
        'Generate tailored cover letters in 3 tones and practice likely interview questions from your scan gaps.',
    },
    {
      icon: <Shield className="w-6 h-6" />,
      title: 'Private & RLS Encrypted',
      description:
        'Guest scans run purely in memory. Signed-in users store up to 10 resumes protected by Row-Level Security.',
    },
    {
      icon: <Award className="w-6 h-6" />,
      title: 'A/B Resume Comparison',
      description:
        'Test two resume drafts side-by-side against a target job description to ship your highest-scoring version.',
    },
  ];

  const steps = [
    {
      number: '01',
      title: 'Upload Resume',
      description:
        'Drag and drop your PDF or DOCX resume (up to 4MB) with full table and header extraction.',
    },
    {
      number: '02',
      title: 'Paste Job Description',
      description:
        'Copy and paste the job posting you are targeting for precise compatibility and keyword gap analysis.',
    },
    {
      number: '03',
      title: 'Optimize & Export',
      description:
        'Apply bullet rewrites, draft a tailored cover letter, and export a color-coded PDF scorecard.',
    },
  ];

  const testimonials = [
    {
      quote:
        'Seeing the exact missing keywords and quantified bullet rewrites took my ATS match from 54% to 88%. I booked four interviews within two weeks.',
      name: 'Ananya Sharma',
      role: 'Senior Product Engineer',
      rating: 5,
    },
    {
      quote:
        'A/B comparing my generalist resume against a backend-focused draft showed me immediately which projects actually mattered to recruiters.',
      name: 'Marcus Chen',
      role: 'Staff Backend Developer',
      rating: 5,
    },
    {
      quote:
        'The cover letter generator plus targeted interview questions cut my application prep time in half without sounding generic.',
      name: 'Elena Rodriguez',
      role: 'Data & Analytics Lead',
      rating: 5,
    },
  ];

  return (
    <div className="min-h-screen bg-white overflow-x-hidden">
      {/* Navigation */}
      <Motion.nav
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          scrolled ? 'bg-white/90 backdrop-blur-md shadow-sm' : 'bg-transparent'
        }`}
        initial={{ y: -100 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-indigo flex items-center justify-center text-white shadow-lg shadow-indigo/25">
              <Target className="w-5 h-5 stroke-[2.5px]" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              Resume<span className="text-indigo">AI</span>
            </span>
          </div>

          <div className="hidden md:flex items-center gap-8">
            <a
              href="#features"
              className="text-sm font-medium text-slate-600 hover:text-indigo transition-colors"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="text-sm font-medium text-slate-600 hover:text-indigo transition-colors"
            >
              How It Works
            </a>
            <a
              href="#testimonials"
              className="text-sm font-medium text-slate-600 hover:text-indigo transition-colors"
            >
              Testimonials
            </a>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {user ? (
              <Link
                to="/dashboard"
                className="inline-flex text-xs font-semibold text-slate-700 hover:text-indigo px-3 py-2 rounded-xl transition-colors"
              >
                Dashboard
              </Link>
            ) : (
              <Link
                to="/login"
                className="inline-flex text-xs font-semibold text-slate-700 hover:text-indigo px-3 py-2 rounded-xl transition-colors"
              >
                Sign In
              </Link>
            )}

            <Motion.button
              type="button"
              onClick={onStartAnalyzing}
              className="flex items-center gap-2 px-4 sm:px-5 py-2.5 bg-indigo text-white rounded-full font-semibold text-xs sm:text-sm shadow-lg shadow-indigo/25 hover:bg-indigo-600 transition-all"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              Analyze Resume
              <ArrowRight className="w-4 h-4" />
            </Motion.button>
          </div>
        </div>
      </Motion.nav>

      {/* Hero Section */}
      <section className="relative pt-32 pb-20 lg:pt-40 lg:pb-32 overflow-hidden">
        <div className="absolute inset-0 -z-10">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[1000px] h-[600px] bg-gradient-to-b from-indigo-50/80 to-transparent rounded-full blur-3xl" />
          <div className="absolute top-20 right-0 w-[500px] h-[500px] bg-purple-50/50 rounded-full blur-[100px]" />
          <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-blue-50/50 rounded-full blur-[80px]" />
        </div>

        <div className="max-w-7xl mx-auto px-6">
          <div className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-center">
            <Motion.div
              initial="initial"
              animate="animate"
              variants={staggerContainer}
              className="text-center lg:text-left"
            >
              <Motion.div
                variants={fadeInUp}
                className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-50 rounded-full mb-6"
              >
                <Sparkles className="w-4 h-4 text-indigo" />
                <span className="text-sm font-semibold text-indigo">AI-Powered Resume Analysis</span>
              </Motion.div>

              <Motion.h1
                variants={fadeInUp}
                className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.1] mb-6"
              >
                Land your dream job with an{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo to-purple-600">
                  ATS-optimized
                </span>{' '}
                resume
              </Motion.h1>

              <Motion.p
                variants={fadeInUp}
                className="text-lg text-slate-600 leading-relaxed mb-8 max-w-xl mx-auto lg:mx-0"
              >
                Analyze your PDF or DOCX resume against any job description for instant ATS scoring, bullet rewrites, cover letter drafting, and interview prep.
              </Motion.p>

              <Motion.div
                variants={fadeInUp}
                className="flex flex-col sm:flex-row items-center gap-4 justify-center lg:justify-start"
              >
                <Motion.button
                  type="button"
                  onClick={onStartAnalyzing}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-8 py-4 bg-indigo text-white rounded-2xl font-bold text-lg shadow-xl shadow-indigo/25 hover:bg-indigo-600 transition-all"
                  whileHover={{ scale: 1.02, y: -2 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <Sparkles className="w-5 h-5" />
                  Analyze My Resume
                </Motion.button>

                <a
                  href="#how-it-works"
                  className="flex items-center gap-2 px-6 py-4 text-slate-600 font-semibold hover:text-indigo transition-colors"
                >
                  See How It Works
                  <ChevronRight className="w-4 h-4" />
                </a>
              </Motion.div>

              <Motion.div
                variants={fadeInUp}
                className="flex flex-wrap items-center gap-6 mt-10 justify-center lg:justify-start"
              >
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <CheckCircle2 className="w-4 h-4 text-green-500" />
                  Free guest scans
                </div>
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <CheckCircle2 className="w-4 h-4 text-green-500" />
                  PDF &amp; DOCX support
                </div>
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <CheckCircle2 className="w-4 h-4 text-green-500" />
                  Instant results
                </div>
              </Motion.div>
            </Motion.div>

            <Motion.div
              initial={{ opacity: 0, scale: 0.9, x: 50 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              transition={{ duration: 0.8, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative"
            >
              <div className="relative bg-white rounded-3xl shadow-2xl shadow-slate-200/50 border border-slate-100 p-6 md:p-8 pb-12 md:pb-14">
                <div className="absolute -top-3 -right-3 bg-green-500 text-white px-4 py-1.5 rounded-full text-sm font-bold shadow-lg">
                  92% Match
                </div>

                <div className="flex items-center gap-3 mb-6">
                  <div className="w-12 h-12 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo">
                    <FileText className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900">Resume Analysis</h3>
                    <p className="text-sm text-slate-500">Software Engineer Position</p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                    <span className="text-sm font-medium text-slate-600">ATS Score</span>
                    <div className="flex items-center gap-2">
                      <div className="w-24 h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div className="w-[92%] h-full bg-gradient-to-r from-indigo to-purple-500 rounded-full" />
                      </div>
                      <span className="text-sm font-bold text-slate-900">92%</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 bg-green-50 rounded-xl border border-green-100">
                      <div className="flex items-center gap-2 mb-1">
                        <CheckCircle2 className="w-4 h-4 text-green-600" />
                        <span className="text-xs font-bold text-green-700 uppercase">Strengths</span>
                      </div>
                      <p className="text-sm text-green-800">Strong technical skills match</p>
                    </div>
                    <div className="p-3 bg-amber-50 rounded-xl border border-amber-100">
                      <div className="flex items-center gap-2 mb-1">
                        <TrendingUp className="w-4 h-4 text-amber-600" />
                        <span className="text-xs font-bold text-amber-700 uppercase">Gaps</span>
                      </div>
                      <p className="text-sm text-amber-800">Add cloud certifications</p>
                    </div>
                  </div>

                  <div className="p-4 bg-indigo-50 rounded-xl">
                    <div className="flex items-center gap-2 mb-2">
                      <Sparkles className="w-4 h-4 text-indigo" />
                      <span className="text-xs font-bold text-indigo uppercase">AI Recommendation</span>
                    </div>
                    <p className="text-sm text-slate-700">
                      &ldquo;Consider highlighting Kubernetes deployments and quantifying API latency reductions.&rdquo;
                    </p>
                  </div>
                </div>
              </div>

              <Motion.div
                className="hidden sm:block absolute -bottom-8 -left-4 bg-white rounded-2xl shadow-xl p-4 border border-slate-100"
                animate={{ y: [0, -6, 0] }}
                transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center">
                    <TrendingUp className="w-5 h-5 text-green-600" />
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Interview Rate</p>
                    <p className="text-lg font-bold text-slate-900">+147%</p>
                  </div>
                </div>
              </Motion.div>
            </Motion.div>
          </div>
        </div>
      </section>

      {/* Stats Section */}
      <section className="py-16 bg-slate-50 border-y border-slate-100">
        <div className="max-w-7xl mx-auto px-6">
          <Motion.div
            className="grid grid-cols-2 md:grid-cols-4 gap-8"
            initial="initial"
            whileInView="animate"
            viewport={{ once: true }}
            variants={staggerContainer}
          >
            {[
              { value: 'PDF + DOCX', label: 'Format Support' },
              { value: '4-Axis', label: 'Score Breakdown' },
              { value: 'RLS', label: 'Private Cloud Storage' },
              { value: '<30s', label: 'Avg. Analysis Time' },
            ].map((stat, index) => (
              <Motion.div key={index} variants={fadeInUp} className="text-center">
                <p className="text-3xl md:text-4xl font-extrabold text-slate-900 mb-1">{stat.value}</p>
                <p className="text-sm font-medium text-slate-500">{stat.label}</p>
              </Motion.div>
            ))}
          </Motion.div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-24 lg:py-32">
        <div className="max-w-7xl mx-auto px-6">
          <Motion.div
            className="text-center max-w-3xl mx-auto mb-16"
            initial="initial"
            whileInView="animate"
            viewport={{ once: true }}
            variants={staggerContainer}
          >
            <Motion.div
              variants={fadeInUp}
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-50 rounded-full mb-4"
            >
              <Zap className="w-4 h-4 text-indigo" />
              <span className="text-sm font-semibold text-indigo">Powerful Features</span>
            </Motion.div>
            <Motion.h2
              variants={fadeInUp}
              className="text-3xl md:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 mb-4"
            >
              Everything you need to land interviews
            </Motion.h2>
            <Motion.p variants={fadeInUp} className="text-lg text-slate-600">
              Our AI-powered platform provides end-to-end resume diagnostics, rewrites, and job prep.
            </Motion.p>
          </Motion.div>

          <Motion.div
            className="grid md:grid-cols-2 lg:grid-cols-3 gap-6"
            initial="initial"
            whileInView="animate"
            viewport={{ once: true }}
            variants={staggerContainer}
          >
            {features.map((feature, index) => (
              <Motion.div
                key={index}
                variants={fadeInUp}
                className="group p-8 bg-white rounded-3xl border border-slate-100 shadow-sm hover:shadow-xl hover:border-indigo-100 transition-all duration-300"
              >
                <div className="w-14 h-14 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo mb-6 group-hover:scale-110 transition-transform">
                  {feature.icon}
                </div>
                <h3 className="text-xl font-bold text-slate-900 mb-3">{feature.title}</h3>
                <p className="text-slate-600 leading-relaxed">{feature.description}</p>
              </Motion.div>
            ))}
          </Motion.div>
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" className="py-24 bg-slate-50">
        <div className="max-w-7xl mx-auto px-6">
          <Motion.div
            className="text-center max-w-3xl mx-auto mb-16"
            initial="initial"
            whileInView="animate"
            viewport={{ once: true }}
            variants={staggerContainer}
          >
            <Motion.div
              variants={fadeInUp}
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-50 rounded-full mb-4"
            >
              <Clock className="w-4 h-4 text-indigo" />
              <span className="text-sm font-semibold text-indigo">Simple Process</span>
            </Motion.div>
            <Motion.h2
              variants={fadeInUp}
              className="text-3xl md:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 mb-4"
            >
              Three steps to success
            </Motion.h2>
            <Motion.p variants={fadeInUp} className="text-lg text-slate-600">
              Get your resume analyzed and tailored in under 2 minutes
            </Motion.p>
          </Motion.div>

          <Motion.div
            className="grid md:grid-cols-3 gap-8"
            initial="initial"
            whileInView="animate"
            viewport={{ once: true }}
            variants={staggerContainer}
          >
            {steps.map((step, index) => (
              <Motion.div key={index} variants={fadeInUp} className="relative">
                <div className="bg-white rounded-3xl p-8 border border-slate-100 shadow-sm h-full">
                  <span className="text-5xl font-extrabold text-indigo/10">{step.number}</span>
                  <h3 className="text-xl font-bold text-slate-900 mt-4 mb-3">{step.title}</h3>
                  <p className="text-slate-600 leading-relaxed">{step.description}</p>
                </div>
                {index < steps.length - 1 && (
                  <div className="hidden md:block absolute top-1/2 -right-4 transform -translate-y-1/2 z-10">
                    <ArrowRight className="w-8 h-8 text-slate-300" />
                  </div>
                )}
              </Motion.div>
            ))}
          </Motion.div>

          <Motion.div
            className="mt-16 text-center"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <Motion.button
              type="button"
              onClick={onStartAnalyzing}
              className="inline-flex items-center gap-2 px-8 py-4 bg-indigo text-white rounded-2xl font-bold text-lg shadow-xl shadow-indigo/25 hover:bg-indigo-600 transition-all"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              Start Analyzing Now
              <ArrowRight className="w-5 h-5" />
            </Motion.button>
          </Motion.div>
        </div>
      </section>

      {/* Testimonials Section (Fixes #testimonials nav anchor) */}
      <section id="testimonials" className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-6">
          <Motion.div
            className="text-center max-w-3xl mx-auto mb-16"
            initial="initial"
            whileInView="animate"
            viewport={{ once: true }}
            variants={staggerContainer}
          >
            <Motion.div
              variants={fadeInUp}
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-50 rounded-full mb-4"
            >
              <Star className="w-4 h-4 text-indigo" />
              <span className="text-sm font-semibold text-indigo">Candidate Stories</span>
            </Motion.div>
            <Motion.h2
              variants={fadeInUp}
              className="text-3xl md:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 mb-4"
            >
              Built for real job searches
            </Motion.h2>
            <Motion.p variants={fadeInUp} className="text-lg text-slate-600">
              See how candidates turn ATS feedback into stronger applications.
            </Motion.p>
          </Motion.div>

          <div className="grid md:grid-cols-3 gap-6">
            {testimonials.map((t, idx) => (
              <div
                key={idx}
                className="p-8 bg-slate-50/70 rounded-3xl border border-slate-100 flex flex-col justify-between gap-6"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1 text-amber-400">
                      {Array.from({ length: t.rating }).map((_, sIdx) => (
                        <Star key={sIdx} className="w-4 h-4 fill-amber-400" />
                      ))}
                    </div>
                    <Quote className="w-5 h-5 text-indigo/30" />
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">&ldquo;{t.quote}&rdquo;</p>
                </div>

                <div className="pt-4 border-t border-slate-200/70">
                  <p className="text-sm font-bold text-slate-900">{t.name}</p>
                  <p className="text-xs font-medium text-slate-500">{t.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24 bg-indigo relative overflow-hidden">
        <div className="absolute inset-0">
          <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-br from-indigo to-purple-700" />
          <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-white/10 rounded-full blur-[100px]" />
          <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-white/5 rounded-full blur-[80px]" />
        </div>

        <div className="max-w-4xl mx-auto px-6 text-center relative z-10">
          <Motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-extrabold text-white mb-6">
              Ready to boost your interview chances?
            </h2>
            <p className="text-lg text-indigo-100 mb-10 max-w-2xl mx-auto">
              Upload your resume, compare revisions, generate a tailored cover letter, and get instant ATS scoring.
            </p>

            <Motion.button
              type="button"
              onClick={onStartAnalyzing}
              className="inline-flex items-center gap-2 px-10 py-5 bg-white text-indigo rounded-2xl font-bold text-lg shadow-xl hover:bg-slate-50 transition-all"
              whileHover={{ scale: 1.02, y: -2 }}
              whileTap={{ scale: 0.98 }}
            >
              <Sparkles className="w-5 h-5" />
              Analyze My Resume Free
            </Motion.button>

            <div className="flex flex-wrap items-center justify-center gap-6 mt-8">
              <div className="flex items-center gap-2 text-indigo-200 text-sm">
                <Lock className="w-4 h-4" />
                Private &amp; Secure
              </div>
              <div className="flex items-center gap-2 text-indigo-200 text-sm">
                <Clock className="w-4 h-4" />
                Takes under 2 minutes
              </div>
              <div className="flex items-center gap-2 text-indigo-200 text-sm">
                <CheckCircle2 className="w-4 h-4" />
                PDF &amp; DOCX Ready
              </div>
            </div>
          </Motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 bg-slate-50 border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo flex items-center justify-center text-white">
                <Target className="w-4 h-4" />
              </div>
              <span className="text-sm font-bold text-slate-900">
                Resume<span className="text-indigo">AI</span>
              </span>
            </div>

            <p className="text-sm text-slate-500">
              © 2026 ResumeAI. Built with precision for job seekers worldwide.
            </p>

            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => setInfoTopic('privacy')}
                className="text-sm text-slate-500 hover:text-indigo transition-colors"
              >
                Privacy
              </button>
              <button
                type="button"
                onClick={() => setInfoTopic('terms')}
                className="text-sm text-slate-500 hover:text-indigo transition-colors"
              >
                Terms
              </button>
              <button
                type="button"
                onClick={() => setInfoTopic('contact')}
                className="text-sm text-slate-500 hover:text-indigo transition-colors"
              >
                Contact
              </button>
            </div>
          </div>
        </div>
      </footer>

      <InfoModal topic={infoTopic} onClose={() => setInfoTopic(null)} />
    </div>
  );
};

export default LandingPage;
