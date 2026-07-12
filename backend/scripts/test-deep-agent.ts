import fs from 'node:fs';
import path from 'node:path';

type Role = 'candidate' | 'recruiter';

type Scenario = {
  id: string;
  role: Role;
  message: string;
  expectedRenderTypes: string[];
  context?: Record<string, unknown>;
  requiresJobId?: boolean;
};

type TestResult = {
  id: string;
  role: Role;
  passed: boolean;
  runId?: string;
  renderType?: string;
  planCount?: number;
  traceCount?: number;
  persistence?: {
    checked: boolean;
    eventCount?: number;
    memoryCount?: number;
    status?: string;
  };
  errors: string[];
  response?: unknown;
};

const API_BASE = (process.env.BACKEND_API_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');
const OUTPUT_DIR = process.env.DEEP_AGENT_TEST_OUTPUT_DIR ?? path.join(process.cwd(), 'test-results');
const DRY_RUN = process.argv.includes('--dry-run') || process.env.DEEP_AGENT_DRY_RUN === 'true';

const candidateAccessToken = process.env.CANDIDATE_ACCESS_TOKEN;
const recruiterAccessToken = process.env.RECRUITER_ACCESS_TOKEN;
const candidateEmail = process.env.CANDIDATE_EMAIL;
const candidatePassword = process.env.CANDIDATE_PASSWORD;
const recruiterEmail = process.env.RECRUITER_EMAIL;
const recruiterPassword = process.env.RECRUITER_PASSWORD;
const agentServiceApiKey = process.env.AGENT_SERVICE_API_KEY;
const jobId = process.env.DEEP_AGENT_TEST_JOB_ID;

const scenarios: Scenario[] = [
  {
    id: 'candidate_roadmap',
    role: 'candidate',
    message: 'Make me a detailed 2 month roadmap to become a strong fit for this job. Reason from my resume, the job requirements, and missing skills.',
    expectedRenderTypes: ['roadmap'],
    context: jobId ? { jobId } : {},
  },
  {
    id: 'candidate_job_match',
    role: 'candidate',
    message: 'Find the best available jobs for my primary resume and explain the match evidence.',
    expectedRenderTypes: ['job_matches'],
  },
  {
    id: 'recruiter_shortlist',
    role: 'recruiter',
    message: 'Find the best applicants for this job, rank them, and explain the shortlist with interview focus areas.',
    expectedRenderTypes: ['shortlist'],
    context: jobId ? { jobId } : {},
    requiresJobId: true,
  },
  {
    id: 'recruiter_interview_kit',
    role: 'recruiter',
    message: 'Generate an interview kit for this job using candidate evidence and job requirements.',
    expectedRenderTypes: ['interview_kit', 'markdown'],
    context: jobId ? { jobId } : {},
  },
  {
    id: 'recruiter_general_context',
    role: 'recruiter',
    message: 'Summarize my recruiter workspace: companies, open jobs, applicant signals, and what I should do next.',
    expectedRenderTypes: ['markdown'],
  },
];

function assertEnv() {
  const missing: string[] = [];
  if (!candidateAccessToken && !(candidateEmail && candidatePassword)) {
    missing.push('CANDIDATE_ACCESS_TOKEN or CANDIDATE_EMAIL + CANDIDATE_PASSWORD');
  }
  if (!recruiterAccessToken && !(recruiterEmail && recruiterPassword)) {
    missing.push('RECRUITER_ACCESS_TOKEN or RECRUITER_EMAIL + RECRUITER_PASSWORD');
  }
  if (missing.length) {
    throw new Error(`Missing deep-agent test auth: ${missing.join(', ')}`);
  }
}

async function requestJson<T>(url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}: ${JSON.stringify(payload)}`);
  }
  return payload as T;
}

async function login(role: Role): Promise<string> {
  const direct = role === 'candidate' ? candidateAccessToken : recruiterAccessToken;
  if (direct) return direct;

  const email = role === 'candidate' ? candidateEmail : recruiterEmail;
  const password = role === 'candidate' ? candidatePassword : recruiterPassword;
  const payload = await requestJson<Record<string, unknown>>(`${API_BASE}/auth/login`, {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  const data = asRecord(payload.data);
  const token = stringValue(data.accessToken);
  if (!token) throw new Error(`Login for ${role} succeeded without accessToken`);
  return token;
}

async function runScenario(scenario: Scenario, token: string): Promise<TestResult> {
  const result: TestResult = { id: scenario.id, role: scenario.role, passed: false, errors: [] };
  if (scenario.requiresJobId && !jobId) {
    result.errors.push('DEEP_AGENT_TEST_JOB_ID is required for this scenario.');
    return result;
  }

  try {
    const payload = await requestJson<Record<string, unknown>>(`${API_BASE}/ai/deep-agent/chat`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify({
        message: scenario.message,
        context: scenario.context ?? {},
      }),
    });
    const data = asRecord(payload.data);
    result.response = data;
    result.runId = stringValue(data.runId);
    result.renderType = stringValue(data.renderType);
    result.planCount = arrayValue(data.plan).length;
    result.traceCount = arrayValue(data.trace).length;

    if (payload.success !== true) result.errors.push('Backend response success was not true.');
    if (!result.runId) result.errors.push('Missing runId.');
    if (!stringValue(data.answer)) result.errors.push('Missing answer.');
    if (!scenario.expectedRenderTypes.includes(result.renderType ?? '')) {
      result.errors.push(`Unexpected renderType "${result.renderType}". Expected one of: ${scenario.expectedRenderTypes.join(', ')}`);
    }
    if ((result.planCount ?? 0) < 1) result.errors.push('Plan was empty.');
    if ((result.traceCount ?? 0) < 3) result.errors.push('Trace did not include enough events.');
    if (data.memoryUpdated !== true) result.errors.push('memoryUpdated was not true.');

    if (agentServiceApiKey && result.runId) {
      result.persistence = await verifyPersistence(result.runId);
      if (!result.persistence.checked) result.errors.push('Persistence check did not run.');
      if ((result.persistence.eventCount ?? 0) < 3) result.errors.push('Persisted event count was too low.');
      if ((result.persistence.memoryCount ?? 0) < 1) result.errors.push('No persisted memory row was found for the run.');
    } else {
      result.persistence = { checked: false, status: 'skipped: AGENT_SERVICE_API_KEY not set' };
    }

    result.passed = result.errors.length === 0;
    return result;
  } catch (error) {
    result.errors.push(error instanceof Error ? error.message : String(error));
    return result;
  }
}

async function verifyPersistence(runId: string) {
  const payload = await requestJson<Record<string, unknown>>(`${API_BASE}/internal/agent/runs/${runId}`, {
    method: 'GET',
    headers: { 'x-agent-service-key': agentServiceApiKey ?? '' },
  });
  const data = asRecord(payload.data);
  return {
    checked: true,
    eventCount: numberValue(data.eventCount),
    memoryCount: numberValue(data.memoryCount),
    status: stringValue(asRecord(data.run).status),
  };
}

function writeResults(results: TestResult[]) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filePath = path.join(OUTPUT_DIR, `deep-agent-${stamp}.json`);
  fs.writeFileSync(filePath, JSON.stringify({ apiBase: API_BASE, jobId: jobId ?? null, results }, null, 2));
  return filePath;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function arrayValue(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function numberValue(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

async function main() {
  if (DRY_RUN) {
    console.log(JSON.stringify({ apiBase: API_BASE, scenarios: scenarios.map(({ id, role, expectedRenderTypes, requiresJobId }) => ({ id, role, expectedRenderTypes, requiresJobId: Boolean(requiresJobId) })) }, null, 2));
    return;
  }

  assertEnv();
  const tokens = {
    candidate: await login('candidate'),
    recruiter: await login('recruiter'),
  };
  const results: TestResult[] = [];
  for (const scenario of scenarios) {
    results.push(await runScenario(scenario, tokens[scenario.role]));
  }
  const output = writeResults(results);
  for (const result of results) {
    const mark = result.passed ? 'PASS' : 'FAIL';
    console.log(`${mark} ${result.id} run=${result.runId ?? 'none'} render=${result.renderType ?? 'none'} errors=${result.errors.length}`);
  }
  console.log(`Deep-agent test results: ${output}`);

  if (results.some((result) => !result.passed)) {
    process.exitCode = 1;
  }
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
