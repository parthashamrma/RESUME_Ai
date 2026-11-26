import axios from 'axios';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  MAX_COMPARE_UPLOAD_BYTES,
  extractZodMessage,
  fileValidationSchema,
  jobDescriptionSchema,
  renameResumeSchema,
} from '../utils/validators';

// Default to same-origin /api (handled by Vercel rewrites in prod & Vite proxy locally)
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

// -----------------------------------------------------------------------------
// Centralized Axios Client Configuration
// -----------------------------------------------------------------------------
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000, // 120 seconds timeout to safely accommodate comprehensive AI generation
  headers: {
    'X-Requested-With': 'XMLHttpRequest',
  },
});

// Request Interceptor: Attach Supabase JWT Bearer token if session exists
apiClient.interceptors.request.use(
  async (config) => {
    try {
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // Proceed without token (guest mode)
    }
    return config;
  },
  (error) => Promise.reject(normalizeApiError(error))
);

// Response Interceptor: Safe retry mechanism for idempotent GET/HEAD/OPTIONS requests only
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error?.config;
    const isSafeMethod =
      config && ['get', 'head', 'options'].includes(config.method?.toLowerCase());

    if (config && isSafeMethod && typeof config._retryCount !== 'number') {
      config._retryCount = 0;
    }

    if (
      config &&
      isSafeMethod &&
      config._retryCount < 2 &&
      (!error.response || (error.response.status >= 500 && error.response.status !== 501))
    ) {
      config._retryCount += 1;
      const delay = Math.pow(2, config._retryCount) * 500;
      await new Promise((resolve) => setTimeout(resolve, delay));
      return apiClient(config);
    }

    return Promise.reject(normalizeApiError(error));
  }
);

function stringifyErrorDetail(rawDetail) {
  if (!rawDetail) return '';
  if (typeof rawDetail === 'string') return rawDetail;
  if (Array.isArray(rawDetail)) {
    const first = rawDetail[0];
    if (typeof first === 'string') return first;
    if (first && typeof first === 'object') {
      return first.msg || first.message || first.error || JSON.stringify(first);
    }
  }
  if (typeof rawDetail === 'object') {
    return rawDetail.error || rawDetail.message || JSON.stringify(rawDetail);
  }
  return String(rawDetail);
}

// Helper to normalize any error into consistent { error: string, code: string, status: number }
export function normalizeApiError(error) {
  if (axios.isCancel(error) || error?.code === 'ERR_CANCELED') {
    return {
      error: 'Request was cancelled.',
      code: 'REQUEST_CANCELLED',
      status: 0,
    };
  }

  if (error?.response?.data) {
    const data = error.response.data;
    if (typeof data === 'object' && !(data instanceof Blob)) {
      const message =
        stringifyErrorDetail(data.error) ||
        stringifyErrorDetail(data.detail) ||
        'An unexpected server error occurred.';
      return {
        error: message,
        code: data.code || `HTTP_${error.response.status}`,
        status: error.response.status,
      };
    }
    if (typeof data === 'string' && data.trim()) {
      return {
        error: data.trim(),
        code: `HTTP_${error.response.status}`,
        status: error.response.status,
      };
    }
  }

  if (error?.code === 'ECONNABORTED' || error?.message?.includes('timeout')) {
    return {
      error: 'The request timed out. Please check your network and try again.',
      code: 'REQUEST_TIMEOUT',
      status: 408,
    };
  }

  return {
    error: error?.message || 'Network request failed. Ensure the server is online.',
    code: 'NETWORK_ERROR',
    status: 0,
  };
}

function validateAnalyzeInputs(file, jobDescription) {
  const fileValidation = fileValidationSchema.safeParse({
    size: file?.size ?? 0,
    type: file?.type || '',
    name: file?.name || '',
  });
  if (!fileValidation.success) {
    throw {
      error: extractZodMessage(fileValidation.error, 'Invalid file format.'),
      code: 'VALIDATION_ERROR',
    };
  }

  const jdValidation = jobDescriptionSchema.safeParse(jobDescription);
  if (!jdValidation.success) {
    throw {
      error: extractZodMessage(jdValidation.error, 'Invalid job description.'),
      code: 'VALIDATION_ERROR',
    };
  }
}

