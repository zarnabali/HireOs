import { Router } from 'express';
import { z } from 'zod';
import { authenticateInternalAgent } from '../middleware/internalAgent.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { AgentContextService } from '../services/agent-context.service';
import type { UserRole } from '../types/auth';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import { uuidSchema } from '../validators/common.validators';

const userParamSchema = z.object({ userId: uuidSchema });
const jobParamSchema = z.object({ jobId: uuidSchema });
const runParamSchema = z.object({ runId: uuidSchema });
const actorQuerySchema = z.object({
  userId: uuidSchema,
  role: z.enum(['candidate', 'recruiter', 'admin']),
  companyIds: z.string().optional()
});
const eventSchema = z.record(z.unknown());

export const internalAgentRouter = Router();

internalAgentRouter.use(authenticateInternalAgent);

internalAgentRouter.get('/context/candidate/:userId', validateRequest({ params: userParamSchema }), asyncHandler(async (req, res) => {
  return sendSuccess(res, await AgentContextService.getCandidateContext(String(req.params.userId)));
}));

internalAgentRouter.get('/context/recruiter/:userId', validateRequest({ params: userParamSchema }), asyncHandler(async (req, res) => {
  return sendSuccess(res, await AgentContextService.getRecruiterContext(String(req.params.userId)));
}));

internalAgentRouter.get('/context/jobs/:jobId', validateRequest({ params: jobParamSchema, query: actorQuerySchema }), asyncHandler(async (req, res) => {
  const companyIds = typeof req.query.companyIds === 'string' && req.query.companyIds
    ? req.query.companyIds.split(',').filter(Boolean)
    : [];
  return sendSuccess(res, await AgentContextService.getJobDetail(String(req.params.jobId), {
    id: String(req.query.userId),
    role: String(req.query.role) as UserRole,
    companyIds
  }));
}));

internalAgentRouter.get('/context/jobs/:jobId/applicants', validateRequest({ params: jobParamSchema, query: z.object({ recruiterId: uuidSchema }) }), asyncHandler(async (req, res) => {
  return sendSuccess(res, await AgentContextService.getJobApplicants(String(req.params.jobId), String(req.query.recruiterId)));
}));

internalAgentRouter.get('/memory/:userId', validateRequest({ params: userParamSchema, query: z.object({ role: z.enum(['candidate', 'recruiter', 'admin']) }) }), asyncHandler(async (req, res) => {
  return sendSuccess(res, await AgentContextService.getMemories(String(req.params.userId), String(req.query.role) as UserRole));
}));

internalAgentRouter.post('/events', validateRequest({ body: eventSchema }), asyncHandler(async (req, res) => {
  return sendSuccess(res, await AgentContextService.saveRunEvent(req.body));
}));

internalAgentRouter.post('/runs', validateRequest({ body: eventSchema }), asyncHandler(async (req, res) => {
  return sendSuccess(res, await AgentContextService.saveRun(req.body));
}));

internalAgentRouter.get('/runs/:runId', validateRequest({ params: runParamSchema }), asyncHandler(async (req, res) => {
  return sendSuccess(res, await AgentContextService.getRun(String(req.params.runId)));
}));

internalAgentRouter.post('/memory', validateRequest({ body: eventSchema }), asyncHandler(async (req, res) => {
  return sendSuccess(res, await AgentContextService.saveMemory(req.body));
}));
