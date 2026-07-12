from app.agents import AIServiceAgent
from app.deep_agents.context_offloading import compact_context
from app.deep_agents.graph import HireOSDeepAgent


def sample_resume() -> dict:
    return {
        "contact": {"full_name": "Jane Doe", "email": "jane@example.com"},
        "summary": "Backend engineer building Python APIs.",
        "skills": ["Python", "FastAPI", "AWS", "Docker", "Postgres", "Redis"],
        "experience": [
            {
                "company": "Acme",
                "title": "Backend Engineer",
                "achievements": ["Improved API latency by 35%", "Supported 1M requests/day"],
            }
        ],
        "education": [{"institution": "State University", "degree": "BS Computer Science"}],
        "projects": [{"name": "Hiring agent", "technologies": ["LangGraph", "OpenAI"]}],
    }


def sample_job() -> dict:
    return {
        "id": "job_1",
        "title": "Backend Engineer",
        "description": "Python FastAPI AWS Docker Postgres Redis Kubernetes APIs",
        "requirements": ["Python", "FastAPI", "AWS", "Docker", "Kubernetes"],
    }


def assert_agent_metadata(result: dict, feature: str, tool_name: str) -> None:
    assert result["success"] is True
    assert result["agent"]["feature"] == feature
    assert result["agent"]["toolName"] == tool_name
    assert result["agent"]["status"] == "success"
    assert result["agent"]["graph"] == "hireos_ai_service_agent"


def test_resume_analyzer_runs_through_agent_tool() -> None:
    result = AIServiceAgent().run(
        "resume_analyzer",
        {
            "resumeId": "resume_1",
            "structuredResume": sample_resume(),
            "targetRole": "Backend Engineer",
            "targetJobDescription": sample_job()["description"],
        },
    )

    assert_agent_metadata(result, "resume_analyzer", "analyze_resume")
    assert result["score"] >= 70
    assert result["breakdown"]["skillsCoverage"] >= 0


def test_job_matcher_runs_through_agent_tool() -> None:
    result = AIServiceAgent().run(
        "job_matcher",
        {
            "structuredResume": sample_resume(),
            "jobs": [
                sample_job(),
                {"id": "job_2", "title": "Designer", "description": "Figma brand systems"},
            ],
            "limit": 2,
        },
    )

    assert_agent_metadata(result, "job_matcher", "match_jobs_to_candidate")
    assert result["matches"][0]["jobId"] == "job_1"


def test_job_matcher_preserves_company_names_from_nested_or_string_shapes() -> None:
    nested = AIServiceAgent().run(
        "job_matcher",
        {
            "structuredResume": sample_resume(),
            "jobs": [{**sample_job(), "companies": [{"name": "Zikra Infotech"}]}],
            "limit": 1,
        },
    )
    string_company = AIServiceAgent().run(
        "job_matcher",
        {
            "structuredResume": sample_resume(),
            "jobs": [{**sample_job(), "id": "job_2", "company": "Orbit Labs"}],
            "limit": 1,
        },
    )

    assert nested["matches"][0]["companyName"] == "Zikra Infotech"
    assert string_company["matches"][0]["companyName"] == "Orbit Labs"


def test_candidate_scorer_runs_through_agent_tool() -> None:
    result = AIServiceAgent().run(
        "candidate_scorer",
        {
            "job": sample_job(),
            "applications": [{"candidate_id": "cand_1", "resume_id": "resume_1"}],
            "resumes": [{"id": "resume_1", "structured_data": sample_resume()}],
        },
    )

    assert_agent_metadata(result, "candidate_scorer", "score_candidate_batch")
    assert result["rankings"][0]["candidateId"] == "cand_1"


def test_interview_features_run_through_agent_tools() -> None:
    generated = AIServiceAgent().run(
        "interview_generator",
        {
            "structuredResume": sample_resume(),
            "job": sample_job(),
            "focusAreas": ["FastAPI"],
        },
    )
    assert_agent_metadata(generated, "interview_generator", "generate_interview_kit")
    assert generated["questions"]

    evaluated = AIServiceAgent().run(
        "mock_interview_evaluator",
        {
            "interviewSessionId": "int_1",
            "question": "Explain FastAPI dependency injection.",
            "answer": (
                "FastAPI dependency injection lets us declare reusable providers for "
                "auth, database sessions, and services. For example, I used it to "
                "share a session factory and improved testability."
            ),
        },
    )
    assert_agent_metadata(evaluated, "mock_interview_evaluator", "evaluate_interview_response")
    assert evaluated["score"] >= 60


def test_chat_features_run_through_agent_tools() -> None:
    recruiter = AIServiceAgent().run(
        "hiring_assistant",
        {
            "recruiterId": "rec_1",
            "message": "Show me candidates with React and AWS experience.",
            "context": {"jobId": "job_1"},
        },
    )
    assert_agent_metadata(recruiter, "hiring_assistant", "recruiter_assistant_chat")
    assert recruiter["intent"] == "search_candidates"

    candidate = AIServiceAgent().run(
        "career_assistant",
        {
            "candidateId": "cand_1",
            "message": "How can I improve my resume for backend jobs?",
            "context": {"resumeId": "resume_1"},
        },
    )
    assert_agent_metadata(candidate, "career_assistant", "candidate_career_chat")
    assert candidate["intent"] == "resume_advice"


def test_unknown_agent_feature_returns_typed_error() -> None:
    result = AIServiceAgent().run("unknown_feature", {})

    assert result["success"] is False
    assert result["agent"]["status"] == "failed"
    assert result["error"]["code"] == "UNKNOWN_AGENT_FEATURE"


def test_deep_agent_preserves_jobs_after_context_offload() -> None:
    agent = HireOSDeepAgent()
    large_context = {
        "profile": {"desired_role": "AI Engineer"},
        "primaryResume": {
            "id": "resume_1",
            "title": "AI Resume",
            "structuredData": {
                **sample_resume(),
                "skills": ["Python", "FastAPI", "LangGraph", "OpenAI", "Docker"],
            },
        },
        "availableJobs": [
            {
                "id": "job_ai",
                "title": "AI Engineer",
                "description": "Build LangGraph agents with Python, OpenAI, FastAPI, Docker, and evaluation workflows.",
                "required_skills": ["Python", "LangGraph", "OpenAI", "FastAPI"],
            },
            {"id": "job_design", "title": "Designer", "description": "Figma design systems"},
        ],
        "largeNoise": "x" * 12000,
    }

    compacted, _summary = compact_context(large_context)
    state = {
        "run_id": "run_1",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "Find backend engineering jobs matching my skills",
        "context": {},
        "candidate_context": compacted,
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
    }

    result = agent._candidate_job_match_node(state)  # noqa: SLF001
    matches = result["tool_results"]["jobMatch"]["matches"]

    assert matches
    assert matches[0]["jobId"] == "job_ai"


