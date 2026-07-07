export type ApiRecord = Record<string, unknown>;

export type NormalizedJob = {
  id: string;
  title: string;
  companyId?: string;
  companyName?: string;
  companyWebsite?: string;
  companyIndustry?: string;
  location?: string;
  remoteType?: string;
  employmentType?: string;
  seniority?: string;
  salaryMin?: number;
  salaryMax?: number;
  currency?: string;
  description?: string;
  requirements?: string[];
  skills?: string[];
  niceToHaveSkills?: string[];
  status?: string;
  createdAt?: string;
  applicantCount?: number;
};

export type NormalizedApplication = {
  id: string;
  status?: string;
  jobId?: string;
  resumeId?: string;
  jobTitle?: string;
  companyName?: string;
  createdAt?: string;
  updatedAt?: string;
  job?: NormalizedJob;
};

export type NormalizedSavedJob = {
  id: string;
  jobId?: string;
  createdAt?: string;
  job?: NormalizedJob;
};

export type NormalizedApplicant = {
  id: string;
  jobId?: string;
  candidateId?: string;
  resumeId?: string;
  status?: string;
  source?: string;
  recruiterNotes?: string;
  createdAt?: string;
  candidate?: {
    id?: string;
    fullName?: string;
    email?: string;
    headline?: string;
    skills?: string[];
  };
  resume?: {
    id?: string;
    title?: string;
    structuredData?: ApiRecord;
  };
  aiScore?: {
    score?: number;
    confidence?: number;
    matchedRequirements: unknown[];
    missingRequirements: unknown[];
    evidence: ApiRecord;
    concerns: unknown[];
    interviewFocus: unknown[];
    warnings: unknown[];
    result: ApiRecord;
  } | null;
};

export type NormalizedCompany = {
  id: string;
  name?: string;
  website?: string;
  description?: string;
  industry?: string;
  size?: string;
  sizeRange?: string;
  logoUrl?: string;
  location?: string;
  memberRole?: string;
};

function asRecord(value: unknown): ApiRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as ApiRecord) : {};
}

function firstString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value;
  }
  return undefined;
}

function firstNumber(...values: unknown[]): number | undefined {
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  }
  return undefined;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && Boolean(item.trim())) : [];
}

export function normalizeJob(rawValue: unknown): NormalizedJob {
  const raw = asRecord(rawValue);
  const company = asRecord(raw.companies ?? raw.company);
  const id = firstString(raw.id) ?? "";
  const requiredSkills = stringArray(raw.required_skills ?? raw.requiredSkills ?? raw.skills);

  return {
    id,
    title: firstString(raw.title, raw.job_title, raw.jobTitle) ?? "Untitled role",
    companyId: firstString(raw.company_id, raw.companyId, company.id),
    companyName: firstString(raw.companyName, raw.company_name, company.name),
    companyWebsite: firstString(company.website),
    companyIndustry: firstString(company.industry),
    location: firstString(raw.location),
    remoteType: firstString(raw.remoteType, raw.remote_type),
    employmentType: firstString(raw.employmentType, raw.employment_type),
    seniority: firstString(raw.seniority),
    salaryMin: firstNumber(raw.salaryMin, raw.min_salary),
    salaryMax: firstNumber(raw.salaryMax, raw.max_salary),
    currency: firstString(raw.currency),
    description: firstString(raw.description),
    requirements: stringArray(raw.requirements).length ? stringArray(raw.requirements) : requiredSkills,
    skills: requiredSkills,
    niceToHaveSkills: stringArray(raw.nice_to_have_skills ?? raw.niceToHaveSkills),
    status: firstString(raw.status),
    createdAt: firstString(raw.createdAt, raw.created_at),
    applicantCount: firstNumber(raw.applicantCount, raw.applicant_count, raw.applications_count),
  };
}

export function normalizeApplication(rawValue: unknown): NormalizedApplication {
  const raw = asRecord(rawValue);
  const job = normalizeJob(raw.jobs ?? raw.job ?? {});
  const jobId = firstString(raw.job_id, raw.jobId, job.id);

  return {
    id: firstString(raw.id) ?? "",
    status: firstString(raw.status),
    jobId,
    resumeId: firstString(raw.resume_id, raw.resumeId),
    jobTitle: firstString(raw.jobTitle, raw.job_title, job.title),
    companyName: firstString(raw.companyName, raw.company_name, job.companyName),
    createdAt: firstString(raw.createdAt, raw.created_at),
    updatedAt: firstString(raw.updatedAt, raw.updated_at),
    job: job.id || job.title !== "Untitled role" ? job : undefined,
  };
}

