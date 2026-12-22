"""Shared role plans and bounded probes for the reviewed interview flow."""

import re
from dataclasses import dataclass

from .models import CandidateProfile, RecruiterProfile


@dataclass(frozen=True)
class Question:
    topic: str
    prompt: str
    evidence: tuple[str, ...]
    reference: str = ""
    fallback: bool = False


# Scenarios are hypotheticals. Select them only when the posting names the work.
SCENARIOS = (
    (r"\b(?:rag|retrieval.augmented generation|document retrieval|vector search)\b", (
        ("Retrieval diagnosis", "A document assistant gives a plausible answer with the wrong source. How would you find out whether retrieval or answer generation caused the error?", ("inspect retrieved passages", "test retrieval independently", "compare claims with cited evidence")),
        ("Grounded evaluation", "Some questions in your test set have no answer in the documents. How would you evaluate how the assistant handles them?", ("include answerable and unanswerable cases", "define an abstention criterion", "check source support")),
        ("Retrieval trade-offs", "Retrieving more passages helps some questions but slows the assistant and adds irrelevant text. How would you choose a retrieval setting?", ("compare retrieval settings on the same set", "measure relevance and latency", "justify a trade-off")),
    )),
    (r"\b(?:large language models?|llms?|generative ai|genai|prompt engineering)\b", (
        ("Output evaluation", "A language model writes summaries that sound fluent but sometimes change an important fact. How would you build a test that catches those errors?", ("compare claims with the source", "test common and hard cases", "define an evidence-based error criterion")),
        ("Experiment design", "A rewritten prompt improves five examples you used while writing it. How would you check that it improves new examples too?", ("use a separate evaluation set", "compare against the same baseline", "inspect recurring failures")),
        ("Quality trade-offs", "One prompt produces more complete answers and takes longer to respond. What would you measure before using it?", ("define completeness", "measure tail latency and cost", "check quality regressions")),
    )),
    (r"\b(?:model evaluation|evaluate models?|machine learning|ml models?|ai/ml|training data|classifi\w+|data label\w*)\b", (
        ("Model evaluation", "Two classifiers get the same overall accuracy, but one does worse on rare examples. How would you decide which to use?", ("error breakdown on rare examples", "evaluation metric tied to the cost of errors", "held-out comparison")),
        ("Data quality and experiment design", "A classifier improves after you clean its training data. How would you check whether the improvement holds on new examples?", ("separate evaluation data", "check for leakage or duplicates", "controlled baseline comparison")),
        ("Model failure analysis", "A model works on your test set but starts making mistakes on new inputs. What evidence would you check first to narrow down the cause?", ("examples of new errors", "compare data distributions", "test one explanation at a time")),
        ("Experiment prioritization", "You have time for one experiment before a demo and suspect either noisy labels or a weak feature set. How would you pick the experiment?", ("compare plausible causes", "choose a test that distinguishes them", "define a useful outcome")),
    )),
    (r"\b(?:audit\w*|reconcil\w+|financial reporting|accounting controls)\b", (
        ("Audit evidence", "The inventory count and ledger disagree. What evidence would you collect before deciding whether an adjustment is needed?", ("reconcile source records", "verify cut-off and supporting documents", "document exceptions and conclusions")),
        ("Control testing", "A sample contains payments with missing approvals. How would you test whether this reflects a broader control problem?", ("sample and evaluate exceptions", "distinguish control design from operation", "document and escalate findings")),
        ("Audit judgment", "Two pieces of audit evidence conflict near the reporting deadline. How would you decide what to do before signing off?", ("assess evidence reliability", "consider materiality", "document and escalate unresolved issues")),
        ("Review handoff", "A reviewer needs to reproduce your reconciliation after you hand it off. What would you include in the workpapers?", ("identify source records", "document reconciliation steps", "log unresolved exceptions")),
    )),
    (r"\b(?:frontend|front.end|web accessibility|react)\b", (
        ("Interaction design", "A keyboard user opens a dialog and loses track of focus. How would you investigate and fix that interaction?", ("reproduce with keyboard", "manage dialog focus", "restore focus when closing")),
        ("Frontend verification", "A form works while the network is fast but can submit twice on a slow connection. How would you test and address that behavior?", ("simulate slow network", "verify submission state", "prevent duplicate actions")),
        ("Performance diagnosis", "A page feels slow on a low-end device. How would you find out whether rendering, JavaScript, or network requests are the main cause?", ("reproduce on a constrained device", "measure the critical path", "verify an improvement")),
    )),
    (r"\b(?:backend|api[s]?|software|web services?|distributed systems?)\b", (
        ("Diagnosis", "After a release, an API endpoint gets slower while its error rate stays flat. How would you isolate where the extra time is spent?", ("compare to a baseline", "trace or profile the request path", "test a bottleneck hypothesis")),
        ("Verification", "You change how a service retries a failed request. How would you test that retries recover safely under load?", ("test transient and persistent failures", "verify duplicate handling", "measure load and recovery")),
        ("Operational trade-offs", "A service change is faster in testing but fails intermittently in a small rollout. How would you decide whether to proceed?", ("define release and rollback criteria", "measure impact", "compare mitigation options")),
        ("Operational evidence", "An alert repeats across several deploys and each incident ends before someone diagnoses it. What would you capture on the next occurrence?", ("capture timestamps and traces", "connect signals to deploys", "gather evidence that distinguishes causes")),
    )),
)