def test_deep_agent_backend_job_match_filters_non_backend_roles() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_backend_filter",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "Am I eligible for senior backend roles? If yes, which backend roles are available?",
        "context": {},
        "candidate_context": {
            "primaryResume": {"structuredData": sample_resume()},
            "availableJobs": [
                {
                    "id": "job_backend",
                    "title": "Backend Engineer - Node.js",
                    "description": "Node.js Express PostgreSQL REST APIs",
                    "required_skills": ["Node.js", "Express", "PostgreSQL", "REST APIs"],
                },
                {
                    "id": "job_mobile",
                    "title": "Mobile App Developer - React Native",
                    "description": "React Native mobile UI and API integration",
                    "required_skills": ["React Native", "mobile UI", "API integration"],
                },
                {
                    "id": "job_cloud",
                    "title": "Cloud Platform Engineer",
                    "description": "AWS Kubernetes Terraform platform operations",
                    "required_skills": ["AWS", "Kubernetes", "Terraform"],
                },
                {
                    "id": "job_ai",
                    "title": "Full Stack AI Product Engineer",
                    "description": "Next.js LLM APIs and product slices",
                    "required_skills": ["Next.js", "LLM APIs"],
                },
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
    }

    result = agent._candidate_job_match_node(state)  # noqa: SLF001
    matches = result["tool_results"]["jobMatch"]["matches"]
    titles = {match["title"] for match in matches}

    assert titles == {"Backend Engineer - Node.js"}


def test_deep_agent_show_all_available_jobs_does_not_filter_to_keyword_hits() -> None:
    agent = HireOSDeepAgent()
    jobs = [
        {
            "id": f"job_{index}",
            "title": f"Open Role {index}",
            "description": "General open hiring role",
            "required_skills": ["communication"],
        }
        for index in range(12)
    ]
    state = {
        "run_id": "run_all_jobs",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "show me all the available jobs all the jobs",
        "context": {},
        "candidate_context": {
            "primaryResume": {"structuredData": sample_resume()},
            "availableJobs": jobs,
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
    }

    result = agent._candidate_job_match_node(state)  # noqa: SLF001
    matches = result["tool_results"]["jobMatch"]["matches"]

    assert len(matches) == 12


def test_deep_agent_broad_best_fit_scores_available_jobs_not_one_keyword_hit() -> None:
    agent = HireOSDeepAgent()
    jobs = [
        {
            "id": f"job_{index}",
            "title": f"Open Role {index}",
            "company": {"name": f"Company {index}"},
            "description": "Python APIs product engineering",
            "required_skills": ["Python", "APIs"],
        }
        for index in range(6)
    ]
    state = {
        "run_id": "run_best_fit",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "which job am i the best suitable for give company names and role both of them",
        "context": {},
        "candidate_context": {
            "primaryResume": {"structuredData": sample_resume()},
            "availableJobs": jobs,
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
    }

    result = agent._candidate_job_match_node(state)  # noqa: SLF001
    matches = result["tool_results"]["jobMatch"]["matches"]

    assert len(matches) == 6
    assert all(match["companyName"].startswith("Company") for match in matches)


def test_deep_agent_best_fit_top_five_honors_requested_count() -> None:
    agent = HireOSDeepAgent()
    jobs = [
        {
            "id": f"job_{index}",
            "title": f"Backend Role {index}",
            "company": {"name": f"Company {index}"},
            "description": "Python FastAPI APIs Postgres engineering",
            "required_skills": ["Python", "FastAPI", "Postgres"],
        }
        for index in range(7)
    ]
    state = {
        "run_id": "run_top_5",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "WHICH JOBS AM I THE BESTFIT FOR GIVE ME TOP 5 JOBS",
        "context": {},
        "candidate_context": {
            "primaryResume": {"structuredData": sample_resume()},
            "availableJobs": jobs,
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
    }

    result = agent._candidate_job_match_node(state)  # noqa: SLF001
    match = result["tool_results"]["jobMatch"]
    final = agent._compose_final_response({**result, "intent": "candidate_job_match"})  # noqa: SLF001

    assert match["mode"] == "best_fit"
    assert match["requestedCount"] == 5
    assert len(match["matches"]) == 5
    assert "top 5" in final["answer"]


def test_deep_agent_least_fit_jobs_sort_ascending_and_mark_mode() -> None:
    agent = HireOSDeepAgent()
    jobs = [
        {
            "id": "job_backend",
            "title": "Backend Engineer",
            "company": {"name": "Zikra Infortech"},
            "description": "Python FastAPI Postgres APIs",
            "required_skills": ["Python", "FastAPI", "Postgres"],
        },
        {
            "id": "job_design",
            "title": "Brand Designer",
            "company": {"name": "Design Co"},
            "description": "Figma brand identity illustration",
            "required_skills": ["Figma", "Brand design", "Illustration"],
        },
        {
            "id": "job_sales",
            "title": "Sales Development Representative",
            "company": {"name": "Revenue Co"},
            "description": "Outbound sales CRM lead qualification",
            "required_skills": ["Outbound sales", "CRM", "Lead qualification"],
        },
        {
            "id": "job_data",
            "title": "Data Platform Engineer",
            "company": {"name": "Data Co"},
            "description": "Python SQL Postgres ETL",
            "required_skills": ["Python", "SQL", "Postgres", "ETL"],
        },
    ]
    state = {
        "run_id": "run_least_fit",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "which jobs are the least fit for me the LEAST FIT FOR ME",
        "context": {},
        "candidate_context": {
            "primaryResume": {"structuredData": sample_resume()},
            "availableJobs": jobs,
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
    }

    result = agent._candidate_job_match_node(state)  # noqa: SLF001
    match = result["tool_results"]["jobMatch"]
    scores = [item["matchScore"] for item in match["matches"]]
    final = agent._compose_final_response({**result, "intent": "candidate_job_match"})  # noqa: SLF001

    assert match["mode"] == "least_fit"
    assert scores == sorted(scores)
    assert match["matches"][0]["jobId"] in {"job_design", "job_sales"}
    assert "least-fit" in final["answer"]


def test_deep_agent_roadmap_uses_job_context_not_generic_target() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_2",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "Make me a 2 month roadmap to become a proper AI engineer for the available AI roles in jobs",
        "context": {},
        "candidate_context": {
            "primaryResume": {"structuredData": sample_resume()},
            "availableJobs": [
                {
                    "id": "job_ai",
                    "title": "AI Engineer",
                    "description": "Python LangGraph OpenAI embeddings evaluation RAG FastAPI",
                    "required_skills": ["Python", "LangGraph", "OpenAI", "embeddings", "RAG"],
                }
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
    }

    result = agent._candidate_roadmap_node(state)  # noqa: SLF001
    roadmap = result["tool_results"]["roadmap"]
    themes = {week["theme"].lower() for week in roadmap["weeks"]}

    assert "target" not in themes
    assert any("langgraph" in theme or "openai" in theme or "embedding" in theme or "rag" in theme for theme in themes)


def test_deep_agent_ai_roadmap_filters_product_words() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_3",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "MAKE ME A ROADMAP FOR AI ENGINEER AVAILABLE JOBS IN 2 MONTHS",
        "context": {},
        "candidate_context": {
            "primaryResume": {"structuredData": sample_resume()},
            "availableJobs": [
                {
                    "id": "job_ai",
                    "title": "AI Engineer",
                    "description": "Build hiring applications with TypeScript and secure recruiter workflows, plus Python LangGraph OpenAI RAG embeddings.",
                    "required_skills": ["TypeScript", "Python", "LangGraph", "OpenAI", "RAG", "embeddings"],
                }
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
    }

    result = agent._candidate_roadmap_node(state)  # noqa: SLF001
    roadmap = result["tool_results"]["roadmap"]
    themes = {week["theme"].lower() for week in roadmap["weeks"]}

    assert not {"jobs", "applications", "recruiter", "hiring"} & themes
    assert any(theme in themes for theme in {"python", "langgraph", "openai api", "rag", "embeddings"})


def test_deep_agent_roadmap_can_include_projected_eligible_jobs() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_eligible_jobs",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "make me a 2 month ai engineering roadmap and tell me which jobs i will be eligible for after doing this roadmap, include projects",
        "context": {},
        "candidate_context": {
            "primaryResume": {"structuredData": sample_resume()},
            "availableJobs": [
                {
                    "id": "job_ai",
                    "title": "AI Engineer",
                    "company": {"name": "Zikra Infotech"},
                    "description": "Python LangGraph OpenAI embeddings evaluation RAG FastAPI",
                    "required_skills": ["Python", "LangGraph", "OpenAI", "embeddings", "RAG", "evaluation"],
                }
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
    }

    result = agent._candidate_roadmap_node(state)  # noqa: SLF001
    roadmap = result["tool_results"]["roadmap"]

    assert roadmap["eligibleJobsAfterRoadmap"]
    assert roadmap["weeks"][0]["project"]["name"]
    assert roadmap["eligibleJobsAfterRoadmap"][0]["title"] == "AI Engineer"
    assert roadmap["eligibleJobsAfterRoadmap"][0]["projectedScore"] >= roadmap["eligibleJobsAfterRoadmap"][0]["currentScore"]


def test_deep_agent_roadmap_respects_one_month_above_skills_memory() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_above_skills_roadmap",
        "thread_id": "thread_context",
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "make me a 1 month roadmap for the above skills",
        "context": {},
        "candidate_context": {
            "primaryResume": {"structuredData": sample_resume()},
            "availableJobs": [
                {
                    "id": "job_design",
                    "title": "Product Designer",
                    "description": "UI UX Figma design systems prototype product design",
                    "required_skills": ["UI/UX", "Figma", "Design systems"],
                }
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
        "memories": [
            {
                "content": {
                    "intent": "candidate_job_search",
                    "goal": "are there any sales or marketing or HR roles open in the available jobs",
                    "renderType": "markdown",
                    "answer": "I found jobs related to sales, marketing, HR, and recruiting.",
                    "uiSummary": {
                        "queryTerms": ["sales", "marketing", "hr", "recruiting"],
                        "matches": [
                            {
                                "title": "Digital Marketing Specialist",
                                "companyName": "Zikra Infortech",
                                "requiredSkills": ["SEO", "Content marketing", "Paid campaigns", "Analytics"],
                            },
                            {
                                "title": "HR and Talent Acquisition Specialist",
                                "companyName": "Zikra Infortech",
                                "requiredSkills": ["Recruiting", "Candidate screening", "HR operations"],
                            },
                            {
                                "title": "Sales Development Representative",
                                "companyName": "Zikra Infortech",
                                "requiredSkills": ["Outbound sales", "Lead qualification", "CRM usage"],
                            },
                        ],
                    },
                }
            }
        ],
    }

    result = agent._candidate_roadmap_node(state)  # noqa: SLF001
    roadmap = result["tool_results"]["roadmap"]
    focus = {str(item).lower() for item in roadmap["focusAreas"]}
    themes = {str(week["theme"]).lower() for week in roadmap["weeks"]}

    assert roadmap["durationWeeks"] == 4
    assert len(roadmap["weeks"]) == 4
    assert {"sales", "marketing", "hr", "recruiting"} & focus
    assert not {"ui/ux", "figma", "design systems"} & themes


def test_deep_agent_roadmap_uses_latest_job_gap_skills_over_older_ai_search() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_fastapi_gap_roadmap",
        "thread_id": "thread_context",
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "make me a 1 month roadmap on to learn the above skills",
        "context": {},
        "candidate_context": {
            "primaryResume": {"structuredData": sample_resume()},
            "availableJobs": [
                {
                    "id": "job_design",
                    "title": "Product Designer - AI Hiring",
                    "description": "Dashboard UX Figma design systems prototyping",
                    "required_skills": ["Dashboard UX", "Design systems", "Prototyping"],
                }
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
        "memories": [
            {
                "content": {
                    "intent": "candidate_job_search",
                    "goal": "are there any AI roles available in jobs available",
                    "renderType": "markdown",
                    "uiSummary": {
                        "queryTerms": ["ai", "machine learning", "ml", "llm", "rag", "langgraph"],
                        "matches": [
                            {
                                "title": "Product Designer - AI Hiring",
                                "companyName": "Zikra Infortech",
                                "requiredSkills": ["Product design", "Figma", "Dashboard UX", "Design systems", "Prototyping"],
                            }
                        ],
                    },
                }
            },
            {
                "content": {
                    "intent": "candidate_job_gap",
                    "goal": "Senior Python FastAPI Engineer missing skills",
                    "renderType": "markdown",
                    "answer": "Missing required skills: FastAPI, Pydantic, API design. Nice-to-have skills: LangGraph, Celery, OpenAI API.",
                    "uiSummary": {
                        "job": {"title": "Senior Python FastAPI Engineer", "companyName": "Zikra Infortech"},
                        "gapSkills": ["FastAPI", "Pydantic", "API design", "LangGraph", "Celery", "OpenAI API"],
                        "matchedSkills": ["Python", "PostgreSQL"],
                    },
                }
            },
        ],
    }

    result = agent._candidate_roadmap_node(state)  # noqa: SLF001
    roadmap = result["tool_results"]["roadmap"]
    focus = {str(item).lower() for item in roadmap["focusAreas"]}
    themes = {str(week["theme"]).lower() for week in roadmap["weeks"]}

    assert roadmap["durationWeeks"] == 4
    assert len(roadmap["weeks"]) == 4
    assert {"fastapi", "pydantic", "api design"} <= focus
    assert not {"dashboard ux", "design systems", "prototyping", "figma"} & themes


def test_deep_agent_blockchain_roadmap_overrides_stale_ai_memory() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_blockchain_roadmap",
        "thread_id": "thread_context",
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "make me roadmap to learn blockchain in 1 month complete roadmap",
        "context": {},
        "candidate_context": {
            "primaryResume": {"structuredData": sample_resume()},
            "availableJobs": [
                {
                    "id": "job_ai",
                    "title": "Full Stack AI Product Engineer",
                    "description": "FastAPI LLM APIs Pydantic slices service",
                    "required_skills": ["FastAPI", "LLM APIs", "Pydantic"],
                }
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
        "memories": [
            {
                "content": {
                    "intent": "candidate_roadmap",
                    "renderType": "roadmap",
                    "uiSummary": {
                        "focusAreas": ["FastAPI", "LLM APIs", "Pydantic", "service"],
                        "weekThemes": ["FastAPI", "LLM APIs", "Pydantic", "service"],
                    },
                }
            }
        ],
    }

    result = agent._candidate_roadmap_node(state)  # noqa: SLF001
    roadmap = result["tool_results"]["roadmap"]
    focus = {str(item).lower() for item in roadmap["focusAreas"]}
    themes = {str(week["theme"]).lower() for week in roadmap["weeks"]}

    assert roadmap["durationWeeks"] == 4
    assert "blockchain" in focus
    assert not {"fastapi", "llm apis", "pydantic", "service"} & themes
    assert any("blockchain" in theme for theme in themes)


def test_deep_agent_project_ideas_follow_latest_blockchain_roadmap() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_blockchain_project_followup",
        "thread_id": "thread_context",
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "any sample project you recommend me make that incorporate all the above skills ?",
        "context": {},
        "candidate_context": {"primaryResume": {"structuredData": sample_resume()}},
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
        "intent": "candidate_project_ideas",
        "memories": [
            {
                "content": {
                    "intent": "candidate_roadmap",
                    "renderType": "roadmap",
                    "uiSummary": {
                        "focusAreas": ["Solidity", "smart contracts", "Ethereum", "Hardhat", "wallet integration"],
                        "weekThemes": ["Solidity", "Smart Contracts", "Ethereum", "Hardhat"],
                    },
                }
            }
        ],
    }

    answer = agent._project_ideas_answer(state)  # noqa: SLF001
    intent = agent._detect_intent(state["message"], "candidate")  # noqa: SLF001

    assert intent == "candidate_project_ideas"
    assert "Portfolio" in answer or "project" in answer.lower()
    assert "Solidity" in answer
    assert "Resume-to-job RAG matcher" not in answer
    assert "Skills to learn for higher salary growth" not in answer


def test_deep_agent_job_eligibility_followup_routes_to_job_match() -> None:
    agent = HireOSDeepAgent()

    intent = agent._detect_intent("which jobs will i be eligible for after doing the above roadmap ?", "candidate")  # noqa: SLF001

    assert intent == "candidate_job_match"


def test_deep_agent_best_fit_apply_question_routes_to_job_match() -> None:
    agent = HireOSDeepAgent()

    intent = agent._detect_intent("which available jobs i should apply or i am the best fit?", "candidate")  # noqa: SLF001

    assert intent == "candidate_job_match"


def test_deep_agent_suitable_singular_job_question_routes_to_job_match() -> None:
    agent = HireOSDeepAgent()

    intent = agent._detect_intent("which job am i the best suitable for give company names and role both of them", "candidate")  # noqa: SLF001

    assert intent == "candidate_job_match"


def test_deep_agent_from_that_list_followup_routes_to_job_match() -> None:
    agent = HireOSDeepAgent()

    intent = agent._detect_intent("Which backend role from that list should I apply to first and why?", "candidate")  # noqa: SLF001

    assert intent == "candidate_job_match"


def test_deep_agent_two_week_prep_plan_routes_to_roadmap() -> None:
    agent = HireOSDeepAgent()

    intent = agent._detect_intent("Give me a 2 week prep plan for the strongest backend role above.", "candidate")  # noqa: SLF001

    assert intent == "candidate_roadmap"


def test_deep_agent_senior_backend_readiness_has_verdict() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_4",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "AM I READY FOR A SENIOR BACKEND DEVELOPER ?",
        "context": {},
        "candidate_context": {
            "primaryResume": {"structuredData": sample_resume()},
            "availableJobs": [
                {
                    "id": "job_backend",
                    "title": "Senior Backend Developer",
                    "description": "Python APIs system design distributed systems Postgres Redis observability testing leadership",
                    "required_skills": ["Python", "system design", "Postgres", "Redis", "observability"],
                }
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
    }

    result = agent._candidate_readiness_node(state)  # noqa: SLF001
    readiness = result["tool_results"]["readiness"]
    answer = agent._readiness_answer(readiness)  # noqa: SLF001

    assert readiness["targetRole"] == "Senior Backend Developer"
    assert readiness["score"] > 0
    assert "Readiness score" in answer
    assert "Ask me for a roadmap" not in answer


def test_deep_agent_senior_level_readiness_uses_specific_target_role() -> None:
    agent = HireOSDeepAgent()

    assert agent._target_role_from_message("Am I ready for senior-level roles?") == "Senior-level Software Roles"  # noqa: SLF001


def test_deep_agent_general_answer_counts_available_ai_roles() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_ai_roles",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "i need to be an AI Engineer how many AI roles are available in jobs",
        "context": {},
        "candidate_context": {
            "availableJobs": [
                {
                    "id": "job_ai",
                    "title": "AI Engineer",
                    "company": {"name": "Zikra Infotech"},
                    "description": "Build LangGraph RAG systems with OpenAI and embeddings.",
                    "required_skills": ["Python", "LangGraph", "OpenAI", "RAG"],
                },
                {"id": "job_ops", "title": "Operations Associate", "description": "Vendor support and reporting."},
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
    }

    answer = agent._general_answer(state)  # noqa: SLF001

    assert "1 AI-focused role" in answer
    assert "AI Engineer" in answer
    assert "Zikra Infotech" in answer
    assert "Ask me for a roadmap" not in answer


def test_deep_agent_general_answer_explains_langchain() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_langchain",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "what is langchain ?",
        "context": {},
        "candidate_context": {},
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
    }

    answer = agent._general_answer(state)  # noqa: SLF001

    assert "LangChain" in answer
    assert "LangGraph" in answer
    assert "Ask me for a roadmap" not in answer


def test_deep_agent_general_answer_explains_ai_agent() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_agent_concept",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "what is agent",
        "context": {},
        "candidate_context": {},
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
    }

    answer = agent._general_answer(state)  # noqa: SLF001

    assert "AI agent" in answer
    assert "tools" in answer.lower()
    assert "LangGraph" in answer
    assert "Ask me for a roadmap" not in answer


def test_deep_agent_salary_growth_question_returns_career_advice() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_salary_growth",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "What skills should I learn to increase my salary?",
        "context": {},
        "candidate_context": {
            "primaryResume": {"structuredData": {"skills": ["Python", "REST API Integration", "Docker"]}},
            "availableJobs": [
                {
                    "id": "job_cloud",
                    "title": "Cloud Platform Engineer",
                    "company": {"name": "NovaCloud"},
                    "max_salary": 150000,
                    "required_skills": ["AWS", "Kubernetes", "Terraform", "Docker", "Linux"],
                },
                {
                    "id": "job_ai",
                    "title": "AI Integration Engineer",
                    "company": {"name": "Zikra Infortech"},
                    "max_salary": 140000,
                    "required_skills": ["Python", "OpenAI", "LangGraph", "RAG"],
                },
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
        "intent": "candidate_career_advice",
    }

    final = agent._compose_final_response(state)  # noqa: SLF001
    answer = final["answer"]

    assert agent._detect_intent(state["message"], "candidate") == "candidate_career_advice"  # noqa: SLF001
    assert "Skills to learn" in answer
    assert "Kubernetes" in answer
    assert "Cloud Platform Engineer" in answer
    assert "Ask me for a roadmap" not in answer


def test_deep_agent_marketing_sales_question_searches_available_jobs() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_marketing_sales",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "are there any marketing or sales related job available ?",
        "context": {},
        "candidate_context": {
            "availableJobs": [
                {
                    "id": "job_sales",
                    "title": "Sales Development Representative",
                    "company": {"name": "Zikra Infortech"},
                    "department": "Sales",
                    "required_skills": ["Lead generation", "CRM", "Outreach"],
                },
                {
                    "id": "job_marketing",
                    "title": "Marketing Growth Associate",
                    "company": {"name": "BrightLabs"},
                    "department": "Marketing",
                    "required_skills": ["Campaigns", "SEO", "Content"],
                },
                {
                    "id": "job_backend",
                    "title": "Backend Engineer",
                    "company": {"name": "Zikra Infortech"},
                    "required_skills": ["Node.js", "PostgreSQL"],
                },
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
        "intent": "candidate_job_search",
    }

    final = agent._compose_final_response(state)  # noqa: SLF001
    answer = final["answer"]

    assert agent._detect_intent(state["message"], "candidate") == "candidate_job_search"  # noqa: SLF001
    assert "Sales Development Representative" in answer
    assert "Marketing Growth Associate" in answer
    assert "Backend Engineer" not in answer
    assert "Ask me for a roadmap" not in answer


def test_deep_agent_sales_marketing_hr_available_jobs_routes_to_search_not_matching() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_sales_marketing_hr",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "are there any sales or marketing or HR roles open in the available jobs ??",
        "context": {},
        "candidate_context": {
            "availableJobs": [
                {
                    "id": "job_sales",
                    "title": "Sales Development Representative",
                    "company": {"name": "Zikra Infortech"},
                    "department": "Sales",
                    "required_skills": ["Outbound sales", "CRM usage"],
                },
                {
                    "id": "job_hr",
                    "title": "Recruiting Operations Specialist",
                    "company": {"name": "TalentForge Labs"},
                    "department": "Human Resources",
                    "required_skills": ["Recruiting workflows", "ATS", "Coordinator support"],
                },
                {
                    "id": "job_backend",
                    "title": "Backend Engineer",
                    "company": {"name": "Zikra Infortech"},
                    "required_skills": ["Node.js", "PostgreSQL"],
                },
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
        "intent": "candidate_job_search",
    }

    final = agent._compose_final_response(state)  # noqa: SLF001
    answer = final["answer"]

    assert agent._detect_intent(state["message"], "candidate") == "candidate_job_search"  # noqa: SLF001
    assert "Sales Development Representative" in answer
    assert "Recruiting Operations Specialist" in answer
    assert "Backend Engineer" not in answer
    assert "ranked" not in answer.lower()


def test_deep_agent_show_all_jobs_still_routes_to_job_match() -> None:
    agent = HireOSDeepAgent()

    intent = agent._detect_intent("show me all the available jobs all the jobs", "candidate")  # noqa: SLF001

    assert intent == "candidate_job_match"


def test_deep_agent_job_description_prompt_returns_requested_job_detail() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_job_detail",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "what is job description fro the DevOps Engineer Zikra Infotech job",
        "context": {},
        "candidate_context": {
            "availableJobs": [
                {
                    "id": "job_devops",
                    "title": "DevOps Engineer",
                    "companies": {"name": "Zikra Infortech"},
                    "description": "Own CI/CD pipelines, Docker deployments, Kubernetes operations, monitoring, and cloud reliability.",
                    "required_skills": ["Docker", "Kubernetes", "CI/CD", "AWS"],
                    "nice_to_have_skills": ["Terraform", "Linux"],
                    "location": "Lahore, Pakistan",
                    "remote_type": "hybrid",
                    "employment_type": "full_time",
                    "seniority": "mid",
                },
                {"id": "job_mobile", "title": "Mobile Engineer", "company": {"name": "Zikra Infortech"}},
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
        "intent": "candidate_job_detail",
    }

    final = agent._compose_final_response(state)  # noqa: SLF001
    answer = final["answer"]

    assert agent._detect_intent(state["message"], "candidate") == "candidate_job_detail"  # noqa: SLF001
    assert final["renderType"] == "markdown"
    assert "DevOps Engineer" in answer
    assert "Zikra Infortech" in answer
    assert "Kubernetes" in answer
    assert "Ask me for a roadmap" not in answer


def test_deep_agent_general_answer_explains_kubernetes() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_kubernetes",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "what is Kubernetes",
        "context": {},
        "candidate_context": {},
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
    }

    answer = agent._general_answer(state)  # noqa: SLF001

    assert "Kubernetes" in answer
    assert "containers" in answer
    assert "DevOps Engineer" in answer
    assert "Ask me for a roadmap" not in answer


def test_deep_agent_job_gap_prompt_returns_missing_skills_for_requested_job() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_job_gap",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "what skill i need to learn to get 100% score in DevOps Engineer Zikra Infortech job or what skills are missing",
        "context": {},
        "candidate_context": {
            "primaryResume": {"structuredData": {"skills": ["Python", "REST API Integration"]}},
            "availableJobs": [
                {
                    "id": "job_devops",
                    "title": "DevOps Engineer",
                    "companies": {"name": "Zikra Infortech"},
                    "description": "Improve deployment pipelines and runtime reliability.",
                    "required_skills": ["Docker", "Linux", "CI/CD", "Cloud deployments", "Monitoring"],
                    "nice_to_have_skills": ["Kubernetes", "Terraform", "AWS", "Railway", "Render"],
                }
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
        "intent": "candidate_job_gap",
    }

    final = agent._compose_final_response(state)  # noqa: SLF001
    answer = final["answer"]

    assert agent._detect_intent(state["message"], "candidate") == "candidate_job_gap"  # noqa: SLF001
    assert "Skill gaps for DevOps Engineer at Zikra Infortech" in answer
    assert "Docker" in answer
    assert "Kubernetes" in answer
    assert "Ask me for a roadmap" not in answer


def test_deep_agent_persisted_final_response_excludes_large_ui_payload() -> None:
    agent = HireOSDeepAgent()
    persisted = agent._persisted_final_response(  # noqa: SLF001
        {
            "answer": "I ranked 10 jobs.",
            "renderType": "job_matches",
            "confidence": 0.8,
            "uiPayload": {"matches": [{"evidence": ["large"]}]},
        }
    )

    assert persisted == {"answer": "I ranked 10 jobs.", "renderType": "job_matches", "confidence": 0.8}


def test_deep_agent_general_answer_explains_langgraph_comparison() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_langgraph",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "How is LangGraph different from LangChain?",
        "context": {},
        "candidate_context": {},
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
    }

    answer = agent._general_answer(state)  # noqa: SLF001

    assert "LangGraph" in answer
    assert "LangChain" in answer
    assert "state" in answer.lower()
    assert "Ask me for a roadmap" not in answer


def test_deep_agent_project_ideas_followup_does_not_rebuild_generic_roadmap() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_project_ideas",
        "thread_id": None,
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "recommend me what projects i should make regarding the above roadmap recommend me demo project to learn",
        "context": {},
        "candidate_context": {"primaryResume": {"structuredData": sample_resume()}},
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
        "intent": "candidate_project_ideas",
        "memories": [{"content": {"goal": "candidate_roadmap: make me roadmap for AI engineer for 2 months"}}],
    }

    answer = agent._project_ideas_answer(state)  # noqa: SLF001
    intent = agent._detect_intent(state["message"], "candidate")  # noqa: SLF001

    assert intent == "candidate_project_ideas"
    assert "project" in answer.lower()
    assert "roadmap" in answer.lower() or "AI" in answer
    assert "TypeScript evidence project" not in answer
    assert "Posting evidence project" not in answer


def test_deep_agent_root_task_instruction_resolves_above_skills_without_stale_prompt_override() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_task_instruction",
        "thread_id": "thread_context",
        "user_id": "candidate_1",
        "role": "candidate",
        "company_ids": [],
        "message": "make me a 1 month roadmap for the above skills",
        "context": {},
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
        "memories": [
            {
                "content": {
                    "intent": "candidate_job_gap",
                    "uiSummary": {
                        "gapSkills": ["FastAPI", "Pydantic", "API design", "LangGraph"],
                    },
                }
            },
            {
                "content": {
                    "intent": "candidate_roadmap",
                    "uiSummary": {
                        "focusAreas": ["UI/UX", "Figma", "Design systems"],
                    },
                }
            },
        ],
    }

    instruction = agent._root_task_instruction(state, "candidate_roadmap", "candidate_roadmap: make me a 1 month roadmap for the above skills")  # noqa: SLF001
    focus = {str(item).lower() for item in instruction["focusAreas"]}

    assert instruction["durationWeeks"] == 4
    assert instruction["usePriorContext"] is True
    assert {"fastapi", "pydantic", "api design"} & focus


def test_deep_agent_recruiter_strongest_applicants_returns_applicant_payload_not_jobs() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_recruiter_applicants",
        "thread_id": None,
        "user_id": "recruiter_1",
        "role": "recruiter",
        "company_ids": ["company_1"],
        "message": "Show me the strongest applicants for my open jobs.",
        "context": {},
        "recruiter_context": {
            "jobs": [
                {
                    "id": "job_backend",
                    "title": "Backend Engineer - Hiring Marketplace",
                    "company": {"name": "Zikra Infortech"},
                    "required_skills": ["Python", "FastAPI", "PostgreSQL"],
                    "applicantCount": 2,
                },
                {
                    "id": "job_design",
                    "title": "Product Designer - AI Hiring",
                    "company": {"name": "Zikra Infortech"},
                    "required_skills": ["Figma", "Design systems"],
                    "applicantCount": 1,
                },
            ],
            "applicants": [
                {
                    "job_id": "job_backend",
                    "status": "applied",
                    "users": {"full_name": "Ayesha Khan"},
                    "resumes": {"structured_data": {"skills": ["Python", "FastAPI", "Docker"]}},
                },
                {
                    "job_id": "job_design",
                    "status": "applied",
                    "users": {"full_name": "Bilal Ahmed"},
                    "resumes": {"structured_data": {"skills": ["Figma"]}},
                },
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
        "intent": "recruiter_general",
    }

    final = agent._compose_final_response(state)  # noqa: SLF001
    payload = final["uiPayload"]

    assert final["renderType"] == "recruiter_applicants"
    assert payload["title"] == "Strongest Applicants"
    assert payload["candidates"][0]["name"] == "Ayesha Khan"
    assert payload["candidates"][0]["jobTitle"] == "Backend Engineer - Hiring Marketplace"
    assert "jobs" not in payload


def test_deep_agent_recruiter_jobs_with_applicants_still_returns_jobs_payload() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_recruiter_jobs",
        "thread_id": None,
        "user_id": "recruiter_1",
        "role": "recruiter",
        "company_ids": ["company_1"],
        "message": "List my open jobs where candidates have applied.",
        "context": {},
        "recruiter_context": {
            "jobs": [
                {
                    "id": "job_backend",
                    "title": "Backend Engineer - Hiring Marketplace",
                    "company": {"name": "Zikra Infortech"},
                    "required_skills": ["Python", "FastAPI"],
                },
                {
                    "id": "job_empty",
                    "title": "No Applicant Role",
                    "company": {"name": "Zikra Infortech"},
                    "required_skills": ["Support"],
                },
            ],
            "applicants": [
                {
                    "job_id": "job_backend",
                    "status": "applied",
                    "users": {"full_name": "Ayesha Khan"},
                    "resumes": {"structured_data": {"skills": ["Python"]}},
                },
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
        "intent": "recruiter_general",
    }

    final = agent._compose_final_response(state)  # noqa: SLF001
    payload = final["uiPayload"]

    assert final["renderType"] == "recruiter_jobs"
    assert payload["title"] == "Jobs With Applicants"
    assert len(payload["jobs"]) == 1
    assert payload["jobs"][0]["title"] == "Backend Engineer - Hiring Marketplace"


def test_deep_agent_recruiter_applicant_score_question_returns_score_payload() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_recruiter_applicant_score",
        "thread_id": None,
        "user_id": "recruiter_1",
        "role": "recruiter",
        "company_ids": ["company_1"],
        "message": "what is the score for this applicant Zarnab Ali Digital Marketing Specialist Zikra Infortech",
        "context": {},
        "recruiter_context": {
            "jobs": [
                {
                    "id": "job_marketing",
                    "title": "Digital Marketing Specialist",
                    "company": {"name": "Zikra Infortech"},
                    "required_skills": ["SEO", "Content marketing", "Paid campaigns", "Analytics", "Social media"],
                },
                {
                    "id": "job_backend",
                    "title": "Backend Engineer - Hiring Marketplace",
                    "company": {"name": "Zikra Infortech"},
                    "required_skills": ["Python", "FastAPI"],
                },
            ],
            "applicants": [
                {
                    "id": "app_marketing",
                    "candidate_id": "candidate_zarnab",
                    "job_id": "job_marketing",
                    "status": "applied",
                    "users": {"full_name": "Zarnab Ali"},
                    "resumes": {
                        "id": "resume_zarnab",
                        "structured_data": {
                            "skills": ["SEO", "Content marketing", "Social media", "Analytics"],
                            "projects": [{"name": "Growth campaign"}],
                            "experience": [{"title": "Marketing Associate", "company": "Acme"}],
                        },
                    },
                }
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
        "intent": "recruiter_general",
    }

    final = agent._compose_final_response(state)  # noqa: SLF001
    payload = final["uiPayload"]
    candidate = payload["candidates"][0]

    assert final["renderType"] == "recruiter_applicants"
    assert payload["title"] == "Applicant Score"
    assert payload["summary"].startswith("Zarnab Ali scores")
    assert candidate["name"] == "Zarnab Ali"
    assert candidate["jobTitle"] == "Digital Marketing Specialist"
    assert candidate["score"] > 0
    assert "jobs" not in payload


def test_deep_agent_recruiter_interview_uses_top_applicant_and_job_context() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_recruiter_interview",
        "thread_id": None,
        "user_id": "recruiter_1",
        "role": "recruiter",
        "company_ids": ["company_1"],
        "message": "What interview focus should I use for top candidates?",
        "context": {},
        "recruiter_context": {
            "jobs": [
                {
                    "id": "job_backend",
                    "title": "Senior Python FastAPI Engineer",
                    "company": {"name": "Zikra Infortech"},
                    "description": "Build production FastAPI services with Pydantic, PostgreSQL, Celery, and API design.",
                    "required_skills": ["Python", "FastAPI", "Pydantic", "PostgreSQL", "Celery", "API design"],
                    "applicantCount": 2,
                }
            ],
            "applicants": [
                {
                    "id": "app_1",
                    "candidate_id": "candidate_1",
                    "job_id": "job_backend",
                    "status": "applied",
                    "users": {"full_name": "Ayesha Khan"},
                    "resumes": {
                        "structured_data": {
                            "skills": ["Python", "FastAPI", "PostgreSQL", "Docker"],
                            "projects": [{"name": "API platform"}],
                            "experience": [{"title": "Backend Engineer", "company": "Acme"}],
                        }
                    },
                }
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
        "intent": "recruiter_interview",
    }

    result = agent._recruiter_interview_node(state)  # noqa: SLF001
    final = agent._compose_final_response({**result, "intent": "recruiter_interview"})  # noqa: SLF001
    payload = final["uiPayload"]
    questions = payload["questions"]

    assert final["renderType"] == "interview_kit"
    assert questions
    assert payload["target"]["candidateName"] == "Ayesha Khan"
    assert payload["target"]["jobTitle"] == "Senior Python FastAPI Engineer"
    assert any("FastAPI" in question["question"] or "API" in question["question"] for question in questions)


def test_deep_agent_recruiter_interview_typo_prompt_wins_over_score_intent() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_recruiter_interview_typo",
        "thread_id": None,
        "user_id": "recruiter_1",
        "role": "recruiter",
        "company_ids": ["company_1"],
        "message": "gernerate me interveiw question for this role Backend Engineer - Node.js Zikra Infortech fro this candidate Osama ZIkra",
        "context": {},
        "recruiter_context": {
            "jobs": [
                {
                    "id": "job_node",
                    "title": "Backend Engineer - Node.js",
                    "company": {"name": "Zikra Infortech"},
                    "description": "Build Node.js Express REST APIs with PostgreSQL and secure backend services.",
                    "required_skills": ["Node.js", "TypeScript", "REST APIs", "PostgreSQL", "Express"],
                    "applicantCount": 1,
                }
            ],
            "applicants": [
                {
                    "id": "app_osama",
                    "candidate_id": "candidate_osama",
                    "job_id": "job_node",
                    "status": "applied",
                    "users": {"full_name": "Osama ZIkra"},
                    "resumes": {
                        "structured_data": {
                            "skills": ["Node.js", "Express", "PostgreSQL", "REST APIs"],
                            "projects": [{"name": "Marketplace API"}],
                            "experience": [{"title": "Backend Developer", "company": "Tech Co"}],
                        }
                    },
                }
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
    }

    assert agent._detect_intent(state["message"], "recruiter") == "recruiter_interview"  # noqa: SLF001
    result = agent._recruiter_interview_node({**state, "intent": "recruiter_interview"})  # noqa: SLF001
    final = agent._compose_final_response({**result, "intent": "recruiter_interview"})  # noqa: SLF001

    assert final["renderType"] == "interview_kit"
    assert final["uiPayload"]["questions"]
    assert final["uiPayload"]["target"]["candidateName"] == "Osama ZIkra"
    assert final["uiPayload"]["target"]["jobTitle"] == "Backend Engineer - Node.js"


def test_deep_agent_recruiter_interview_kit_typo_for_role_uses_selected_job() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_recruiter_interview_kit_typo",
        "thread_id": None,
        "user_id": "recruiter_1",
        "role": "recruiter",
        "company_ids": ["company_1"],
        "message": "generate inteview kit for this role Full Stack AI Product Engineer Zikra Infortech",
        "context": {},
        "recruiter_context": {
            "jobs": [
                {
                    "id": "job_fullstack_ai",
                    "title": "Full Stack AI Product Engineer",
                    "company": {"name": "Zikra Infortech"},
                    "description": "Build full-stack AI product features with Next.js, Node.js, FastAPI, PostgreSQL, and LLM APIs.",
                    "required_skills": ["Next.js", "Node.js", "FastAPI", "PostgreSQL", "LLM APIs"],
                    "applicantCount": 4,
                }
            ],
            "applicants": [
                {
                    "id": "app_fullstack_1",
                    "candidate_id": "candidate_1",
                    "job_id": "job_fullstack_ai",
                    "status": "applied",
                    "users": {"full_name": "Ayesha Khan"},
                    "resumes": {
                        "structured_data": {
                            "skills": ["Next.js", "Node.js", "FastAPI", "PostgreSQL"],
                            "projects": [{"name": "AI dashboard"}],
                            "experience": [{"title": "Full Stack Engineer", "company": "Acme"}],
                        }
                    },
                }
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
    }

    assert agent._detect_intent(state["message"], "recruiter") == "recruiter_interview"  # noqa: SLF001
    result = agent._recruiter_interview_node({**state, "intent": "recruiter_interview"})  # noqa: SLF001
    final = agent._compose_final_response({**result, "intent": "recruiter_interview"})  # noqa: SLF001

    assert final["renderType"] == "interview_kit"
    assert final["uiPayload"]["questions"]
    assert final["uiPayload"]["target"]["jobTitle"] == "Full Stack AI Product Engineer"


def test_deep_agent_recruiter_interview_normalizes_nested_question_payload() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_recruiter_interview_nested",
        "thread_id": None,
        "user_id": "recruiter_1",
        "role": "recruiter",
        "company_ids": ["company_1"],
        "message": "Generate interview questions.",
        "context": {},
        "recruiter_context": {},
        "events": [],
        "warnings": [],
        "tool_results": {
            "interviewTarget": {"candidateName": "Ayesha Khan", "jobTitle": "Senior Python FastAPI Engineer"},
            "interviewKit": {
                "data": {
                    "questions": [
                        {
                            "prompt": "Explain how you would design FastAPI dependencies for auth and database sessions.",
                            "category": "technical",
                            "skill_tested": "FastAPI",
                        }
                    ],
                    "focusAreas": ["FastAPI"],
                    "difficulty": "medium",
                }
            },
        },
        "status": "running",
        "intent": "recruiter_interview",
    }

    final = agent._compose_final_response(state)  # noqa: SLF001
    question = final["uiPayload"]["questions"][0]

    assert final["renderType"] == "interview_kit"
    assert question["question"].startswith("Explain how you would design FastAPI")
    assert question["type"] == "technical"
    assert question["skillTested"] == "FastAPI"


def test_deep_agent_recruiter_max_applicant_jobs_returns_only_most_applied_roles() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_recruiter_max_applicants",
        "thread_id": None,
        "user_id": "recruiter_1",
        "role": "recruiter",
        "company_ids": ["company_1"],
        "message": "which jobs has the maximum applicants ?",
        "context": {},
        "recruiter_context": {
            "jobs": [
                {
                    "id": "job_backend",
                    "title": "Backend Engineer - Hiring Marketplace",
                    "company": {"name": "Zikra Infortech"},
                    "required_skills": ["Node.js", "TypeScript"],
                },
                {
                    "id": "job_fullstack",
                    "title": "Full Stack AI Product Engineer",
                    "company": {"name": "Zikra Infortech"},
                    "required_skills": ["Next.js", "FastAPI"],
                },
                {
                    "id": "job_marketing",
                    "title": "Digital Marketing Specialist",
                    "company": {"name": "Zikra Infortech"},
                    "required_skills": ["SEO"],
                },
            ],
            "applicants": [
                {"id": "a1", "candidate_id": "c1", "job_id": "job_backend", "users": {"full_name": "One"}, "resumes": {"structured_data": {"skills": ["Node.js"]}}},
                {"id": "a2", "candidate_id": "c2", "job_id": "job_backend", "users": {"full_name": "Two"}, "resumes": {"structured_data": {"skills": ["TypeScript"]}}},
                {"id": "a3", "candidate_id": "c3", "job_id": "job_fullstack", "users": {"full_name": "Three"}, "resumes": {"structured_data": {"skills": ["Next.js"]}}},
                {"id": "a4", "candidate_id": "c4", "job_id": "job_fullstack", "users": {"full_name": "Four"}, "resumes": {"structured_data": {"skills": ["FastAPI"]}}},
                {"id": "a5", "candidate_id": "c5", "job_id": "job_marketing", "users": {"full_name": "Five"}, "resumes": {"structured_data": {"skills": ["SEO"]}}},
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
        "intent": "recruiter_general",
    }

    final = agent._compose_final_response(state)  # noqa: SLF001
    payload = final["uiPayload"]
    titles = {job["title"] for job in payload["jobs"]}

    assert final["renderType"] == "recruiter_jobs"
    assert payload["title"] == "Most Applied Jobs"
    assert titles == {"Backend Engineer - Hiring Marketplace", "Full Stack AI Product Engineer"}
    assert all(job["applicantCount"] == 2 for job in payload["jobs"])


def test_deep_agent_recruiter_all_applicant_scores_returns_multiple_score_cards() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_recruiter_all_scores",
        "thread_id": None,
        "user_id": "recruiter_1",
        "role": "recruiter",
        "company_ids": ["company_1"],
        "message": "give me applicant scroe for all the jobs the aplicants ahve applied with score",
        "context": {},
        "recruiter_context": {
            "jobs": [
                {
                    "id": "job_node",
                    "title": "Backend Engineer - Node.js",
                    "company": {"name": "Zikra Infortech"},
                    "required_skills": ["Node.js", "TypeScript", "REST APIs", "PostgreSQL", "Express"],
                },
                {
                    "id": "job_mobile",
                    "title": "AI Mobile App Engineer",
                    "company": {"name": "Zikra Infortech"},
                    "required_skills": ["React Native", "TypeScript", "REST API integration", "Firebase"],
                },
            ],
            "applicants": [
                {
                    "id": "app_osama_node",
                    "candidate_id": "candidate_osama",
                    "job_id": "job_node",
                    "status": "applied",
                    "users": {"full_name": "Osama ZIkra"},
                    "resumes": {"structured_data": {"skills": ["Node.js", "Express", "PostgreSQL", "REST APIs"]}},
                },
                {
                    "id": "app_osama_mobile",
                    "candidate_id": "candidate_osama",
                    "job_id": "job_mobile",
                    "status": "applied",
                    "users": {"full_name": "Osama ZIkra"},
                    "resumes": {"structured_data": {"skills": ["React Native", "REST API integration", "Firebase"]}},
                },
            ],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
        "intent": "recruiter_general",
    }

    final = agent._compose_final_response(state)  # noqa: SLF001
    payload = final["uiPayload"]

    assert final["renderType"] == "recruiter_applicants"
    assert payload["title"] == "Applicant Scores"
    assert len(payload["candidates"]) == 2
    assert all(candidate["score"] > 0 for candidate in payload["candidates"])


def test_deep_agent_most_active_recruiter_job_id_uses_highest_applicant_count() -> None:
    agent = HireOSDeepAgent()
    state = {
        "run_id": "run_most_active",
        "thread_id": None,
        "user_id": "recruiter_1",
        "role": "recruiter",
        "company_ids": ["company_1"],
        "message": "Generate a shortlist for the most active role.",
        "context": {},
        "recruiter_context": {
            "jobs": [
                {"id": "job_one", "title": "Role One", "applicantCount": 1},
                {"id": "job_four", "title": "Role Four", "applicantCount": 4},
            ],
            "applicants": [],
        },
        "events": [],
        "warnings": [],
        "tool_results": {},
        "status": "running",
    }

    assert agent._most_active_recruiter_job_id(state) == "job_four"  # noqa: SLF001
