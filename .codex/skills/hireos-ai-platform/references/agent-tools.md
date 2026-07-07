# HireOS Agent Tool Reference

## Planner Pattern

```text
message
  -> role-aware planner
  -> intent classification
  -> permission check
  -> tool call
  -> validation
  -> response synthesis
```

## Candidate Tools

- `extract_resume_document`
- `analyze_resume`
- `match_jobs_to_candidate`
- `generate_candidate_interview_questions`
- `run_mock_interview_turn`
- `advise_career_path`
- `recommend_resume_version`

## Recruiter Tools

- `parse_candidate_batch`
- `score_candidate_for_job`
- `rank_candidates`
- `compare_candidates`
- `search_candidates`
- `generate_shortlist`
- `generate_interview_kit`
- `generate_outreach_email`

## Shared Tools

- `database_tool`
- `vector_search_tool`
- `document_extraction_tool`
- `analytics_tool`
- `notification_tool`

## Output Rules

All tools return structured outputs. Prefer:

```json
{
  "success": true,
  "data": {},
  "confidence": 0.0,
  "warnings": [],
  "review_required": false,
  "error": null
}
```

Never return only free-form prose from a tool.