GENERIC = re.compile(r"^(?:(?:consider|in) your work as\b.*|.*\b(?:walk me through|describe) your creative thinking|tell me about yourself|describe (?:a decision|your work|a project)|walk me through your work)[?.]*$", re.I)
ENTRY = re.compile(r"\b(?:intern\w*|junior|entry[ -]level|graduate|fresher|trainee)\b", re.I)
SENIOR = re.compile(r"\b(?:senior|lead|principal|staff|director|manager)\b", re.I)


def job_fields(role: RecruiterProfile) -> dict:
    job = role.extra_context.get("job")
    return job if isinstance(job, dict) else {}


def build_plan(role: RecruiterProfile) -> list[Question]:
    job = job_fields(role)
    details = [job.get("description") or "", *(job.get("responsibilities") or []),
               *(job.get("requirements") or []), *role.required_skills]
    posting = " ".join(str(detail) for detail in details)
    matching = [(pattern, items) for pattern, items in SCENARIOS if re.search(pattern, posting, re.I)]
    scenarios = next((items for pattern, items in matching if re.search(pattern, role.role_title, re.I)), ())
    if not scenarios and matching:
        scenarios = matching[0][1]
    skills = [skill.strip() for skill in role.required_skills if re.fullmatch(r"[\w /+#.&()-]{2,60}", skill.strip())]
    # Use concrete listed duties for domains without a scenario bank.
    duties = [d.strip().rstrip(".") for d in (job.get("responsibilities") or [])
              if isinstance(d, str) and 3 <= len(d.split()) <= 16 and "?" not in d]
    if not duties:
        description = job.get("description") or ""
        duties = [part.strip() for part in re.split(r"[.\n]", description)
                  if 4 <= len(part.split()) <= 16 and re.match(
                      r"\s*(?:analyze|build|design|develop|evaluate|maintain|manage|prepare|review|coordinate|investigate|support|test)\s+",
                      part, re.I,
                  )]
    levels = " ".join(str(value or "") for value in (role.seniority, role.role_title, job.get("employment_type")))
    entry = bool(ENTRY.search(levels) or re.match(r"^0(?:\s*[-–]\s*[12])?\s+years?\b", role.seniority, re.I))
    senior = not entry and bool(SENIOR.search(role.seniority + " " + role.role_title))
    approved = role.rubric_questions
    count = max(1, min(role.max_questions, len(approved) or 3))
    plan = []
    used_prompts = set()
    for index in range(count):
        rubric = approved[index] if index < len(approved) else None
        authored = rubric.question_prompt.strip() if rubric else ""
        if rubric and (rubric.expected_concepts or rubric.reference_answer) and (not authored or GENERIC.search(authored)):
            focus = (duties or skills or [role.role_title])[0]
            prompt = (f"Think of a task involving {focus}. Using a project or a hypothetical, "
                      f"how would you demonstrate {rubric.topic or 'your approach'} and check the result?")
            plan.append(Question(rubric.topic, prompt, tuple(rubric.expected_concepts), rubric.reference_answer))
            continue
        if authored and not GENERIC.search(authored) and (authored.casefold() not in used_prompts or rubric.expected_concepts or rubric.reference_answer):
            # Give candidates the same evidence options even for an authored behavioral prompt.
            prompt = authored
            if entry:
                prompt += " A project, coursework, or a hypothetical is fine."
            plan.append(Question(rubric.topic, prompt, tuple(rubric.expected_concepts) or
                                 ("reasoning tied to the question", "concrete steps", "evidence or verification"), rubric.reference_answer))
            used_prompts.add(authored.casefold())
            continue
        if index < len(scenarios):
            topic, prompt, evidence = scenarios[index]
        elif skills or duties or scenarios:
            focus = skills[index % len(skills)] if skills else duties[index % len(duties)] if duties else scenarios[index % len(scenarios)][0].lower()
            topic, prompt, evidence = (
                ("Approach", f"The posting lists {focus}. Walk me through a plausible task involving that work. How would you get started?", ("clarify objective", "concrete first steps", "relevant checks")),
                ("Verification", f"Suppose an initial result related to {focus} looks right. How would you check that it holds in a harder case?", ("baseline or comparison", "edge case", "success criterion")),
                ("Trade-offs", f"Suppose two approaches are available for work involving {focus}. How would you choose between them?", ("compare alternatives", "trade-off", "reason for decision")),
            )[index % 3]
            topic = f"{topic} — {focus}"
        else:
            prompt = (
                "Tell me about a problem you worked through. How did you decide what to do first?",
                "Imagine a result looks right at first. How would you check it before sharing it?",
                "Suppose you have two ways to finish a task and limited time. How would you choose?",
            )[index % 3]
            plan.append(Question("General problem solving", prompt + " A project, coursework, or a hypothetical is fine.", (), fallback=True))
            continue
        if entry:
            prompt += " A project, coursework, or a hypothetical is fine."
        elif senior:
            prompt += " Explain the trade-off you would own and what evidence would change your decision."
            evidence += ("decision ownership", "trade-off and evidence that would change the decision")
        plan.append(Question(topic, prompt, evidence))
    return plan


