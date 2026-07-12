from __future__ import annotations

from typing import Any

from app.services.ai_utils import flatten_text


MAX_CONTEXT_CHARS = 9000
MAX_JOBS_FOR_TOOLS = 60


def compact_context(value: dict[str, Any]) -> tuple[dict[str, Any], str]:
    """Keep working context small and return a human-readable summary."""
    text = flatten_text(value)
    if len(text) <= MAX_CONTEXT_CHARS:
        return value, summarize_context(value)

    compacted = {
        "summary": summarize_context(value),
        "keys": list(value.keys())[:20],
        "offloaded": True,
    }
    compacted.update(preserve_tool_context(value))
    return compacted, compacted["summary"]


def preserve_tool_context(value: dict[str, Any]) -> dict[str, Any]:
    """Preserve compact but usable fields required by downstream tools."""
    output: dict[str, Any] = {}

    profile = value.get("profile")
    if isinstance(profile, dict):
        output["profile"] = {
            key: profile.get(key)
            for key in ["headline", "summary", "desired_role", "desiredRole", "location", "open_to_remote", "openToRemote"]
            if profile.get(key) not in (None, "", [], {})
        }

    primary = value.get("primaryResume")
    if isinstance(primary, dict):
        structured = primary.get("structuredData")
        if isinstance(structured, dict):
            output["primaryResume"] = {
                "id": primary.get("id"),
                "title": primary.get("title"),
                "structuredData": compact_resume(structured),
            }

    jobs = value.get("availableJobs") or value.get("jobs")
    if isinstance(jobs, list):
        key = "availableJobs" if "availableJobs" in value else "jobs"
        output[key] = [compact_job(job) for job in jobs[:MAX_JOBS_FOR_TOOLS] if isinstance(job, dict)]

    applicants = value.get("applicants")
    if isinstance(applicants, list):
        output["applicants"] = applicants[:40]

    request_context = value.get("requestContext")
    if isinstance(request_context, dict):
        output["requestContext"] = request_context

    return output


def compact_resume(resume: dict[str, Any]) -> dict[str, Any]:
    return {
        key: resume.get(key)
        for key in [
            "summary",
            "skills",
            "experience",
            "education",
            "projects",
            "certifications",
            "achievements",
            "languages",
        ]
        if resume.get(key) not in (None, "", [], {})
    }


def compact_job(job: dict[str, Any]) -> dict[str, Any]:
    company = job.get("companies") or job.get("company") or {}
    company_name = company.get("name") if isinstance(company, dict) else None
    return {
        key: value
        for key, value in {
            "id": job.get("id") or job.get("job_id") or job.get("jobId"),
            "title": job.get("title"),
            "description": job.get("description"),
            "required_skills": job.get("required_skills") or job.get("requiredSkills"),
            "nice_to_have_skills": job.get("nice_to_have_skills") or job.get("niceToHaveSkills"),
            "seniority": job.get("seniority"),
            "department": job.get("department"),
            "location": job.get("location"),
            "remote_type": job.get("remote_type") or job.get("remoteType"),
            "employment_type": job.get("employment_type") or job.get("employmentType"),
            "companyName": company_name or job.get("companyName"),
        }.items()
        if value not in (None, "", [], {})
    }


def summarize_context(value: dict[str, Any]) -> str:
    pieces: list[str] = []
    profile = value.get("profile") if isinstance(value, dict) else {}
    if isinstance(profile, dict):
        if profile.get("headline"):
            pieces.append(f"Profile headline: {profile['headline']}")
        if profile.get("desired_role"):
            pieces.append(f"Target role: {profile['desired_role']}")

    primary = value.get("primaryResume") if isinstance(value, dict) else {}
    structured = primary.get("structuredData") if isinstance(primary, dict) else {}
    if isinstance(structured, dict):
        skills = structured.get("skills")
        if isinstance(skills, list) and skills:
            pieces.append(f"Resume skills: {', '.join(str(skill) for skill in skills[:12])}")
        experience = structured.get("experience")
        if isinstance(experience, list) and experience:
            first = experience[0] if isinstance(experience[0], dict) else {}
            pieces.append(f"Recent role: {first.get('title', 'Role')} at {first.get('company', 'Company')}")

    jobs = value.get("availableJobs") or value.get("jobs")
    if isinstance(jobs, list):
        pieces.append(f"Jobs in context: {len(jobs)}")

    applicants = value.get("applicants")
    if isinstance(applicants, list):
        pieces.append(f"Applicants in context: {len(applicants)}")

    return " | ".join(pieces) if pieces else "Context loaded and compacted for the current agent run."
