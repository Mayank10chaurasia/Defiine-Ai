package models

// Result supports different grading systems without converting marks to percentages.
type AcademicResult struct {
	Value *float64 `json:"value"`
	Unit  string   `json:"unit"`
 Hidden bool `json:"hidden,omitempty"`
}

type SemesterResult struct {
	Semester int `json:"semester"`
	AcademicResult
}

type DegreeRecord struct {
	ID                 string           `json:"id"`
	Institution        string           `json:"institution"`
	Name               string           `json:"name"`
	Status             string           `json:"status"`
	TotalSemesters     int              `json:"totalSemesters"`
	CompletedSemesters int              `json:"completedSemesters"`
	Overall            AcademicResult   `json:"overall"`
	Semesters          []SemesterResult `json:"semesters"`
}
type WorkExperience struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	Company     string `json:"company"`
	StartMonth  string `json:"startMonth"`
	EndMonth    string `json:"endMonth,omitempty"`
	Description string `json:"description,omitempty"`
}

type Certification struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Issuer      string `json:"issuer"`
	IssuedMonth string `json:"issuedMonth,omitempty"`
	URL         string `json:"url,omitempty"`
}

type CustomProfileEntry struct {
 ID string `json:"id"`
 Title string `json:"title"`
 Description string `json:"description,omitempty"`
}
type CustomProfileSection struct {
 ID string `json:"id"`
 Title string `json:"title"`
 Icon string `json:"icon"`
 Private bool `json:"private,omitempty"`
 Entries []CustomProfileEntry `json:"entries"`
}
type SharedEducationRecord struct {
 ID string `json:"id"`
 Title string `json:"title"`
 Institution string `json:"institution,omitempty"`
 Status string `json:"status,omitempty"`
 Result *AcademicResult `json:"result,omitempty"`
}
type CareerProfile struct {
 CustomSections []CustomProfileSection `json:"customSections,omitempty"`
	Headline       string           `json:"headline,omitempty"`
	About          string           `json:"about,omitempty"`
	Location       string           `json:"location,omitempty"`
	Experience     []WorkExperience `json:"experience,omitempty"`
	Certifications []Certification  `json:"certifications,omitempty"`
}

type ProfileLink struct {
	Label string `json:"label"`
	URL string `json:"url"`
}

type SharedCareerProfile struct {
 Cover *ProfileFile `json:"cover,omitempty"`
 Education []SharedEducationRecord `json:"education,omitempty"`
	Photo *ProfileFile `json:"photo,omitempty"`
	Resume *ProfileFile `json:"resume,omitempty"`
	CareerProfile
	College string `json:"college,omitempty"`
	Degree  string `json:"degree,omitempty"`
	Links map[string]string `json:"links,omitempty"`
	CustomLinks []ProfileLink `json:"customLinks,omitempty"`
}

type CandidateDetails struct {
	CareerProfile
	ShareCareerProfile              bool             `json:"shareCareerProfile,omitempty"`
	ShareLinks bool `json:"shareLinks,omitempty"`
	ShareDocuments bool `json:"shareDocuments,omitempty"`
	Links map[string]string `json:"links,omitempty"`
	CustomLinks []ProfileLink `json:"customLinks,omitempty"`
	School                          string           `json:"school"`
	HigherSecondarySchool           string           `json:"higherSecondarySchool"`
	College                         string           `json:"college"`
	Degree                          string           `json:"degree"`
	DateOfBirth                     string           `json:"dateOfBirth"`
	Address                         string           `json:"address"`
	Grade10                         AcademicResult   `json:"grade10"`
	Grade12                         AcademicResult   `json:"grade12"`
	Graduation                      AcademicResult   `json:"graduation"`
	Semesters                       []SemesterResult `json:"semesters"`
	UndergraduateStatus             string           `json:"undergraduateStatus,omitempty"`
	UndergraduateTotalSemesters     int              `json:"undergraduateTotalSemesters,omitempty"`
	UndergraduateCompletedSemesters int              `json:"undergraduateCompletedSemesters,omitempty"`
	Postgraduate                    *DegreeRecord    `json:"postgraduate,omitempty"`
	AdditionalDegrees               []DegreeRecord   `json:"additionalDegrees,omitempty"`
}

// ProfileFile stores metadata only. The opaque storage key never leaves the API.
type ProfileFile struct {
	Key         string `json:"key,omitempty"`
	Name        string `json:"name"`
	ContentType string `json:"contentType"`
	Size        int64  `json:"size"`
	UpdatedAt   string `json:"updatedAt"`
}

type CompanyDetails struct {
	Industry    string            `json:"industry"`
	Location    string            `json:"location"`
	Address     string            `json:"address,omitempty"`
	Website     string            `json:"website"`
	Links       map[string]string `json:"links,omitempty"`
	CustomLinks []ProfileLink `json:"customLinks,omitempty"`
	Size        string            `json:"size"`
	Description string            `json:"description"`
}

// ResumeDocument stores structured JSON extracted or submitted for a candidate's resume.
type ResumeDocument struct {
 ExtractedFromUpload bool `json:"extractedFromUpload,omitempty"`
	Summary    string           `json:"summary,omitempty"`
	Skills     []string         `json:"skills,omitempty"`
	Experience []map[string]any `json:"experience,omitempty"`
	Education  []map[string]any `json:"education,omitempty"`
	Raw        map[string]any   `json:"raw,omitempty"`
	UpdatedAt  string           `json:"updatedAt,omitempty"`
}

type AccountProfile struct {
	Role           string            `json:"role"`
	Completed      bool              `json:"completed"`
	Candidate      *CandidateDetails `json:"candidate,omitempty"`
	Company        *CompanyDetails   `json:"company,omitempty"`
	Logo           *ProfileFile      `json:"logo,omitempty"`
	Photo          *ProfileFile      `json:"photo,omitempty"`
	Cover          *ProfileFile      `json:"cover,omitempty"`
	Resume         *ProfileFile      `json:"resume,omitempty"`
	ResumeJSONFile *ProfileFile      `json:"resumeJsonFile,omitempty"`
	ResumeJSON     *ResumeDocument   `json:"resumeJson,omitempty"`
	UpdatedAt      string            `json:"updatedAt,omitempty"`
}

func (p AccountProfile) Public() AccountProfile {
	if p.Logo != nil {
		value := *p.Logo
		value.Key = ""
		p.Logo = &value
	}
	if p.Photo != nil {
		value := *p.Photo
		value.Key = ""
		p.Photo = &value
	}
	if p.Cover != nil {
		value := *p.Cover
		value.Key = ""
		p.Cover = &value
	}
	if p.Resume != nil {
		value := *p.Resume
		value.Key = ""
		p.Resume = &value
	}
	if p.ResumeJSONFile != nil {
		value := *p.ResumeJSONFile
		value.Key = ""
		p.ResumeJSONFile = &value
	}
	return p
}
