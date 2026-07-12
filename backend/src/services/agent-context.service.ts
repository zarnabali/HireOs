import { supabaseAdmin } from '../config/supabase';
import type { UserRole } from '../types/auth';
import { AppError } from '../utils/errors';

interface AgentActor {
  id: string;
  role: UserRole;
  companyIds: string[];
}

export class AgentContextService {
  static async getCandidateContext(candidateId: string) {
    const user = await this.requireUser(candidateId);
    if (user.role !== 'candidate' && user.role !== 'admin') {
      throw new AppError(403, 'AUTHORIZATION_ERROR', 'Requested user is not a candidate');
    }

    const { data: profile } = await supabaseAdmin
      .from('candidate_profiles')
      .select('headline, summary, location, desired_role, desired_salary_min, desired_salary_max, open_to_remote, portfolio_url, github_url, linkedin_url')
      .eq('user_id', candidateId)
      .maybeSingle();

    const { data: primaryResume } = await supabaseAdmin
      .from('resumes')
      .select('id, title, structured_data, document_id, is_primary, updated_at')
      .eq('candidate_id', candidateId)
      .eq('is_primary', true)
      .maybeSingle();

    const { data: resumes } = await supabaseAdmin
      .from('resumes')
      .select('id, title, is_primary, updated_at')
      .eq('candidate_id', candidateId)
      .order('updated_at', { ascending: false })
      .limit(10);

    const { data: applications } = await supabaseAdmin
      .from('applications')
      .select('id, status, created_at, job_id, jobs(id, title, description, required_skills, nice_to_have_skills, companies(id, name))')
      .eq('candidate_id', candidateId)
      .order('created_at', { ascending: false })
      .limit(20);

    const { data: openJobs } = await supabaseAdmin
      .from('jobs')
      .select('id, title, description, required_skills, nice_to_have_skills, seniority, department, location, remote_type, employment_type, min_salary, max_salary, companies(id, name, industry)')
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .limit(50);

    return {
      user: this.publicUser(user),
      profile: profile ?? {},
      primaryResume: {
        id: primaryResume?.id,
        title: primaryResume?.title,
        documentId: primaryResume?.document_id,
        structuredData: primaryResume?.structured_data ?? {},
        updatedAt: primaryResume?.updated_at
      },
      resumes: resumes ?? [],
      applications: applications ?? [],
      availableJobs: openJobs ?? []
    };
  }

  static async getRecruiterContext(recruiterId: string) {
    const recruiter = await this.requireUser(recruiterId);
    if (recruiter.role !== 'recruiter' && recruiter.role !== 'admin') {
      throw new AppError(403, 'AUTHORIZATION_ERROR', 'Requested user is not a recruiter');
    }

    const { data: profile } = await supabaseAdmin
      .from('recruiter_profiles')
      .select('title, phone, timezone, companies(id, name, website, industry, size_range, description)')
      .eq('user_id', recruiterId)
      .maybeSingle();

    const companyIds = await this.companyIdsForRecruiter(recruiterId, recruiter.role as UserRole);
    const { data: companies } = companyIds.length
      ? await supabaseAdmin.from('companies').select('id, name, website, industry, size_range, description').in('id', companyIds)
      : { data: [] };

    const { data: jobs } = companyIds.length
      ? await supabaseAdmin
          .from('jobs')
          .select('id, title, status, description, required_skills, nice_to_have_skills, seniority, department, location, remote_type, employment_type, company_id, created_at, companies(id, name, industry)')
          .in('company_id', companyIds)
          .order('created_at', { ascending: false })
          .limit(100)
      : { data: [] };

    const jobIds = (jobs ?? []).map((job) => job.id).filter((jobId): jobId is string => typeof jobId === 'string');
    const { data: applicants } = jobIds.length
      ? await supabaseAdmin
          .from('applications')
          .select('id, status, job_id, candidate_id, resume_id, created_at, users(id, email, full_name), resumes(id, title, structured_data)')
          .in('job_id', jobIds)
          .order('created_at', { ascending: false })
          .limit(100)
      : { data: [] };

    const enrichedApplicants = await this.enrichApplicationsWithPrimaryResumes(applicants ?? []);

    const applicantCountByJob = new Map<string, number>();
    for (const applicant of enrichedApplicants) {
      const jobId = String(applicant.job_id);
      applicantCountByJob.set(jobId, (applicantCountByJob.get(jobId) ?? 0) + 1);
    }

    return {
      recruiter: {
        ...this.publicUser(recruiter),
        profile: profile ?? {}
      },
      companyIds,
      companies: companies ?? [],
      jobs: (jobs ?? []).map((job) => ({
        ...job,
        applicantCount: applicantCountByJob.get(String(job.id)) ?? 0
      })),
      applicants: enrichedApplicants
    };
  }

