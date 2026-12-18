package models

// SharedCareer is an allowlisted recruiter projection, never the private candidate record.
func (p AccountProfile) SharedCareer() *SharedCareerProfile {
	d := p.Candidate
	if d == nil || !d.ShareCareerProfile {
		return nil
	}
	out := &SharedCareerProfile{CareerProfile: d.CareerProfile, College: d.College, Degree: d.Degree}
	out.CustomSections = nil
	for _, section := range d.CustomSections {
		if !section.Private {
			out.CustomSections = append(out.CustomSections, section)
		}
	}
	add := func(id, title, institution, status string, r AcademicResult) {
		if (id == "school10" || id == "school12") && institution == "" && (r.Hidden || r.Value == nil) {
			return
		}
		var result *AcademicResult
		if !r.Hidden && r.Value != nil {
			result = &AcademicResult{Value: r.Value, Unit: r.Unit}
		}
		out.Education = append(out.Education, SharedEducationRecord{ID: id, Title: title, Institution: institution, Status: status, Result: result})
	}
	add("school10", "Class 10", d.School, "", d.Grade10)
	add("school12", "Class 12", d.HigherSecondarySchool, "", d.Grade12)
	if d.UndergraduateStatus != "not_started" && (d.College != "" || d.Degree != "" || d.Graduation.Value != nil) {
		title := d.Degree
		if title == "" {
			title = "Undergraduate"
		}
		add("ug", title, d.College, d.UndergraduateStatus, d.Graduation)
	}
	degree := func(id string, x DegreeRecord) {
		if x.Status != "not_started" {
			title := x.Name
			if title == "" {
				title = "Degree"
			}
			add(id, title, x.Institution, x.Status, x.Overall)
		}
	}
	if d.Postgraduate != nil {
		degree("pg", *d.Postgraduate)
	}
	for _, x := range d.AdditionalDegrees {
		degree("additional:"+x.ID, x)
	}
	if d.ShareDocuments {
		safe := p.Public()
		out.Photo = safe.Photo
		out.Resume = safe.Resume
		out.Cover = safe.Cover
	}
	if d.ShareLinks {
		out.Links = d.Links
		out.CustomLinks = d.CustomLinks
	}
	return out
}
