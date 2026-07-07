# HireOS Database Reference

## Core Tables

- `users`
- `companies`
- `company_members`
- `candidate_profiles`
- `recruiter_profiles`
- `jobs`
- `applications`
- `resumes`
- `resume_versions`
- `resume_scores`
- `candidate_job_scores`
- `documents`
- `document_extractions`
- `interview_questions`
- `mock_interviews`
- `conversations`
- `saved_jobs`
- `notifications`
- `skills`
- `audit_logs`

## Access Rules

- Candidates can read and write their own profile, resumes, applications, saved jobs, and mock interviews.
- Recruiters can read and write company jobs for companies where they are members.
- Recruiters can read candidate/application data only when connected to their company jobs or pipeline.
- Admin access must be explicit and audited.

## Vector Fields

Use pgvector embeddings for:

- Resume profile summary.
- Job requirements summary.
- Candidate projects.
- Interview transcripts.

Use SQL filters before vector search for role, location, salary, remote status, and company scope.
