package store

import (
	"strings"

	"defineai-backend/internal/models"
)

// Retain professional evidence. Never forward the raw profile, file references or contact block.
func careerValue(value any) any {
	switch x := value.(type) {
	case []any:
		out := make([]any, 0, len(x))
		for _, v := range x {
			out = append(out, careerValue(v))
		}
		return out
	case map[string]any:
		out := map[string]any{}
		for k, v := range x {
			switch k {
			case "name", "role", "title", "description", "company", "date_range", "start", "end", "start_date", "end_date", "current", "is_current", "startMonth", "endMonth", "responsibilities", "achievements", "technologies", "technologies_used", "skills", "category", "proficiency", "years_experience", "degree", "institution", "field_of_study", "issuer", "year", "date", "level", "specialization", "duration", "details", "summary", "position", "employer":
				out[k] = careerValue(v)
			}
		}
		return out
	case string, float64, bool:
		return x
	}
	return nil
}

func candidateContext(sess models.InterviewSession, doc *models.ResumeDocument, matched, missing []string) map[string]any {
	resume := map[string]any{}
	skills := []string{}
	projects := []string{}
	summary := ""
	if doc != nil {
		raw := doc.Raw
		if parsed, ok := raw["resume_data"].(map[string]any); ok {
			raw = parsed
		}
		for _, k := range []string{"headline", "summary", "total_years_experience", "skills", "work_experience", "experience", "projects", "education", "certifications", "publications", "awards", "extracurricular_activities", "languages"} {
			if v, ok := raw[k]; ok {
				resume[k] = careerValue(v)
			}
		}
		if len(doc.Experience) > 0 && resume["work_experience"] == nil {
			entries := []any{}
			for _, work := range doc.Experience {
				entries = append(entries, careerValue(work))
			}
			resume["work_experience"] = entries
		}
		if len(doc.Education) > 0 && resume["education"] == nil {
			entries := []any{}
			for _, edu := range doc.Education {
				entries = append(entries, careerValue(edu))
			}
			resume["education"] = entries
		}
		summary = doc.Summary
		if summary == "" {
			summary, _ = resume["summary"].(string)
		}
		skills = append(skills, doc.Skills...)
		for _, key := range []string{"skills", "projects"} {
			items, _ := resume[key].([]any)
			for _, item := range items {
				name, _ := item.(string)
				if obj, ok := item.(map[string]any); ok {
					name, _ = obj["name"].(string)
				}
				if name == "" {
					continue
				}
				if key == "projects" {
					projects = append(projects, name)
				} else if len(doc.Skills) == 0 {
					skills = append(skills, name)
				}
			}
		}
	}
	if len(skills) == 0 {
		skills = append(skills, matched...)
	}
	if summary == "" {
		summary = strings.Join(skills, ", ")
	}
	var years any
	if n, ok := resume["total_years_experience"].(float64); ok && n >= 0 && n <= 70 {
		years = n
	}
	return map[string]any{"candidate_id": sess.UserID, "full_name": sess.CandidateName, "claimed_skills": skills, "projects": projects, "resume_summary": summary, "years_experience": years,
		"extra_context": map[string]any{"resume": resume, "matched_skills": matched, "missing_skills": missing}}
}

func roleContext(t models.InterviewTemplate) map[string]any {
	return map[string]any{"department": t.Department, "description": t.Description, "responsibilities": t.Responsibilities,
		"requirements": t.Requirements, "education": t.Education, "experience_required": t.ExperienceRequired,
		"employment_type": t.EmploymentType, "work_mode": t.WorkMode, "location": t.Location, "follow_up_depth": t.FollowUpDepth}
}

func followUpCount(sess models.InterviewSession) int {
	count := 0
	if sess.AIStage == "FOLLOW_UP" {
		count = 1
		for i := len(sess.Turns) - 1; i >= 0; i-- {
			turn := sess.Turns[i]
			if !turn.IsFollowUp || turn.QuestionIndex != sess.CurrentQuestionIndex {
				break
			}
			count++
		}
	}
	return count
}
