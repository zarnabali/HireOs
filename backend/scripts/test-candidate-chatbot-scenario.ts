import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: path.join(process.cwd(), '.env') });

type ChatTurn = {
  id: string;
  message: string;
  expectedIntents?: string[];
  expectedRenderTypes?: string[];
  mustIncludeAny?: string[];
  mustIncludeAll?: string[];
  mustNotIncludeAny?: string[];
  minMatches?: number;
  expectedMatchCount?: number;
  expectAscendingScores?: boolean;
  requireCompanyNames?: boolean;
  expectedWeekCount?: number;
};

type TurnResult = {
  id: string;
  message: string;
  passed: boolean;
  errors: string[];
  request: {
    threadId: string;
  };
  response?: Record<string, unknown>;
  summary?: {
    runId?: string;
    threadId?: string;
    intent?: string;
    renderType?: string;
    answerPreview?: string;
    planCount: number;
    traceCount: number;
    memoryUpdated: boolean;
    contextSummary?: string;
    loadedMemory: boolean;
    savedMemory: boolean;
    matchCount?: number;
  };
  persistence?: {
    checked: boolean;
    status?: string;
    eventCount?: number;
    memoryCount?: number;
    error?: string;
  };
};

const API_BASE = (process.env.BACKEND_API_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');
const OUTPUT_DIR = process.env.CHATBOT_SCENARIO_OUTPUT_DIR ?? path.join(process.cwd(), 'test-results', 'chatbot-scenarios');
const EMAIL = process.env.CANDIDATE_EMAIL ?? 'zarnabalibhatti@gmail.com';
const PASSWORD = process.env.CANDIDATE_PASSWORD;
const AGENT_SERVICE_API_KEY = process.env.AGENT_SERVICE_API_KEY;

const turns: ChatTurn[] = [
  {
    id: 'available_jobs_best_fit_typo',
    message: 'hich available jobs am i the best fit for?',
    expectedIntents: ['candidate_job_match'],
    expectedRenderTypes: ['job_matches'],
    mustIncludeAny: ['ranked', 'jobs', 'resume'],
    mustNotIncludeAny: ['Ask me for a roadmap'],
    minMatches: 5,
    requireCompanyNames: true,
  },
  {
    id: 'least_fit_jobs',
    message: 'which jobs are the least fit for me the LEAST FIT FOR ME',
    expectedIntents: ['candidate_job_match'],
    expectedRenderTypes: ['job_matches'],
    mustIncludeAny: ['least-fit', 'least fit'],
    mustNotIncludeAny: ['Ask me for a roadmap'],
    minMatches: 5,
    expectAscendingScores: true,
    requireCompanyNames: true,
  },
  {
    id: 'best_fit_top_5_jobs',
    message: 'WHICH JOBS AM I THE BESTFIT FOR GIVE ME TOP 5 JOBS',
    expectedIntents: ['candidate_job_match'],
    expectedRenderTypes: ['job_matches'],
    mustIncludeAny: ['top 5', 'best-fit', 'best fit'],
    mustNotIncludeAny: ['Ask me for a roadmap'],
    expectedMatchCount: 5,
    requireCompanyNames: true,
  },
  {
    id: 'all_available_jobs_inventory',
    message: 'show me all the available jobs all the jobs',
    expectedIntents: ['candidate_job_match'],
    expectedRenderTypes: ['job_matches'],
    mustIncludeAny: ['ranked', 'jobs', 'resume'],
    mustNotIncludeAny: ['Ask me for a roadmap'],
    minMatches: 10,
    requireCompanyNames: true,
  },
  {
    id: 'senior_backend_readiness_and_roles',
    message: 'Am I eligible for senior backend roles? If yes, which backend roles are available?',
    expectedIntents: ['candidate_readiness', 'candidate_job_match'],
    expectedRenderTypes: ['markdown', 'job_matches'],
    mustIncludeAny: ['senior', 'backend', 'role', 'job'],
    mustNotIncludeAny: ['Ask me for a roadmap'],
    requireCompanyNames: true,
  },
  {
    id: 'backend_followup_best_first',
    message: 'Which backend role from that list should I apply to first and why?',
    expectedIntents: ['candidate_job_match'],
    expectedRenderTypes: ['job_matches'],
    mustIncludeAny: ['ranked', 'match', 'backend'],
    mustNotIncludeAny: ['Ask me for a roadmap'],
    requireCompanyNames: true,
  },
  {
    id: 'backend_followup_gaps',
    message: 'What exact senior backend gaps should I fix before applying?',
    expectedIntents: ['candidate_readiness', 'candidate_general'],
    expectedRenderTypes: ['markdown'],
    mustIncludeAny: ['backend', 'gap', 'senior'],
    mustNotIncludeAny: ['Ask me for a roadmap'],
  },
  {
    id: 'backend_followup_prep_plan',
    message: 'Give me a 2 week prep plan for the strongest backend role above.',
    expectedIntents: ['candidate_roadmap', 'candidate_general'],
    expectedRenderTypes: ['roadmap', 'markdown'],
    mustIncludeAny: ['backend', 'week', 'prep'],
    mustNotIncludeAny: ['Ask me for a roadmap'],
  },
  {
    id: 'concept_langchain',
    message: 'What is LangChain?',
    expectedIntents: ['candidate_general'],
    expectedRenderTypes: ['markdown'],
    mustIncludeAny: ['LangChain', 'LLM', 'tools'],
    mustNotIncludeAny: ['Ask me for a roadmap'],
  },
  {
    id: 'concept_langgraph',
    message: 'How is LangGraph different from LangChain?',
    expectedIntents: ['candidate_general'],
    expectedRenderTypes: ['markdown'],
    mustIncludeAny: ['LangGraph', 'LangChain', 'state'],
    mustNotIncludeAny: ['Ask me for a roadmap'],
  },
  {
    id: 'concept_ai_agent',
    message: 'what is agent',
    expectedIntents: ['candidate_general'],
    expectedRenderTypes: ['markdown'],
    mustIncludeAny: ['AI agent', 'tools', 'LangGraph'],
    mustNotIncludeAny: ['Ask me for a roadmap'],
  },
  {
    id: 'salary_growth_skills',
    message: 'What skills should I learn to increase my salary?',
    expectedIntents: ['candidate_career_advice'],
    expectedRenderTypes: ['markdown'],
    mustIncludeAny: ['salary', 'skills', 'Roles'],
    mustNotIncludeAny: ['Ask me for a roadmap'],
  },
  {
    id: 'marketing_sales_jobs',
    message: 'are there any sales or marketing or HR roles open in the available jobs ??',
    expectedIntents: ['candidate_job_search'],
    expectedRenderTypes: ['markdown'],
    mustIncludeAll: ['Sales', 'Marketing', 'Recruiting'],
    mustNotIncludeAny: ['Ask me for a roadmap', 'I ranked', 'Machine Learning Engineer', 'AI Workflow Engineer', 'Full Stack AI Product Engineer'],
  },
  {
    id: 'one_month_roadmap_for_above_hr_marketing_skills',
    message: 'make me a 1 month roadmap for the above skills',
    expectedIntents: ['candidate_roadmap'],
    expectedRenderTypes: ['roadmap'],
    mustIncludeAny: ['one-month', 'roadmap', 'Sales', 'Marketing', 'Recruiting', 'HR'],
    mustNotIncludeAny: ['Ask me for a roadmap', 'two-month', 'UI/UX', 'Figma'],
    expectedWeekCount: 4,
  },
  {
    id: 'job_description_devops_zikra',
    message: 'what is job description fro the DevOps Engineer Zikra Infotech job',
    expectedIntents: ['candidate_job_detail'],
    expectedRenderTypes: ['markdown'],
    mustIncludeAny: ['DevOps', 'Zikra', 'Description'],
    mustNotIncludeAny: ['Ask me for a roadmap'],
  },
  {
    id: 'concept_kubernetes',
    message: 'what is Kubernetes',
    expectedIntents: ['candidate_general'],
    expectedRenderTypes: ['markdown'],
    mustIncludeAny: ['Kubernetes', 'containers', 'DevOps'],
    mustNotIncludeAny: ['Ask me for a roadmap'],
  },
  {
    id: 'devops_zikra_missing_skills',
    message: 'what skill i need to learn to get 100% score in DevOps Engineer Zikra Infortech job or what skills are missing',
    expectedIntents: ['candidate_job_gap'],
    expectedRenderTypes: ['markdown'],
    mustIncludeAny: ['DevOps Engineer', 'Zikra', 'Docker', 'Kubernetes'],
    mustNotIncludeAny: ['Ask me for a roadmap'],
  },
  {
    id: 'one_month_roadmap_for_latest_missing_skills',
    message: 'make me a 1 month roadmap on to learn the above skills',
    expectedIntents: ['candidate_roadmap'],
    expectedRenderTypes: ['roadmap'],
    mustIncludeAny: ['Docker', 'Kubernetes', 'CI/CD', 'Cloud deployments', 'Monitoring'],
    mustNotIncludeAny: ['Ask me for a roadmap', 'two-month', 'Dashboard UX', 'Design systems', 'Prototyping', 'Figma'],
    expectedWeekCount: 4,
  },
  {
    id: 'ai_roadmap',
    message: 'Make me a 2 month AI engineering roadmap with projects based on my profile and available jobs.',
    expectedIntents: ['candidate_roadmap'],
    expectedRenderTypes: ['roadmap'],
    mustIncludeAny: ['roadmap', 'project', 'AI'],
    mustNotIncludeAny: ['Ask me for a roadmap'],
  },
  {
    id: 'ai_roles_after_roadmap',
    message: 'Which AI roles will I be eligible for after doing this roadmap?',
    expectedIntents: ['candidate_job_match'],
    expectedRenderTypes: ['job_matches'],
    mustIncludeAny: ['ranked', 'job', 'resume'],
    mustNotIncludeAny: ['Ask me for a roadmap'],
  },
  {
    id: 'project_ideas_followup',
    message: 'Give me demo project ideas related to the above AI roadmap.',
    expectedIntents: ['candidate_project_ideas'],
    expectedRenderTypes: ['markdown'],
    mustIncludeAny: ['project', 'AI', 'roadmap'],
    mustNotIncludeAny: ['Ask me for a roadmap'],
  },
  {
    id: 'ai_integration_job_gap',
    message: 'which skills i need to get to get into this job AI Integration Engineer Zikra Infortech',
    expectedIntents: ['candidate_job_gap'],
    expectedRenderTypes: ['markdown'],
    mustIncludeAny: ['AI Integration Engineer', 'LLM APIs', 'Prompt engineering', 'JSON schemas'],
    mustNotIncludeAny: ['Skills to learn for higher salary growth', 'Ask me for a roadmap'],
  },
  {
    id: 'blockchain_sample_project',
    message: 'what sample project i should make to learn blockchain development solidity',
    expectedIntents: ['candidate_project_ideas'],
    expectedRenderTypes: ['markdown'],
    mustIncludeAny: ['Solidity', 'blockchain', 'Hardhat', 'smart contract'],
    mustNotIncludeAny: ['Skills to learn for higher salary growth', 'Resume-to-job RAG matcher'],
  },
  {
    id: 'blockchain_one_month_roadmap',
    message: 'make me roadmap to learn blockchain in 1 month complete roadmap',
    expectedIntents: ['candidate_roadmap'],
    expectedRenderTypes: ['roadmap'],
    mustIncludeAny: ['blockchain', 'Solidity', 'smart contracts', 'Ethereum', 'Hardhat'],
    mustNotIncludeAny: ['FastAPI', 'LLM APIs', 'Dashboard UX', 'Skills to learn for higher salary growth'],
    expectedWeekCount: 4,
  },
  {
    id: 'blockchain_roadmap_project_followup',
    message: 'any sample project you recommend me make that incorporate all the above skills ?',
    expectedIntents: ['candidate_project_ideas'],
    expectedRenderTypes: ['markdown'],
    mustIncludeAny: ['Solidity', 'wallet', 'testnet', 'project', 'blockchain'],
    mustNotIncludeAny: ['Skills to learn for higher salary growth', 'Resume-to-job RAG matcher', 'FastAPI'],
  },
];

async function main() {
  if (!PASSWORD) {
    throw new Error('Set CANDIDATE_PASSWORD before running this script. Example: $env:CANDIDATE_PASSWORD="..."');
  }

  const startedAt = new Date().toISOString();
  const threadId = crypto.randomUUID();
  const token = await login();
  const results: TurnResult[] = [];

  for (const turn of turns) {
    const result = await runTurn(turn, token, threadId);
    results.push(result);
    const mark = result.passed ? 'PASS' : 'FAIL';
    const intent = result.summary?.intent ?? 'none';
    const renderType = result.summary?.renderType ?? 'none';
    const memory = result.summary?.memoryUpdated ? 'memory=yes' : 'memory=no';
    console.log(`${mark} ${turn.id} intent=${intent} render=${renderType} ${memory} errors=${result.errors.length}`);
  }

  const report = {
    scenario: 'candidate_deep_agent_chatbot_memory_and_context',
    apiBase: API_BASE,
    email: EMAIL,
    threadId,
    startedAt,
    finishedAt: new Date().toISOString(),
    passed: results.every((result) => result.passed),
    turns: results,
  };
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const outputPath = path.join(OUTPUT_DIR, `candidate-chatbot-${startedAt.replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(outputPath, JSON.stringify(report, null, 2));
  console.log(`Saved chatbot scenario report: ${outputPath}`);

  if (!report.passed) process.exitCode = 1;
}

async function login() {
  const payload = await requestJson<Record<string, unknown>>(`${API_BASE}/auth/login`, {
    method: 'POST',
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  const data = asRecord(payload.data);
  const token = stringValue(data.accessToken);
  if (!token) throw new Error('Login succeeded but backend did not return accessToken.');
  return token;
}

async function runTurn(turn: ChatTurn, token: string, threadId: string): Promise<TurnResult> {
  const errors: string[] = [];
  try {
    const payload = await requestJson<Record<string, unknown>>(`${API_BASE}/ai/deep-agent/chat`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify({ message: turn.message, threadId }),
    });
    const response = asRecord(payload.data);
    const answer = stringValue(response.answer) ?? '';
    const trace = arrayValue(response.trace);
    const plan = arrayValue(response.plan);
    const runId = stringValue(response.runId);
    const responseThreadId = stringValue(response.threadId);
    const intent = stringValue(response.intent);
    const renderType = stringValue(response.renderType);
    const memoryUpdated = response.memoryUpdated === true;
    const contextSummary = stringValue(response.contextSummary);
    const traceText = JSON.stringify(trace).toLowerCase();

    if (payload.success !== true) errors.push('Backend response success was not true.');
    if (!runId) errors.push('Missing runId.');
    if (responseThreadId !== threadId) errors.push(`Thread id was not preserved. Expected ${threadId}, received ${responseThreadId ?? 'none'}.`);
    if (!answer) errors.push('Missing answer.');
    if (!intent || !turn.expectedIntents?.includes(intent)) errors.push(`Unexpected intent "${intent ?? 'none'}". Expected: ${(turn.expectedIntents ?? []).join(', ')}.`);
    if (!renderType || !turn.expectedRenderTypes?.includes(renderType)) errors.push(`Unexpected renderType "${renderType ?? 'none'}". Expected: ${(turn.expectedRenderTypes ?? []).join(', ')}.`);
    if (plan.length < 1) errors.push('Plan was empty.');
    if (trace.length < 3) errors.push('Trace did not include enough events.');
    if (!memoryUpdated) errors.push('memoryUpdated was not true.');
    if (!traceText.includes('loaded user memory')) errors.push('Trace did not show memory load.');
    if (!traceText.includes('saved agent memory')) errors.push('Trace did not show memory save.');
    const matchCount = arrayValue(asRecord(response.uiPayload).matches).length;
    if (turn.minMatches !== undefined && matchCount < turn.minMatches) {
      errors.push(`Expected at least ${turn.minMatches} matches, received ${matchCount}.`);
    }
    if (turn.expectedMatchCount !== undefined && matchCount !== turn.expectedMatchCount) {
      errors.push(`Expected exactly ${turn.expectedMatchCount} matches, received ${matchCount}.`);
    }
    if (turn.expectAscendingScores) {
      const scores = arrayValue(asRecord(response.uiPayload).matches).map((match) => {
        const rawScore = asRecord(match).matchScore ?? asRecord(match).match_score ?? 0;
        return Number(rawScore);
      });
      const sorted = [...scores].sort((a, b) => a - b);
      if (scores.some((score) => Number.isNaN(score)) || scores.some((score, index) => score !== sorted[index])) {
        errors.push(`Expected match scores to be ascending, received: ${scores.join(', ')}.`);
      }
    }
    if (turn.requireCompanyNames) {
      const missingCompanyNames = arrayValue(asRecord(response.uiPayload).matches).filter((match) => {
        const companyName = stringValue(asRecord(match).companyName);
        return !companyName || companyName === 'Company';
      }).length;
      if (missingCompanyNames > 0) errors.push(`${missingCompanyNames} job matches were missing companyName.`);
    }
    if (turn.expectedWeekCount !== undefined) {
      const weekCount = arrayValue(asRecord(response.uiPayload).weeks).length;
      if (weekCount !== turn.expectedWeekCount) {
        errors.push(`Expected ${turn.expectedWeekCount} roadmap weeks, received ${weekCount}.`);
      }
    }
    assertTextChecks(turn, answer, response, errors);

    const persistence = runId ? await verifyPersistence(runId) : { checked: false, error: 'missing runId' };
    if (persistence.checked) {
      if ((persistence.eventCount ?? 0) < 3) errors.push(`Persisted event count too low: ${persistence.eventCount ?? 0}.`);
      if ((persistence.memoryCount ?? 0) < 1) errors.push(`Persisted memory count too low: ${persistence.memoryCount ?? 0}.`);
    }

    return {
      id: turn.id,
      message: turn.message,
      passed: errors.length === 0,
      errors,
      request: { threadId },
      response,
      summary: {
        runId,
        threadId: responseThreadId,
        intent,
        renderType,
        answerPreview: answer.slice(0, 500),
        planCount: plan.length,
        traceCount: trace.length,
        memoryUpdated,
        contextSummary,
        loadedMemory: traceText.includes('loaded user memory'),
        savedMemory: traceText.includes('saved agent memory'),
        matchCount,
      },
      persistence,
    };
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
    return {
      id: turn.id,
      message: turn.message,
      passed: false,
      errors,
      request: { threadId },
    };
  }
}

function assertTextChecks(turn: ChatTurn, answer: string, response: Record<string, unknown>, errors: string[]) {
  const haystack = `${answer}\n${JSON.stringify(response.uiPayload ?? {})}`.toLowerCase();
  const includeHit = (turn.mustIncludeAny ?? []).some((value) => haystack.includes(value.toLowerCase()));
  if (turn.mustIncludeAny?.length && !includeHit) {
    errors.push(`Answer/payload did not include any expected terms: ${turn.mustIncludeAny.join(', ')}.`);
  }
  for (const value of turn.mustIncludeAll ?? []) {
    if (!haystack.includes(value.toLowerCase())) {
      errors.push(`Answer/payload did not include required term: ${value}.`);
    }
  }
  for (const value of turn.mustNotIncludeAny ?? []) {
    if (haystack.includes(value.toLowerCase())) errors.push(`Answer/payload included forbidden fallback text: ${value}.`);
  }
}

async function verifyPersistence(runId: string) {
  if (!AGENT_SERVICE_API_KEY) return { checked: false, error: 'AGENT_SERVICE_API_KEY not configured; persistence check skipped.' };
  try {
    const payload = await requestJson<Record<string, unknown>>(`${API_BASE}/internal/agent/runs/${runId}`, {
      method: 'GET',
      headers: { 'x-agent-service-key': AGENT_SERVICE_API_KEY },
    });
    const data = asRecord(payload.data);
    return {
      checked: true,
      status: stringValue(asRecord(data.run).status),
      eventCount: numberValue(data.eventCount),
      memoryCount: numberValue(data.memoryCount),
    };
  } catch (error) {
    return { checked: false, error: error instanceof Error ? error.message : String(error) };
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

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
