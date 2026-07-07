import { apiClient } from "./client";
import { normalizeApplication, normalizeSavedJob } from "./normalizers";

export const candidateApi = {
  // Profile
  getProfile: async () => {
    const { data } = await apiClient.get("/candidate/profile");
    return data.data;
  },
  updateProfile: async (payload: Record<string, unknown>) => {
    const { data } = await apiClient.patch("/candidate/profile", payload);
    return data.data;
  },

  // Resumes
  listResumes: async () => {
    const { data } = await apiClient.get("/candidate/resumes");
    return data.data;
  },
  createResume: async (payload: Record<string, unknown>) => {
    const { data } = await apiClient.post("/candidate/resumes", payload);
    return data.data;
  },
  getResume: async (resumeId: string) => {
    const { data } = await apiClient.get(`/candidate/resumes/${resumeId}`);
    return data.data;
  },
  updateResume: async (resumeId: string, payload: Record<string, unknown>) => {
    const { data } = await apiClient.patch(`/candidate/resumes/${resumeId}`, payload);
    return data.data;
  },
  deleteResume: async (resumeId: string) => {
    const { data } = await apiClient.delete(`/candidate/resumes/${resumeId}`);
    return data.data;
  },
  setPrimaryResume: async (resumeId: string) => {
    const { data } = await apiClient.post(`/candidate/resumes/${resumeId}/set-primary`);
    return data.data;
  },

  // Applications
  listApplications: async () => {
    const { data } = await apiClient.get("/candidate/applications");
    return Array.isArray(data.data) ? data.data.map(normalizeApplication) : [];
  },
  updateApplication: async (applicationId: string, payload: Record<string, unknown>) => {
    const { data } = await apiClient.patch(`/candidate/applications/${applicationId}`, payload);
    return data.data;
  },
  withdrawApplication: async (applicationId: string) => {
    const { data } = await apiClient.post(`/candidate/applications/${applicationId}/withdraw`);
    return data.data;
  },

  // Saved Jobs
  listSavedJobs: async () => {
    const { data } = await apiClient.get("/candidate/saved-jobs");
    return Array.isArray(data.data) ? data.data.map(normalizeSavedJob) : [];
  },
  unsaveJob: async (jobId: string) => {
    const { data } = await apiClient.delete(`/candidate/saved-jobs/${jobId}`);
    return data.data;
  },
};
