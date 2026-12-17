"""Curated benchmark dataset (JDs, Resumes, and graded qrels) for evaluating ATS accuracy."""

from __future__ import annotations

from src.schemas.common import ContactInfo, DateRange, EducationItem, LanguageItem, SkillItem
from src.schemas.job_description import (
    ATSMatchingConfig,
    ExperienceRequirement,
    JobDescriptionSchema,
    JobRequirements,
    LanguageRequirement,
)
from src.schemas.resume import ResumeSchema, WorkExperienceItem


def build_benchmark_dataset() -> tuple[
    list[JobDescriptionSchema],
    list[ResumeSchema],
    dict[str, dict[str, int]],
]:
    """Return (jobs, resumes, qrels) with graded relevance 0..3."""
    jobs = [
        JobDescriptionSchema(
            job_id="jd_ml_senior",
            job_title="Senior Machine Learning Engineer",
            company_name="Defiine AI",
            work_mode="hybrid",
            employment_type="full_time",
            seniority="Senior",
            summary="Build production LLM, RAG, and document understanding pipelines using Python, PyTorch, FastAPI, and AWS DynamoDB.",
            responsibilities=[
                "Design and deploy scalable LLM and RAG inference pipelines.",
                "Build high-throughput FastAPI microservices backed by DynamoDB and Docker.",
            ],
            languages=LanguageRequirement(document_language="en", required_languages=["English"]),
            requirements=JobRequirements(
                experience=ExperienceRequirement(min_years_experience=4.0, experience_level="senior"),
                required_skills=[
                    SkillItem(name="Python", canonical_name="Python", category="technical_skill"),
                    SkillItem(name="PyTorch", canonical_name="PyTorch", category="technical_skill"),
                    SkillItem(name="Large Language Models", canonical_name="Large Language Models", category="technical_skill"),
                    SkillItem(name="FastAPI", canonical_name="FastAPI", category="tool_platform"),
                    SkillItem(name="DynamoDB", canonical_name="DynamoDB", category="tool_platform"),
                ],
                preferred_skills=[
                    SkillItem(name="Docker", canonical_name="Docker", category="tool_platform"),
                    SkillItem(name="Kubernetes", canonical_name="Kubernetes", category="tool_platform"),
                ],
            ),
            ats_matching_config=ATSMatchingConfig(
                mandatory_criteria=["Python", "PyTorch", "4+ years experience"],
                preferred_criteria=["Docker", "Kubernetes"],
            ),
        ),
        JobDescriptionSchema(
            job_id="jd_java_backend",
            job_title="Backend Java Engineer",
            company_name="FinCore",
            work_mode="onsite",
            employment_type="full_time",
            seniority="Mid-Senior",
            summary="Develop high-reliability financial microservices in Java, Spring Boot, PostgreSQL, and Apache Kafka.",
            responsibilities=[
                "Architect distributed payment services using Java and Spring Boot.",
                "Optimize PostgreSQL queries and Kafka event streams.",
            ],
            languages=LanguageRequirement(document_language="en", required_languages=["English"]),
            requirements=JobRequirements(
                experience=ExperienceRequirement(min_years_experience=3.0, experience_level="mid"),
                required_skills=[
                    SkillItem(name="Java", canonical_name="Java", category="technical_skill"),
                    SkillItem(name="Spring Boot", canonical_name="Spring Boot", category="technical_skill"),
                    SkillItem(name="PostgreSQL", canonical_name="PostgreSQL", category="tool_platform"),
                ],
                preferred_skills=[
                    SkillItem(name="Apache Kafka", canonical_name="Apache Kafka", category="tool_platform"),
                    SkillItem(name="Docker", canonical_name="Docker", category="tool_platform"),
                ],
            ),
        ),
        JobDescriptionSchema(
            job_id="jd_frontend_react",
            job_title="Frontend React & TypeScript Engineer",
            company_name="PixelCraft",
            work_mode="remote",
            employment_type="full_time",
            seniority="Mid",
            summary="Build responsive SaaS dashboards using React, TypeScript, Next.js, and modern CSS.",
            responsibilities=[
                "Implement accessible, high-performance UI components in React and TypeScript.",
            ],
            languages=LanguageRequirement(document_language="en", required_languages=["English"]),
            requirements=JobRequirements(
                experience=ExperienceRequirement(min_years_experience=2.0, experience_level="mid"),
                required_skills=[
                    SkillItem(name="React", canonical_name="React", category="technical_skill"),
                    SkillItem(name="TypeScript", canonical_name="TypeScript", category="technical_skill"),
                    SkillItem(name="JavaScript", canonical_name="JavaScript", category="technical_skill"),
                ],
                preferred_skills=[
                    SkillItem(name="Next.js", canonical_name="Next.js", category="technical_skill"),
                ],
            ),
        ),
    ]

    resumes = [
        # Ideal ML Senior
        ResumeSchema(
            resume_id="cand_ml_ideal",
            full_name="Aarav Sharma",
            headline="Senior ML Engineer",
            summary="5.5 years building LLM, RAG, and PyTorch pipelines on FastAPI, AWS DynamoDB, Docker, and k8s.",
            total_years_experience=5.5,
            contact=ContactInfo(email="aarav@example.com", phone="+91-9876543210"),
            skills=[
                SkillItem(name="py", canonical_name="Python"),
                SkillItem(name="PyTorch", canonical_name="PyTorch"),
                SkillItem(name="LLM", canonical_name="Large Language Models"),
                SkillItem(name="FastAPI", canonical_name="FastAPI"),
                SkillItem(name="AWS DynamoDB", canonical_name="DynamoDB"),
                SkillItem(name="Docker", canonical_name="Docker"),
                SkillItem(name="k8s", canonical_name="Kubernetes"),
            ],
            work_experience=[
                WorkExperienceItem(
                    company="NovaTech",
                    title="Senior ML Engineer",
                    date_range=DateRange(start_date="2021-01", is_current=True),
                    responsibilities=[
                        "Built production RAG and LLM extraction microservices using Python, PyTorch, FastAPI, and DynamoDB.",
                        "Containerized GPU inference services with Docker and Kubernetes.",
                    ],
                    technologies_used=["Python", "PyTorch", "FastAPI", "DynamoDB", "Docker", "Kubernetes"],
                )
            ],
            education=[EducationItem(institution="IIT Madras", degree="B.Tech")],
            languages=[LanguageItem(language="English", proficiency="fluent")],
        ),
        # Partial ML (Junior, missing DynamoDB & 4+ yrs)
        ResumeSchema(
            resume_id="cand_ml_junior",
            full_name="Riya Verma",
            headline="Junior AI Developer",
            summary="1 year of experience with Python and PyTorch academic projects.",
            total_years_experience=1.0,
            skills=[
                SkillItem(name="Python", canonical_name="Python"),
                SkillItem(name="PyTorch", canonical_name="PyTorch"),
            ],
            work_experience=[
                WorkExperienceItem(
                    company="StartupX",
                    title="AI Intern",
                    responsibilities=["Trained PyTorch classification models in Python."],
                )
            ],
            education=[EducationItem(institution="Delhi University", degree="B.Sc")],
            languages=[LanguageItem(language="English", proficiency="fluent")],
        ),
        # Ideal Java Backend (tests Java != JavaScript!)
        ResumeSchema(
            resume_id="cand_java_ideal",
            full_name="Vikram Patel",
            headline="Senior Java Microservices Engineer",
            summary="5 years building distributed payment systems in Java, Spring Boot, PostgreSQL, Kafka, and Docker.",
            total_years_experience=5.0,
            skills=[
                SkillItem(name="Java", canonical_name="Java"),
                SkillItem(name="Spring Boot", canonical_name="Spring Boot"),
                SkillItem(name="postgres", canonical_name="PostgreSQL"),
                SkillItem(name="kafka", canonical_name="Apache Kafka"),
                SkillItem(name="Docker", canonical_name="Docker"),
            ],
            work_experience=[
                WorkExperienceItem(
                    company="PayGrid",
                    title="Backend Engineer",
                    responsibilities=[
                        "Engineered high-throughput payment APIs with Java and Spring Boot backed by PostgreSQL and Kafka."
                    ],
                )
            ],
            education=[EducationItem(institution="NIT Surathkal", degree="B.Tech")],
            languages=[LanguageItem(language="English", proficiency="fluent")],
        ),
        # Ideal Frontend React/JS (MUST NOT match Java backend!)
        ResumeSchema(
            resume_id="cand_react_ideal",
            full_name="Meera Nair",
            headline="Frontend Engineer (React / TypeScript)",
            summary="4 years building SaaS web apps with React, TypeScript, JavaScript, and Next.js.",
            total_years_experience=4.0,
            skills=[
                SkillItem(name="reactjs", canonical_name="React"),
                SkillItem(name="ts", canonical_name="TypeScript"),
                SkillItem(name="js", canonical_name="JavaScript"),
                SkillItem(name="nextjs", canonical_name="Next.js"),
            ],
            work_experience=[
                WorkExperienceItem(
                    company="CloudUI",
                    title="Frontend Developer",
                    responsibilities=[
                        "Built enterprise analytics dashboards in React, TypeScript, JavaScript, and Next.js."
                    ],
                )
            ],
            education=[EducationItem(institution="BITS Pilani", degree="B.E.")],
            languages=[LanguageItem(language="English", proficiency="fluent")],
        ),
        # Strong Fullstack (Python + React + PostgreSQL, partial match for multiple roles)
        ResumeSchema(
            resume_id="cand_fullstack_mid",
            full_name="Kabir Rao",
            headline="Full Stack Software Engineer",
            summary="3.5 years with Python, FastAPI, React, TypeScript, PostgreSQL, and Docker.",
            total_years_experience=3.5,
            skills=[
                SkillItem(name="Python", canonical_name="Python"),
                SkillItem(name="FastAPI", canonical_name="FastAPI"),
                SkillItem(name="React", canonical_name="React"),
                SkillItem(name="TypeScript", canonical_name="TypeScript"),
                SkillItem(name="PostgreSQL", canonical_name="PostgreSQL"),
                SkillItem(name="Docker", canonical_name="Docker"),
            ],
            work_experience=[
                WorkExperienceItem(
                    company="WebScale",
                    title="Full Stack Engineer",
                    responsibilities=[
                        "Developed FastAPI backends with PostgreSQL and React/TypeScript frontends."
                    ],
                )
            ],
            education=[EducationItem(institution="Pune University", degree="B.E.")],
            languages=[LanguageItem(language="English", proficiency="fluent")],
        ),
    ]

    qrels: dict[str, dict[str, int]] = {
        "jd_ml_senior": {
            "cand_ml_ideal": 3,
            "cand_fullstack_mid": 1,
            "cand_ml_junior": 1,
            "cand_java_ideal": 0,
            "cand_react_ideal": 0,
        },
        "jd_java_backend": {
            "cand_java_ideal": 3,
            "cand_fullstack_mid": 1,
            "cand_react_ideal": 0,  # Java != JavaScript!
            "cand_ml_ideal": 0,
            "cand_ml_junior": 0,
        },
        "jd_frontend_react": {
            "cand_react_ideal": 3,
            "cand_fullstack_mid": 2,
            "cand_java_ideal": 0,  # Java != JavaScript!
            "cand_ml_ideal": 0,
            "cand_ml_junior": 0,
        },
    }
    return jobs, resumes, qrels
