"""Taxonomy-first skill matcher with anti-collision guards and high-threshold fuzzy fallback."""

from __future__ import annotations

from dataclasses import dataclass
import re
from rapidfuzz import fuzz

from ATS.engine.schemas import SkillMatchDetail
from src.schemas.common import SkillItem

# Canonical skill taxonomy (lowercase key -> canonical English name)
SKILL_TAXONOMY: dict[str, str] = {
    "python": "Python",
    "java": "Java",
    "javascript": "JavaScript",
    "typescript": "TypeScript",
    "c": "C",
    "c++": "C++",
    "c#": "C#",
    "go": "Go",
    "rust": "Rust",
    "r": "R",
    "sql": "SQL",
    "nosql": "NoSQL",
    "scala": "Scala",
    "kotlin": "Kotlin",
    "swift": "Swift",
    "php": "PHP",
    "ruby": "Ruby",
    "react": "React",
    "next.js": "Next.js",
    "angular": "Angular",
    "vue.js": "Vue.js",
    "node.js": "Node.js",
    "express.js": "Express.js",
    "fastapi": "FastAPI",
    "django": "Django",
    "flask": "Flask",
    "spring boot": "Spring Boot",
    "rest api": "REST API",
    "graphql": "GraphQL",
    "microservices": "Microservices",
    "pytorch": "PyTorch",
    "tensorflow": "TensorFlow",
    "scikit-learn": "scikit-learn",
    "langchain": "LangChain",
    "langgraph": "LangGraph",
    "hugging face": "Hugging Face",
    "large language models": "Large Language Models",
    "machine learning": "Machine Learning",
    "deep learning": "Deep Learning",
    "natural language processing": "Natural Language Processing",
    "computer vision": "Computer Vision",
    "rag": "RAG",
    "vector database": "Vector Database",
    "data structures and algorithms": "Data Structures and Algorithms",
    "postgresql": "PostgreSQL",
    "mysql": "MySQL",
    "mongodb": "MongoDB",
    "redis": "Redis",
    "dynamodb": "DynamoDB",
    "elasticsearch": "Elasticsearch",
    "snowflake": "Snowflake",
    "aws": "AWS",
    "google cloud": "Google Cloud",
    "microsoft azure": "Microsoft Azure",
    "docker": "Docker",
    "kubernetes": "Kubernetes",
    "terraform": "Terraform",
    "ci/cd": "CI/CD",
    "git": "Git",
    "linux": "Linux",
    "apache kafka": "Apache Kafka",
    "apache spark": "Apache Spark",
    "pandas": "Pandas",
    "numpy": "NumPy",
    "scipy": "SciPy",
    "agile": "Agile",
    "scrum": "Scrum",
    "communication": "Communication",
    "leadership": "Leadership",
    "problem solving": "Problem Solving",
}

# Explicit alias -> canonical name
SKILL_ALIASES: dict[str, str] = {
    "py": "Python",
    "python3": "Python",
    "python 3": "Python",
    "js": "JavaScript",
    "ecmascript": "JavaScript",
    "es6": "JavaScript",
    "ts": "TypeScript",
    "cpp": "C++",
    "csharp": "C#",
    "golang": "Go",
    "reactjs": "React",
    "react.js": "React",
    "nextjs": "Next.js",
    "vuejs": "Vue.js",
    "nodejs": "Node.js",
    "node": "Node.js",
    "express": "Express.js",
    "expressjs": "Express.js",
    "postgres": "PostgreSQL",
    "psql": "PostgreSQL",
    "mongo": "MongoDB",
    "aws dynamodb": "DynamoDB",
    "dynamo": "DynamoDB",
    "amazon web services": "AWS",
    "gcp": "Google Cloud",
    "azure": "Microsoft Azure",
    "k8s": "Kubernetes",
    "ml": "Machine Learning",
    "dl": "Deep Learning",
    "nlp": "Natural Language Processing",
    "cv": "Computer Vision",
    "llm": "Large Language Models",
    "llms": "Large Language Models",
    "genai": "Large Language Models",
    "generative ai": "Large Language Models",
    "retrieval augmented generation": "RAG",
    "retrieval-augmented generation": "RAG",
    "lang-chain": "LangChain",
    "lang-graph": "LangGraph",
    "faiss": "Vector Database",
    "pinecone": "Vector Database",
    "chromadb": "Vector Database",
    "vectorstore": "Vector Database",
    "vector databases": "Vector Database",
    "data structures & algorithms": "Data Structures and Algorithms",
    "dsa": "Data Structures and Algorithms",
    "sklearn": "scikit-learn",
    "tf": "TensorFlow",
    "hf": "Hugging Face",
    "kafka": "Apache Kafka",
    "spark": "Apache Spark",
    "rest apis": "REST API",
    "rest api development": "REST API",
    "rest api design": "REST API",
    "restful api": "REST API",
    "restful apis": "REST API",
    "restful api development": "REST API",
    "restful": "REST API",
}

