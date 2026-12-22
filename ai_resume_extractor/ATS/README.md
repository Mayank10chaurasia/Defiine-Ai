# Defiine-AI ATS

Privacy-aware, modular Applicant Tracking System consuming extracted **Resume JSON** and **Job Description JSON** from `data/output/`.

## Components
- **Modular AI Providers (`ATS/providers/`)**:
  - `MistralLarge4Provider` (`mistralai/mistral-large-4-1t-a52b`)
  - `NemotronParseProvider` (`nvidia/nemotron-3.5-super-vl-120b-a12b` + PyMuPDF/pdfplumber/OCR)
  - `NemotronEmbed1BProvider` (`nvidia/nemotron-3.5-embed-1b`)
  - `NemotronRerank1BProvider` (`nvidia/nemotron-3.5-rerank-1b`, fails loudly on API errors)
  - `GLiNER2PIIProvider` (Privacy-aware PII detection & blind screening redaction)
- **ATS Engine (`ATS/engine/`)**:
  - `skill_matcher.py`: Canonical taxonomy + aliases primary matching, high-threshold RapidFuzz fallback (`>= 92`) with anti-collision guards (`Java` ≠ `JavaScript`)
  - `chunker.py`: Section-aware chunking for long resumes
  - `scorer.py`: Calibrated hybrid scorer (Mandatory Gates + Rules + Embed 1B + Rerank 1B)
  - `ats_pipeline.py`: Local JSON storage adapter now; DynamoDB adapter ready to plug in later
- **5-Configuration Benchmark (`ATS/benchmarks/`)**:
  - Evaluates 5 ATS configurations with `ranx` (`ndcg@5`, `ndcg@10`, `mrr`, `map`, `recall@10`).

## Commands
```bash
# Run all ATS unit tests
python -m pytest ATS/tests -v

# Rank candidates for a job description
python ATS/main.py --job-id sample_jd

# Run 5-configuration ranx benchmark
python ATS/benchmarks/run_benchmark.py
```