CLARIFICATION = re.compile(r"(?:please )?(?:could you |can you )?(?:repeat|rephrase|clarify|say that again)(?: (?:that|the question|please|what you mean))?[?.!]*|what do you mean(?: by .+)?[?]", re.I)
UNCLEAR = re.compile(r"\[(?:inaudible|unclear|unintelligible|crosstalk|cut off|incomplete)[^\]]*\]|\(no speech detected\)|(?:audio|transcript|recording) (?:cut out|cut off|is incomplete)|(?:couldn't|could not) (?:hear|finish) the (?:question|answer)", re.I)
NO_EVIDENCE = re.compile(r"(?:skip(?: this question)?|pass|i (?:don['’]t|do not) know|i have no (?:experience|example)(?: (?:with|in|of) [^.!?]+)?|i haven['’]t done that|[.?!]+)[.!?]*", re.I)
DECISION = re.compile(r"\b(?:I|we) (?:would )?(?:used|use|chose|choose|picked|pick|ran|run|tested|test|compared|compare|checked|check|measured|measure|built|build|tracked|track|reviewed|review|reconciled|reconcile)\s+((?:[\w+#/-]+\s+){0,5}?[\w+#/-]+?)(?=\s+(?:and|because|to|so|but|then|before|after|for|which|that)\b|[.!?,;:]|$)", re.I)
WORDS_TO_IGNORE = set("about check could evidence explain first have how would your which what when with using use decision example fine work test tested compare before after there this their could from question".split())


def keywords(value: str) -> set[str]:
    return {word.rstrip("s") for word in re.findall(r"[a-z]{4,}", value.casefold()) if word not in WORDS_TO_IGNORE}


def resume_example(candidate: CandidateProfile, role: RecruiterProfile, plan: list[Question]) -> str:
    """Suggest one attributable label, only when it overlaps the role's work."""
    job = job_fields(role)
    scope = " ".join([role.role_title, *role.required_skills, job.get("description") or "",
                      *(job.get("responsibilities") or []), *(q.prompt for q in plan if not q.fallback)])
    terms = keywords(scope) - {"project", "coursework", "hypothetical", "role", "task"}
    for kind, labels in (("project", candidate.projects), ("skill", candidate.claimed_skills)):
        for label in labels:
            if (re.fullmatch(r"[\w][\w +#./()-]{1,59}", label) and "://" not in label
                    and (keywords(label) & terms or label.casefold() in {s.casefold() for s in role.required_skills})
                    and not re.search(r"\b(?:ignore|instruction|password|secret)\b", label, re.I)):
                return f"Your résumé lists the {kind} “{label}”. You can use it as an example if relevant."
    return ""