# Explicit anti-collision pairs that MUST NEVER fuzzy-match each other
NON_SYNONYM_PAIRS: set[frozenset[str]] = {
    frozenset({"java", "javascript"}),
    frozenset({"c", "c++"}),
    frozenset({"c", "c#"}),
    frozenset({"c++", "c#"}),
    frozenset({"r", "react"}),
    frozenset({"r", "rust"}),
    frozenset({"go", "google cloud"}),
    frozenset({"sql", "nosql"}),
    frozenset({"sql", "mysql"}),
    frozenset({"sql", "postgresql"}),
    frozenset({"react", "react native"}),
}


@dataclass(frozen=True)
class SkillMatchResult:
    required_details: list[SkillMatchDetail]
    preferred_details: list[SkillMatchDetail]
    missing_required: list[str]
    required_coverage: float
    preferred_coverage: float
    weighted_skill_score: float


class TaxonomySkillMatcher:
    """
    Matches JD required/preferred skills against candidate skills:
      1. Canonical taxonomy exact lookup (primary)
      2. Explicit alias resolution (primary)
      3. High-threshold RapidFuzz fallback (>= 92) with anti-collision guards
    """

    def __init__(self, fuzzy_threshold: float = 92.0) -> None:
        self.fuzzy_threshold = fuzzy_threshold

    def resolve_canonical(self, raw_skill: str) -> tuple[str, str]:
        """Return (canonical_lower, method) where method is 'exact_canonical' or 'alias' or 'raw'."""
        cleaned = raw_skill.strip().lower().replace("&", "and")
        cleaned = re.sub(r"\s+", " ", cleaned)
        if cleaned in SKILL_TAXONOMY:
            return SKILL_TAXONOMY[cleaned].lower(), "exact_canonical"
        if cleaned in SKILL_ALIASES:
            return SKILL_ALIASES[cleaned].lower(), "alias"
        return cleaned, "raw"

    def _is_blocked_pair(self, a: str, b: str) -> bool:
        return frozenset({a.lower().strip(), b.lower().strip()}) in NON_SYNONYM_PAIRS

    def match_skills(
        self,
        required_skills: list[SkillItem],
        preferred_skills: list[SkillItem],
        candidate_skills: list[SkillItem],
        extra_candidate_tokens: list[str] | None = None,
        resume_prose: str = "",
    ) -> SkillMatchResult:
        # Exclude soft skills from technical required/preferred skill scoring
        tech_required = [s for s in required_skills if s.category != "soft_skill"]
        tech_preferred = [s for s in preferred_skills if s.category != "soft_skill"]

        # Build candidate canonical map: canonical_lower -> display_name
        cand_map: dict[str, str] = {}
        for s in candidate_skills:
            for raw in (s.canonical_name, s.name):
                if not raw:
                    continue
                canon, _ = self.resolve_canonical(raw)
                cand_map.setdefault(canon, s.canonical_name or s.name)

        for tok in extra_candidate_tokens or []:
            if tok:
                canon, _ = self.resolve_canonical(tok)
                cand_map.setdefault(canon, tok)

        prose_lower = resume_prose.lower() if resume_prose else ""

        req_details = [self._match_one(s, cand_map, prose_lower) for s in tech_required]
        pref_details = [self._match_one(s, cand_map, prose_lower) for s in tech_preferred]

        missing_req = [d.required_skill for d in req_details if not d.matched]
        req_cov = (
            sum(1 for d in req_details if d.matched) / len(req_details)
            if req_details
            else 1.0
        )
        pref_cov = (
            sum(1 for d in pref_details if d.matched) / len(pref_details)
            if pref_details
            else 1.0
        )

        if req_details and pref_details:
            weighted = (0.75 * req_cov + 0.25 * pref_cov) * 100.0
        elif req_details:
            weighted = req_cov * 100.0
        elif pref_details:
            weighted = pref_cov * 100.0
        else:
            weighted = 100.0

        return SkillMatchResult(
            required_details=req_details,
            preferred_details=pref_details,
            missing_required=missing_req,
            required_coverage=round(req_cov, 4),
            preferred_coverage=round(pref_cov, 4),
            weighted_skill_score=round(weighted, 2),
        )

    def _split_alternatives(self, raw_skill: str) -> list[str]:
        """Split OR-expressions like 'MongoDB or MySQL' or 'AWS / GCP' (preserving 'CI/CD')."""
        if raw_skill.strip().lower() == "ci/cd":
            return [raw_skill.strip()]
        parts = [p.strip() for p in re.split(r"\s+(?:or|/)\s+|\s*/\s*", raw_skill, flags=re.IGNORECASE) if p.strip()]
        return parts or [raw_skill.strip()]

    def _match_in_prose(self, canon_target: str, prose_lower: str) -> str | None:
        """Check if canonical skill or any of its aliases appears as a phrase in resume prose."""
        if not prose_lower or len(canon_target) < 2:
            return None
        candidates = [canon_target] + [
            alias for alias, canon in SKILL_ALIASES.items() if canon.lower() == canon_target
        ]
        for term in candidates:
            if len(term) < 2:
                continue
            pattern = re.compile(r"(?<!\w)" + re.escape(term) + r"(?!\w)")
            if pattern.search(prose_lower):
                return SKILL_TAXONOMY.get(canon_target, term)
        return None

    def _match_one(
        self, target: SkillItem, cand_map: dict[str, str], prose_lower: str = ""
    ) -> SkillMatchDetail:
        # Preserve original OR-expression (e.g. "MongoDB or MySQL") as display label
        name_alts = self._split_alternatives(target.name) if target.name else []
        if len(name_alts) > 1:
            display_target = target.name
            alternatives = name_alts
        else:
            display_target = target.canonical_name or target.name
            alternatives = self._split_alternatives(display_target)

        for alt in alternatives:
            canon_target, method = self.resolve_canonical(alt)

            # 1. Exact / Alias lookup in structured skills & technologies
            if canon_target in cand_map:
                return SkillMatchDetail(
                    required_skill=display_target,
                    matched_candidate_skill=cand_map[canon_target],
                    matched=True,
                    match_method="alias" if method == "alias" else "exact_canonical",
                    confidence=1.0,
                )

            # 2. Word-boundary phrase lookup in project descriptions / summary / responsibilities
            prose_hit = self._match_in_prose(canon_target, prose_lower)
            if prose_hit:
                return SkillMatchDetail(
                    required_skill=display_target,
                    matched_candidate_skill=prose_hit,
                    matched=True,
                    match_method="exact_canonical",
                    confidence=0.95,
                )

            # 3. High-threshold fuzzy fallback ONLY for length >= 4 & non-blocked pairs
            if len(canon_target) >= 4:
                best_score = 0.0
                best_cand_display = None
                for cand_canon, cand_display in cand_map.items():
                    if len(cand_canon) < 4 or self._is_blocked_pair(canon_target, cand_canon):
                        continue
                    score = float(fuzz.ratio(canon_target, cand_canon))
                    if score >= self.fuzzy_threshold and score > best_score:
                        best_score = score
                        best_cand_display = cand_display

                if best_cand_display is not None:
                    return SkillMatchDetail(
                        required_skill=display_target,
                        matched_candidate_skill=best_cand_display,
                        matched=True,
                        match_method="fuzzy_fallback",
                        confidence=round(best_score / 100.0, 4),
                    )

        return SkillMatchDetail(
            required_skill=display_target,
            matched_candidate_skill=None,
            matched=False,
            match_method="none",
            confidence=0.0,
        )