// -----------------------------------------------------------------------------
// Centralized API Service Methods
// -----------------------------------------------------------------------------
export const api = {
  /**
   * Run AI analysis on resume file and job description
   */
  async analyzeResume({ file, jobDescription, onUploadProgress, signal }) {
    validateAnalyzeInputs(file, jobDescription);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('job_description', jobDescription.trim());

    const response = await apiClient.post('/analyze', formData, {
      onUploadProgress,
      signal,
    });

    return response.data;
  },

  /**
   * Generate a tailored cover letter for the analyzed resume & job description
   */
  async generateCoverLetter({
    file,
    jobDescription,
    tone = 'professional',
    candidateName = '',
    signal,
  }) {
    validateAnalyzeInputs(file, jobDescription);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('job_description', jobDescription.trim());
    formData.append('tone', tone);
    if (candidateName?.trim()) {
      formData.append('candidate_name', candidateName.trim());
    }

    const response = await apiClient.post('/generate-cover-letter', formData, {
      signal,
    });

    return response.data;
  },

  /**
   * Compare two resume files side-by-side against one job description
   */
  async compareResumes({ fileA, fileB, jobDescription, onUploadProgress, signal }) {
    validateAnalyzeInputs(fileA, jobDescription);
    validateAnalyzeInputs(fileB, jobDescription);

    if ((fileA?.size ?? 0) + (fileB?.size ?? 0) > MAX_COMPARE_UPLOAD_BYTES) {
      throw {
        error: 'Combined size of both resumes must be 4MB or less.',
        code: 'VALIDATION_ERROR',
      };
    }

    const formData = new FormData();
    formData.append('file_a', fileA);
    formData.append('file_b', fileB);
    formData.append('job_description', jobDescription.trim());

    const response = await apiClient.post('/compare', formData, {
      onUploadProgress,
      signal,
    });

    return response.data;
  },

  /**
   * Save analyzed resume and file to Supabase (Logged-in users only)
   */
  async saveResume({ file, fileName, analysisResult, mimeType, fileSize }) {
    if (!isSupabaseConfigured) {
      throw {
        error: 'Supabase storage is not configured. Please add Supabase credentials.',
        code: 'STORAGE_NOT_CONFIGURED',
      };
    }

    const { data: authData } = await supabase.auth.getUser();
    const user = authData?.user;
    if (!user) {
      throw {
        error: 'You must be logged in to save resumes.',
        code: 'UNAUTHORIZED',
      };
    }

    const ext = fileName?.split('.').pop()?.toLowerCase() || 'pdf';
    const uniqueId = crypto.randomUUID();
    const filePath = `${user.id}/${uniqueId}.${ext}`;
    const resolvedMime =
      mimeType ||
      file?.type ||
      (ext === 'docx'
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : 'application/pdf');

    // 1. Upload file to Supabase private storage bucket 'resumes'
    const { error: uploadError } = await supabase.storage
      .from('resumes')
      .upload(filePath, file, {
        contentType: resolvedMime,
        upsert: false,
      });

    if (uploadError) {
      throw {
        error: uploadError.message || 'Failed to upload resume file to secure storage.',
        code: 'STORAGE_UPLOAD_FAILED',
      };
    }

    // 2. Insert record into 'resumes' table
    const { data: insertedRecord, error: dbError } = await supabase
      .from('resumes')
      .insert({
        user_id: user.id,
        file_name: fileName || file?.name || 'resume.pdf',
        file_path: filePath,
        file_size: fileSize || file?.size || 0,
        mime_type: resolvedMime,
        analysis_result: analysisResult,
      })
      .select()
      .single();

    if (dbError) {
      // Rollback storage file if database insert failed
      await supabase.storage.from('resumes').remove([filePath]);
      const isQuotaError =
        dbError.code === '23514' ||
        dbError.message?.toLowerCase().includes('maximum 10');
      throw {
        error: isQuotaError
          ? 'Storage limit reached (10/10 saved resumes). Delete an older resume in My Resumes to save this one.'
          : dbError.message || 'Failed to save resume record.',
        code: isQuotaError ? 'RESUME_LIMIT_REACHED' : 'DATABASE_INSERT_FAILED',
      };
    }

    return insertedRecord;
  },

  /**
   * Fetch all saved resumes for the authenticated user
   */
  async getSavedResumes() {
    if (!isSupabaseConfigured) return [];

    const { data, error } = await supabase
      .from('resumes')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      throw {
        error: error.message || 'Could not load your saved resumes.',
        code: 'FETCH_RESUMES_FAILED',
      };
    }

    return data || [];
  },

  /**
   * Generate short-lived signed URL for downloading a resume file (expires in 300 seconds)
   */
  async getResumeDownloadUrl(filePath, expiresIn = 300) {
    if (!isSupabaseConfigured || !filePath) return null;

    const { data, error } = await supabase.storage
      .from('resumes')
      .createSignedUrl(filePath, expiresIn);

    if (error) {
      throw {
        error: error.message || 'Could not generate secure download link.',
        code: 'SIGNED_URL_FAILED',
      };
    }

    return data.signedUrl;
  },

  /**
   * Rename a saved resume record
   */
  async renameResume(id, newFileName) {
    const validation = renameResumeSchema.safeParse({ fileName: newFileName });
    if (!validation.success) {
      throw {
        error: extractZodMessage(validation.error, 'Invalid file name.'),
        code: 'VALIDATION_ERROR',
      };
    }

    const { data, error } = await supabase
      .from('resumes')
      .update({ file_name: newFileName.trim() })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      throw {
        error: error.message || 'Failed to rename resume.',
        code: 'RENAME_FAILED',
      };
    }

    return data;
  },

  /**
   * Delete a saved resume storage file first (no orphaned files) and then its DB record
   */
  async deleteResume(id, filePath) {
    if (filePath) {
      const { error: storageError } = await supabase.storage
        .from('resumes')
        .remove([filePath]);
      if (
        storageError &&
        !storageError.message?.toLowerCase().includes('not found')
      ) {
        throw {
          error: storageError.message || 'Failed to delete resume file from storage.',
          code: 'STORAGE_DELETE_FAILED',
        };
      }
    }

    const { error: dbError } = await supabase.from('resumes').delete().eq('id', id);
    if (dbError) {
      throw {
        error: dbError.message || 'Failed to delete resume record.',
        code: 'DELETE_RECORD_FAILED',
      };
    }

    return true;
  },

  /**
   * Permanent account and all data deletion via backend server route
   */
  async deleteUserAccount() {
    const response = await apiClient.delete('/account');
    await supabase.auth.signOut({ scope: 'local' });
    return response.data;
  },
};
