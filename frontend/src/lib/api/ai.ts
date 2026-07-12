import { apiClient } from "./client";

const POLL_INTERVAL = 2000;
const POLL_MAX = 60;

async function pollTask(taskId: string): Promise<unknown> {
  for (let i = 0; i < POLL_MAX; i++) {
    await new Promise((r) => setTimeout(r, POLL_INTERVAL));
    const { data } = await apiClient.get(`/ai/tasks/${taskId}`);
    const task = data.data;
    if (task.status === "completed") return task.result;
    if (task.status === "failed") throw new Error(task.error ?? "AI task failed");
  }
  throw new Error("AI task timed out");
}

export const aiApi = {
  // Candidate AI
  extractResume: async (payload: { resumeId?: string; documentId?: string; fileId?: string; title?: string; setPrimary?: boolean }) => {
    const { data } = await apiClient.post("/ai/resumes/extract", payload);
    const result = data.data;
    if (result?.taskId) return pollTask(result.taskId);
    return result;
  },
  analyzeResume: async (payload: { resumeId: string }) => {
    const { data } = await apiClient.post("/ai/resumes/analyze", payload);
    const result = data.data;
    if (result?.taskId) return pollTask(result.taskId);
    return result;
  },
  matchJobs: async (payload: { resumeId: string; filters?: Record<string, unknown>; limit?: number }) => {
    const { data } = await apiClient.post("/ai/jobs/match", payload, { timeout: 120000 });
    return data.data;
  },
  generateInterview: async (payload: { candidateId?: string; resumeId?: string; jobId?: string; focusAreas?: string[]; difficulty?: "easy" | "medium" | "hard"; questionCount?: number }) => {
    const { data } = await apiClient.post("/ai/interviews/generate", payload, { timeout: 120000 });
    return data.data;
  },
  evaluateMockInterview: async (payload: { sessionId: string; questionId: string; question: string; transcript: string }) => {
    const { data } = await apiClient.post("/ai/interviews/mock/evaluate", {
      interviewSessionId: payload.sessionId,
      questionId: payload.questionId,
      question: payload.question,
      answer: payload.transcript
    }, { timeout: 60000 });
    return data.data;
  },
  candidateChat: async (payload: { message: string; conversationId?: string }) => {
    const { data } = await apiClient.post("/ai/candidate/chat", payload);
    return data.data;
  },

  // Recruiter AI
  scoreCandidates: async (payload: { jobId: string; candidateIds?: string[] }) => {
    const { data } = await apiClient.post("/ai/candidates/score", payload, { timeout: 120000 });
    const result = data.data;
    if (result?.taskId) return pollTask(result.taskId);
    return result;
  },
  recruiterChat: async (payload: { message: string; conversationId?: string; context?: Record<string, unknown> }) => {
    const { data } = await apiClient.post("/ai/recruiter/chat", payload, { timeout: 120000 });
    return data.data;
  },
  deepAgentChat: async (payload: { message: string; threadId?: string; context?: Record<string, unknown> }) => {
    const { data } = await apiClient.post("/ai/deep-agent/chat", payload, { timeout: 180000 });
    return data.data;
  },
  clearDeepAgentHistory: async () => {
    const { data } = await apiClient.delete("/ai/deep-agent/history");
    return data.data;
  },

  // Task polling
  getTask: async (taskId: string) => {
    const { data } = await apiClient.get(`/ai/tasks/${taskId}`);
    return data.data;
  },
};
