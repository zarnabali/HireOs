import { apiClient } from "./client";
import { normalizeApplicant, normalizeCompany, normalizeJob, normalizePaginatedJobs, normalizeRecruiterJobsResponse } from "./normalizers";

export interface JobSearchParams {
  page?: number;
  limit?: number;
  q?: string;
  location?: string;
  remoteType?: "onsite" | "hybrid" | "remote";
  employmentType?: "full_time" | "part_time" | "contract" | "internship";
  seniority?: "intern" | "junior" | "mid" | "senior" | "lead" | "principal";
  minSalary?: number;
  skill?: string;
}

export const recruiterApi = {
  // Profile
  getProfile: async () => {
    const { data } = await apiClient.get("/recruiter/profile");
    return data.data;
  },
  updateProfile: async (payload: Record<string, unknown>) => {
    const { data } = await apiClient.patch("/recruiter/profile", payload);
    return data.data;
  },

  // Companies
  listCompanies: async () => {
    const { data } = await apiClient.get("/recruiter/companies");
    return Array.isArray(data.data) ? data.data.map(normalizeCompany) : [];
  },
  updateCompany: async (companyId: string, payload: Record<string, unknown>) => {
    const { data } = await apiClient.patch(`/recruiter/companies/${companyId}`, payload);
    return data.data;
  },

  // Jobs
  listJobs: async (params?: { page?: number; limit?: number; companyId?: string; status?: string }) => {
    const { data } = await apiClient.get("/recruiter/jobs", { params });
    return normalizeRecruiterJobsResponse(data);
  },
  createJob: async (payload: Record<string, unknown>) => {
    const { data } = await apiClient.post("/recruiter/jobs", payload);
    return data.data;
  },
  updateJob: async (jobId: string, payload: Record<string, unknown>) => {
    const { data } = await apiClient.patch(`/recruiter/jobs/${jobId}`, payload);
    return data.data;
  },
  publishJob: async (jobId: string) => {
    const { data } = await apiClient.post(`/recruiter/jobs/${jobId}/publish`);
    return data.data;
  },
  pauseJob: async (jobId: string) => {
    const { data } = await apiClient.post(`/recruiter/jobs/${jobId}/pause`);
    return data.data;
  },
  closeJob: async (jobId: string) => {
    const { data } = await apiClient.post(`/recruiter/jobs/${jobId}/close`);
    return data.data;
  },
  deleteJob: async (jobId: string) => {
    const { data } = await apiClient.delete(`/recruiter/jobs/${jobId}`);
    return data.data;
  },

  // Applicants
  listApplicants: async (jobId: string) => {
    const { data } = await apiClient.get(`/recruiter/jobs/${jobId}/applicants`);
    return Array.isArray(data.data) ? data.data.map(normalizeApplicant) : [];
  },
  updateApplicationStatus: async (applicationId: string, payload: Record<string, unknown>) => {
    const { data } = await apiClient.patch(`/recruiter/applications/${applicationId}`, payload);
    return data.data;
  },
};

export const jobsApi = {
  listOpenJobs: async (params?: JobSearchParams) => {
    const { data } = await apiClient.get("/jobs", { params });
    return normalizePaginatedJobs(data);
  },
  getJob: async (jobId: string) => {
    const { data } = await apiClient.get(`/jobs/${jobId}`);
    return normalizeJob(data.data);
  },
  applyToJob: async (jobId: string, payload: { resumeId?: string; coverLetter?: string }) => {
    const { data } = await apiClient.post(`/jobs/${jobId}/apply`, payload);
    return data.data;
  },
  saveJob: async (jobId: string) => {
    const { data } = await apiClient.post(`/jobs/${jobId}/save`);
    return data.data;
  },
};