  static async getJobDetail(jobId: string, actor: AgentActor) {
    const { data: job, error } = await supabaseAdmin
      .from('jobs')
      .select('*, companies(id, name, website, industry, size_range, description)')
      .eq('id', jobId)
      .maybeSingle();

    if (error) throw new AppError(500, 'INTERNAL_ERROR', 'Failed to load job detail', error.message);
    if (!job) throw new AppError(404, 'NOT_FOUND', 'Job not found');

    if (actor.role === 'recruiter' && !actor.companyIds.includes(job.company_id as string)) {
      throw new AppError(403, 'AUTHORIZATION_ERROR', 'Recruiter cannot access this job');
    }

    if (actor.role === 'candidate' && job.status !== 'open') {
      throw new AppError(403, 'AUTHORIZATION_ERROR', 'Candidate cannot access this job');
    }

    return job;
  }

  static async getJobApplicants(jobId: string, recruiterId: string) {
    const recruiter = await this.requireUser(recruiterId);
    const companyIds = await this.companyIdsForRecruiter(recruiterId, recruiter.role as UserRole);
    const job = await this.getJobDetail(jobId, { id: recruiterId, role: recruiter.role as UserRole, companyIds });

    const { data: applications, error } = await supabaseAdmin
      .from('applications')
      .select('id, status, created_at, job_id, candidate_id, resume_id, users(id, email, full_name), resumes(id, title, structured_data)')
      .eq('job_id', jobId)
      .order('created_at', { ascending: false });

    if (error) throw new AppError(500, 'INTERNAL_ERROR', 'Failed to load job applicants', error.message);

    const enrichedApplications = await this.enrichApplicationsWithPrimaryResumes(applications ?? []);

    const candidateIds = enrichedApplications
      .map((application) => application.candidate_id)
      .filter((candidateId): candidateId is string => typeof candidateId === 'string');
    const { data: scores } = candidateIds.length
      ? await supabaseAdmin
          .from('candidate_job_scores')
          .select('*')
          .eq('job_id', jobId)
          .in('candidate_id', candidateIds)
          .order('created_at', { ascending: false })
      : { data: [] };

    const latestScore = new Map<string, Record<string, unknown>>();
    for (const score of scores ?? []) {
      const candidateId = String(score.candidate_id);
      if (!latestScore.has(candidateId)) latestScore.set(candidateId, score);
    }

    return {
      job,
      applicants: enrichedApplications.map((application) => ({
        ...application,
        aiScore: this.normalizeScore(latestScore.get(String(application.candidate_id)))
      }))
    };
  }

  private static async enrichApplicationsWithPrimaryResumes(applications: Array<Record<string, unknown>>) {
    const candidateIdsMissingResume = applications
      .filter((application) => !application.resumes && typeof application.candidate_id === 'string')
      .map((application) => application.candidate_id as string);

    const { data: fallbackResumes, error } = candidateIdsMissingResume.length
      ? await supabaseAdmin
          .from('resumes')
          .select('id, candidate_id, title, structured_data')
          .in('candidate_id', candidateIdsMissingResume)
          .eq('is_primary', true)
      : { data: [], error: null };

    if (error) throw new AppError(500, 'INTERNAL_ERROR', 'Failed to load primary resumes for applicants', error.message);

    const primaryResumeByCandidate = new Map<string, Record<string, unknown>>();
    for (const resume of fallbackResumes ?? []) {
      const candidateId = resume.candidate_id as string | undefined;
      if (candidateId && !primaryResumeByCandidate.has(candidateId)) primaryResumeByCandidate.set(candidateId, resume);
    }

    return applications.map((application) => {
      const fallbackResume = primaryResumeByCandidate.get(application.candidate_id as string);
      if (!fallbackResume || application.resumes) return application;
      return {
        ...application,
        resume_id: application.resume_id ?? fallbackResume.id,
        resumes: fallbackResume
      };
    });
  }

  static async getMemories(userId: string, role: UserRole) {
    const { data, error } = await supabaseAdmin
      .from('agent_memories')
      .select('id, memory_type, content, confidence, created_at')
      .eq('user_id', userId)
      .eq('role', role)
      .order('created_at', { ascending: false })
      .limit(10);

    if (error) {
      console.warn('[agent-context] Failed to load agent memories:', error.message);
      return [];
    }
    return data ?? [];
  }

  static async saveRunEvent(payload: Record<string, unknown>) {
    const { error } = await supabaseAdmin.from('agent_events').insert({
      run_id: payload.runId ?? payload.run_id,
      thread_id: payload.threadId ?? payload.thread_id,
      user_id: payload.userId ?? payload.user_id,
      role: payload.role,
      event_type: payload.type ?? payload.eventType,
      node: payload.node,
      label: payload.label,
      status: payload.status,
      summary: payload.summary,
      payload
    });

    if (error) console.warn('[agent-context] Failed to persist agent event:', error.message);
    return { saved: !error };
  }

  static async saveRun(payload: Record<string, unknown>) {
    const runId = payload.runId ?? payload.run_id;
    const { error } = await supabaseAdmin.from('agent_runs').upsert({
      id: runId,
      thread_id: payload.threadId ?? payload.thread_id ?? null,
      user_id: payload.userId ?? payload.user_id,
      role: payload.role,
      status: payload.status ?? 'completed',
      goal: payload.goal ?? null,
      final_response: payload.finalResponse ?? payload.final_response ?? {},
      warnings: this.arrayFrom(payload.warnings).map(String),
      updated_at: new Date().toISOString()
    }, { onConflict: 'id' });

    if (error) console.warn('[agent-context] Failed to persist agent run:', error.message);
    return { saved: !error, runId };
  }