export function normalizeSavedJob(rawValue: unknown): NormalizedSavedJob {
  const raw = asRecord(rawValue);
  const job = normalizeJob(raw.jobs ?? raw.job ?? {});

  return {
    id: firstString(raw.id) ?? "",
    jobId: firstString(raw.job_id, raw.jobId, job.id),
    createdAt: firstString(raw.createdAt, raw.created_at),
    job: job.id || job.title !== "Untitled role" ? job : undefined,
  };
}

export function normalizeRecruiterJobsResponse(response: unknown) {
  const raw = asRecord(response);
  const data = Array.isArray(raw.data) ? raw.data.map(normalizeJob) : [];
  return { ...raw, data };
}

export function normalizeApplicant(rawValue: unknown): NormalizedApplicant {
  const raw = asRecord(rawValue);
  const user = asRecord(raw.users ?? raw.candidate);
  const resume = asRecord(raw.resumes ?? raw.resume);
  const structuredData = asRecord(raw.structuredData ?? resume.structuredData ?? resume.structured_data);
  const contact = asRecord(structuredData.contact);
  const experience = Array.isArray(structuredData.experience) ? structuredData.experience : [];
  const firstExperience = asRecord(experience[0]);
  const scores = Array.isArray(raw.candidate_job_scores) ? raw.candidate_job_scores : [];
  const scoreSource = asRecord(raw.aiScore ?? scores[0]);
  const scoreResult = asRecord(scoreSource.result);
  const skills = stringArray(user.skills).length
    ? stringArray(user.skills)
    : stringArray(structuredData.skills);

  return {
    id: firstString(raw.id) ?? "",
    jobId: firstString(raw.jobId, raw.job_id),
    candidateId: firstString(raw.candidateId, raw.candidate_id, user.id),
    resumeId: firstString(raw.resumeId, raw.resume_id, resume.id),
    status: firstString(raw.status),
    source: firstString(raw.source),
    recruiterNotes: firstString(raw.recruiterNotes, raw.recruiter_notes),
    createdAt: firstString(raw.createdAt, raw.created_at),
    candidate: {
      id: firstString(user.id, raw.candidateId, raw.candidate_id),
      fullName: firstString(user.fullName, user.full_name, contact.full_name),
      email: firstString(user.email, contact.email),
      headline: firstString(user.headline, firstExperience.title, firstExperience.role, firstExperience.position, structuredData.summary),
      skills,
    },
    resume: {
      id: firstString(resume.id),
      title: firstString(resume.title),
      structuredData,
    },
    aiScore: Object.keys(scoreSource).length
      ? {
          score: firstNumber(scoreSource.score, scoreResult.score),
          confidence: firstNumber(scoreSource.confidence, scoreResult.confidence),
          matchedRequirements: Array.isArray(scoreSource.matchedRequirements) ? scoreSource.matchedRequirements : Array.isArray(scoreSource.matched_requirements) ? scoreSource.matched_requirements : Array.isArray(scoreResult.matchedRequirements) ? scoreResult.matchedRequirements : [],
          missingRequirements: Array.isArray(scoreSource.missingRequirements) ? scoreSource.missingRequirements : Array.isArray(scoreSource.missing_requirements) ? scoreSource.missing_requirements : Array.isArray(scoreResult.missingRequirements) ? scoreResult.missingRequirements : [],
          evidence: asRecord(scoreSource.evidence ?? scoreResult.evidence),
          concerns: Array.isArray(scoreSource.concerns) ? scoreSource.concerns : Array.isArray(scoreResult.concerns) ? scoreResult.concerns : [],
          interviewFocus: Array.isArray(scoreSource.interviewFocus) ? scoreSource.interviewFocus : Array.isArray(scoreSource.interview_focus) ? scoreSource.interview_focus : Array.isArray(scoreResult.interviewFocus) ? scoreResult.interviewFocus : [],
          warnings: Array.isArray(scoreSource.warnings) ? scoreSource.warnings : [],
          result: scoreResult,
        }
      : null,
  };
}

export function normalizeCompany(rawValue: unknown): NormalizedCompany {
  const raw = asRecord(rawValue);
  const company = asRecord(raw.companies ?? raw.company ?? raw);
  const size = firstString(company.size, company.size_range, company.sizeRange);

  return {
    id: firstString(company.id, raw.company_id, raw.companyId, raw.id) ?? "",
    name: firstString(company.name),
    website: firstString(company.website),
    description: firstString(company.description),
    industry: firstString(company.industry),
    size,
    sizeRange: size,
    logoUrl: firstString(company.logo_url, company.logoUrl),
    location: firstString(company.location),
    memberRole: firstString(raw.role, raw.memberRole),
  };
}

export function normalizePaginatedJobs(response: unknown) {
  const raw = asRecord(response);
  const data = Array.isArray(raw.data) ? raw.data.map(normalizeJob) : [];
  return { ...raw, data };
}