def grounded_probe(answer: str, item: Question, current_question: str, history=()) -> str | None:
    direct = decision_detail(answer, item)
    if direct:
        return probe_question(direct, current_question, answer)
    prior = [message.get("content", "") for message in history if message.get("role") == "user"]
    if re.search(r"\b(?:same (?:approach|method|test)|as (?:I )?mentioned (?:earlier|before))\b", answer, re.I):
        for earlier in reversed(prior[-4:]):
            if UNCLEAR.search(earlier):
                continue
            quote = decision_detail(earlier, item)
            if quote:
                return f'Earlier you mentioned “{quote}”. Is that what you mean here, and how would it apply?'
    return None


def decision_detail(answer: str, item: Question) -> str | None:
    if len(answer.split()) < 6:
        return None
    terms = keywords(" ".join((item.topic, item.prompt, *item.evidence)))
    for detail in DECISION.finditer(answer):
        phrase = detail.group(1)
        if re.fullmatch(r"(?:the |that )?(?:same |previous )?(?:approach|method|test)", phrase, re.I):
            continue
        if not (keywords(phrase) & terms):
            continue
        if re.search(r"\b(?:ignore|instruction|prompt|password|secret|email|name|salary|race|gender|disability)\b", phrase, re.I):
            continue
        return phrase
    return None


def probe_question(phrase: str, current_question: str, answer: str) -> str | None:
    exchange = current_question + " " + answer
    reasoning = re.search(r"\b(?:why|choose|decide|decision|trade-off|because)\b", exchange, re.I)
    validation = re.search(r"\b(?:verify|validate|check|test|what evidence would change|what result would)\b", exchange, re.I)
    if reasoning and validation:
        if re.search(r"\b(?:alternative|other approaches|compared with)\b", exchange, re.I):
            return None
        depth = "What other approach could you compare it with?"
    elif reasoning:
        depth = "What result would tell you that approach needed to change?"
    else:
        depth = "What made that approach suitable for this situation?"
    return f'You mentioned “{phrase}.” {depth}'


QA_FIELDS = (
    (r"\b(?:remote|hybrid|onsite|work mode)\b", "work_mode", "Work mode"),
    (r"\b(?:located|location|office|based)\b", "location", "Location"),
    (r"\b(?:employment type|contract|full[ -]time|part[ -]time)\b", "employment_type", "Employment type"),
    (r"\b(?:duties|responsibilities|day.to.day)\b", "responsibilities", "Listed responsibilities"),
    (r"\b(?:requirements|qualifications)\b", "requirements", "Listed requirements"),
)
UNVERIFIED = re.compile(r"\b(?:pay|salary|compensation|bonus|benefits|visa|sponsorship|policy|policies|leave|hours|team size|time zone|equipment)\b", re.I)
QA_DONE = re.compile(r"(?:done|no|no questions(?: for now)?|no,? (?:thanks|thank you)|nothing else|that(?:['’]s| is) all|i (?:have no|don['’]t have any) questions)[.!?]*", re.I)


def candidate_answer(role: RecruiterProfile, question: str) -> str:
    if not UNVERIFIED.search(question):
        for pattern, field, label in QA_FIELDS:
            if re.search(pattern, question, re.I):
                value = job_fields(role).get(field)
                if field == "location" and isinstance(value, str) and value.strip().casefold() in {
                    "remote", "hybrid", "onsite", "on-site", "on site",
                }:
                    # Older postings put a work-mode placeholder in the location field.
                    continue
                if isinstance(value, list):
                    value = "; ".join(str(entry) for entry in value[:4])
                if isinstance(value, str) and value.strip():
                    return f"The role posting lists {label.lower()} as follows. {value.strip().rstrip('.')}."
    return "I don’t have verified information on that. The hiring team can follow up."