  static async getRun(runId: string) {
    const { data: run, error } = await supabaseAdmin
      .from('agent_runs')
      .select('*')
      .eq('id', runId)
      .maybeSingle();
    if (error) throw new AppError(500, 'INTERNAL_ERROR', 'Failed to load agent run', error.message);
    if (!run) throw new AppError(404, 'NOT_FOUND', 'Agent run not found');

    const { count: eventCount } = await supabaseAdmin
      .from('agent_events')
      .select('id', { count: 'exact', head: true })
      .eq('run_id', runId);
    const { count: memoryCount } = await supabaseAdmin
      .from('agent_memories')
      .select('id', { count: 'exact', head: true })
      .eq('source_run_id', runId);

    return {
      run,
      eventCount: eventCount ?? 0,
      memoryCount: memoryCount ?? 0
    };
  }

  static async saveMemory(payload: Record<string, unknown>) {
    const { error } = await supabaseAdmin.from('agent_memories').insert({
      user_id: payload.userId ?? payload.user_id,
      role: payload.role,
      memory_type: payload.memoryType ?? payload.memory_type ?? 'agent_episode',
      content: payload.content ?? {},
      source_run_id: payload.runId ?? payload.run_id,
      confidence: payload.confidence ?? null
    });

    if (error) console.warn('[agent-context] Failed to persist agent memory:', error.message);
    return { saved: !error };
  }

  static async clearAgentHistory(userId: string, role: UserRole) {
    const results = [
      await this.deleteAgentRows('agent_events', userId),
      await this.deleteAgentRows('agent_memories', userId),
      await this.deleteAgentRows('agent_artifacts', userId),
      await this.deleteAgentRows('agent_runs', userId),
      await this.deleteAgentRows('agent_threads', userId)
    ];

    return {
      cleared: true,
      role,
      skippedMissingTables: results.filter((result) => result.skipped).map((result) => result.table)
    };
  }

  private static async requireUser(userId: string) {
    const { data, error } = await supabaseAdmin.from('users').select('id, email, full_name, role').eq('id', userId).maybeSingle();
    if (error) throw new AppError(500, 'INTERNAL_ERROR', 'Failed to load user', error.message);
    if (!data) throw new AppError(404, 'NOT_FOUND', 'User not found');
    return data;
  }

  private static async companyIdsForRecruiter(userId: string, role: UserRole) {
    if (role === 'admin') {
      const { data } = await supabaseAdmin.from('companies').select('id').limit(500);
      return (data ?? []).map((company) => company.id).filter((id): id is string => typeof id === 'string');
    }

    const { data, error } = await supabaseAdmin.from('company_members').select('company_id').eq('user_id', userId);
    if (error) throw new AppError(500, 'INTERNAL_ERROR', 'Failed to load recruiter companies', error.message);
    return (data ?? []).map((membership) => membership.company_id).filter((id): id is string => typeof id === 'string');
  }

  private static publicUser(user: Record<string, unknown>) {
    return {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role
    };
  }

  private static async deleteAgentRows(table: string, userId: string) {
    const { error } = await supabaseAdmin
      .from(table)
      .delete()
      .eq('user_id', userId);

    if (!error) return { table, skipped: false };
    if (this.isMissingAgentTableError(error)) {
      console.warn(`[agent-context] Skipping clear for missing optional table ${table}:`, error.message);
      return { table, skipped: true };
    }
    throw new AppError(500, 'INTERNAL_ERROR', `Failed to clear ${table}`, error.message);
  }

  private static isMissingAgentTableError(error: { code?: string; message?: string; details?: string }) {
    const haystack = `${error.code ?? ''} ${error.message ?? ''} ${error.details ?? ''}`.toLowerCase();
    return (
      error.code === 'PGRST205' ||
      error.code === '42P01' ||
      haystack.includes('schema cache') ||
      haystack.includes('could not find the table') ||
      haystack.includes('does not exist')
    );
  }

  private static normalizeScore(scoreRow?: Record<string, unknown>) {
    if (!scoreRow) return null;
    const result = this.asRecord(scoreRow.result);
    return {
      score: this.numberFrom(scoreRow.score) ?? this.numberFrom(result.score),
      confidence: this.numberFrom(scoreRow.confidence) ?? this.numberFrom(result.confidence),
      matchedRequirements: this.arrayFrom(scoreRow.matched_requirements ?? result.matchedRequirements),
      missingRequirements: this.arrayFrom(scoreRow.missing_requirements ?? result.missingRequirements),
      concerns: this.arrayFrom(result.concerns),
      interviewFocus: this.arrayFrom(result.interviewFocus)
    };
  }

  private static asRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  }

  private static numberFrom(value: unknown) {
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
  }

  private static arrayFrom(value: unknown) {
    return Array.isArray(value) ? value : [];
  }
}
