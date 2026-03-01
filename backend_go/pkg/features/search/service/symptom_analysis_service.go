package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"sort"
	"strings"

	"healthcare_backend/pkg/config"
	searchmodels "healthcare_backend/pkg/features/search/models"
	coremodels "healthcare_backend/pkg/models"

	openaiapi "github.com/openai/openai-go/v2"
	"github.com/openai/openai-go/v2/option"
)

var (
	ErrSymptomQueryRequired = errors.New("symptom query is required")
	ErrOpenAIKeyMissing     = errors.New("OPENAI_API_KEY is missing")
)

const (
	defaultSymptomAnalysisModel = "gpt-5-nano"
	maxDoctorsFromAnalysis      = 20
)

type DoctorSearchProvider interface {
	SearchDoctorsWithSortAndFilters(query, specialty, location string, userLatitude, userLongitude float64, sortBy string, minFee, maxFee *int, insuranceCodes []string) ([]coremodels.Doctor, error)
}

type SymptomAnalysisService struct {
	doctorSearch       DoctorSearchProvider
	openAIAPIKey       string
	openAIModel        string
	allowedSpecialties []string
	specialtyLookup    map[string]string
}

type modelAnalysisPayload struct {
	RecommendedSpecialty string   `json:"recommended_specialty"`
	RecommendedAlt       string   `json:"recommendedSpecialty"`
	Analysis             string   `json:"analysis"`
	Urgency              string   `json:"urgency"`
	Suggestions          []string `json:"suggestions"`
}

type modelAnalysisResult struct {
	RecommendedSpecialty string
	Analysis             string
	Urgency              string
	Suggestions          []string
	RawText              string
}

var jsonBlockRegex = regexp.MustCompile("(?s)```(?:json)?\\s*(\\{.*?\\})\\s*```")

var canonicalSpecialties = []string{
	"addiction medicine",
	"allergy",
	"anesthesiology",
	"cardiology",
	"cardiothoracic surgery",
	"dentistry",
	"dermatology",
	"dietetics",
	"endocrinology",
	"gastroenterology",
	"genetics",
	"geriatrics",
	"gynecology",
	"hematology",
	"immunology",
	"internal medicine",
	"neonatology",
	"nephrology",
	"neurology",
	"neurosurgery",
	"obstetrics",
	"oncology",
	"ophthalmology",
	"orthopedics",
	"otolaryngology",
	"pain management",
	"pathology",
	"pediatrics",
	"physiatry",
	"plastic surgery",
	"podiatry",
	"psychiatry",
	"pulmonology",
	"radiology",
	"reproductive endocrinology",
	"rheumatology",
	"sports medicine",
	"surgery",
	"urology",
	"urologic oncology",
	"urogynecology",
	"vascular surgery",
}

var specialtyAliases = map[string]string{
	"addiction medicine specialist": "addiction medicine",
	"allergist":                     "allergy",
	"anesthesiologist":              "anesthesiology",
	"cardiologist":                  "cardiology",
	"cardiothoracic surgeon":        "cardiothoracic surgery",
	"dentist":                       "dentistry",
	"dermatologist":                 "dermatology",
	"dietitian":                     "dietetics",
	"endocrinologist":               "endocrinology",
	"endoctrinologist":              "endocrinology",
	"gastroenterologist":            "gastroenterology",
	"geneticist":                    "genetics",
	"geriatrician":                  "geriatrics",
	"global health doctor":          "internal medicine",
	"gynecologist":                  "gynecology",
	"hematologist":                  "hematology",
	"immunologist":                  "immunology",
	"internist":                     "internal medicine",
	"neonatologist":                 "neonatology",
	"nephrologist":                  "nephrology",
	"neurologist":                   "neurology",
	"neurosurgeon":                  "neurosurgery",
	"obstetrician":                  "obstetrics",
	"oncologist":                    "oncology",
	"ophthalmologist":               "ophthalmology",
	"orthopedist":                   "orthopedics",
	"otolaryngologist":              "otolaryngology",
	"pain management specialist":    "pain management",
	"pathologist":                   "pathology",
	"pediatrician":                  "pediatrics",
	"physiatrist":                   "physiatry",
	"plastic surgeon":               "plastic surgery",
	"podiatrist":                    "podiatry",
	"psychiatrist":                  "psychiatry",
	"pulmonologist":                 "pulmonology",
	"radiologist":                   "radiology",
	"reproductive endocrinologist":  "reproductive endocrinology",
	"rheumatologist":                "rheumatology",
	"sports medicine specialist":    "sports medicine",
	"surgeon":                       "surgery",
	"urologic oncologist":           "urologic oncology",
	"urologist":                     "urology",
	"urogynecologist":               "urogynecology",
	"vascular surgeon":              "vascular surgery",
}

func NewSymptomAnalysisService(cfg *config.Config, doctorSearch DoctorSearchProvider) *SymptomAnalysisService {
	openAIAPIKey := ""
	openAIModel := defaultSymptomAnalysisModel
	if cfg != nil {
		openAIAPIKey = strings.TrimSpace(cfg.OpenAIAPIKey)
		if model := strings.TrimSpace(cfg.OpenAIModel); model != "" {
			openAIModel = model
		}
	}

	allowed := make([]string, len(canonicalSpecialties))
	copy(allowed, canonicalSpecialties)
	sort.Strings(allowed)

	lookup := make(map[string]string, len(allowed)+len(specialtyAliases))
	for _, specialty := range allowed {
		lookup[normalizeSpecialtyKey(specialty)] = specialty
	}
	for alias, canonical := range specialtyAliases {
		lookup[normalizeSpecialtyKey(alias)] = canonical
	}

	return &SymptomAnalysisService{
		doctorSearch:       doctorSearch,
		openAIAPIKey:       openAIAPIKey,
		openAIModel:        openAIModel,
		allowedSpecialties: allowed,
		specialtyLookup:    lookup,
	}
}

func (s *SymptomAnalysisService) AnalyzeSymptoms(ctx context.Context, userQuery string, latitude, longitude *float64) (*searchmodels.SymptomAnalysisResponse, error) {
	query := strings.TrimSpace(userQuery)
	if query == "" {
		return nil, ErrSymptomQueryRequired
	}
	if s.openAIAPIKey == "" {
		return nil, ErrOpenAIKeyMissing
	}

	modelResult, err := s.analyzeWithModel(ctx, query)
	if err != nil {
		return nil, err
	}

	recommendedSpecialty := s.normalizeToAllowedSpecialty(modelResult.RecommendedSpecialty)
	if recommendedSpecialty == "" {
		recommendedSpecialty = s.detectSpecialtyFromText(modelResult.RawText)
	}

	doctors := make([]coremodels.Doctor, 0)
	if recommendedSpecialty != "" && s.doctorSearch != nil {
		lat, lng := 0.0, 0.0
		if latitude != nil {
			lat = *latitude
		}
		if longitude != nil {
			lng = *longitude
		}

		doctors, err = s.doctorSearch.SearchDoctorsWithSortAndFilters("", recommendedSpecialty, "", lat, lng, "", nil, nil, nil)
		if err != nil {
			return nil, fmt.Errorf("failed to search doctors for specialty %q: %w", recommendedSpecialty, err)
		}
		if len(doctors) > maxDoctorsFromAnalysis {
			doctors = doctors[:maxDoctorsFromAnalysis]
		}
	}

	analysisText := strings.TrimSpace(modelResult.Analysis)
	if analysisText == "" {
		if recommendedSpecialty != "" {
			analysisText = fmt.Sprintf("Based on the described symptoms, a %s consultation is the most relevant next step.", recommendedSpecialty)
		} else {
			analysisText = "The symptoms need specialist evaluation, but no confident specialty match was identified from available data."
		}
	}

	response := &searchmodels.SymptomAnalysisResponse{
		Analysis:             analysisText,
		RecommendedSpecialty: recommendedSpecialty,
		Urgency:              normalizeUrgency(modelResult.Urgency),
		Symptoms:             extractSymptoms(query),
		Doctors:              doctors,
		Suggestions:          normalizeSuggestions(modelResult.Suggestions, recommendedSpecialty),
	}

	return response, nil
}

func (s *SymptomAnalysisService) analyzeWithModel(ctx context.Context, symptomQuery string) (*modelAnalysisResult, error) {
	client := openaiapi.NewClient(option.WithAPIKey(s.openAIAPIKey))

	systemPrompt := "You are a medical triage assistant. Select exactly one specialty from the allowed list and return strict JSON only."
	userPrompt := fmt.Sprintf(
		"Patient symptom description:\n%s\n\nAllowed specialties:\n%s\n\nReturn strict JSON with keys: recommended_specialty (string), analysis (string), urgency (one of: low, normal, high, emergency), suggestions (array of up to 3 concise strings).",
		symptomQuery,
		strings.Join(s.allowedSpecialties, ", "),
	)

	completion, err := client.Chat.Completions.New(ctx, openaiapi.ChatCompletionNewParams{
		Model: openaiapi.ChatModel(s.openAIModel),
		Messages: []openaiapi.ChatCompletionMessageParamUnion{
			openaiapi.SystemMessage(systemPrompt),
			openaiapi.UserMessage(userPrompt),
		},
	})
	if err != nil {
		return nil, fmt.Errorf("OpenAI symptom analysis failed: %w", err)
	}
	if len(completion.Choices) == 0 {
		return nil, fmt.Errorf("OpenAI symptom analysis returned no choices")
	}

	raw := strings.TrimSpace(completion.Choices[0].Message.Content)
	parsed := parseModelAnalysisPayload(raw)
	parsed.RawText = raw
	return parsed, nil
}

func parseModelAnalysisPayload(raw string) *modelAnalysisResult {
	result := &modelAnalysisResult{RawText: strings.TrimSpace(raw)}
	if strings.TrimSpace(raw) == "" {
		return result
	}

	candidatePayloads := []string{strings.TrimSpace(raw)}
	if block := jsonBlockRegex.FindStringSubmatch(raw); len(block) > 1 {
		candidatePayloads = append(candidatePayloads, strings.TrimSpace(block[1]))
	}
	if extracted := extractJSONObject(raw); extracted != "" {
		candidatePayloads = append(candidatePayloads, extracted)
	}

	for _, candidate := range candidatePayloads {
		if candidate == "" {
			continue
		}

		var payload modelAnalysisPayload
		if err := json.Unmarshal([]byte(candidate), &payload); err != nil {
			continue
		}

		recommended := strings.TrimSpace(payload.RecommendedSpecialty)
		if recommended == "" {
			recommended = strings.TrimSpace(payload.RecommendedAlt)
		}
		result.RecommendedSpecialty = recommended
		result.Analysis = strings.TrimSpace(payload.Analysis)
		result.Urgency = strings.TrimSpace(payload.Urgency)
		result.Suggestions = payload.Suggestions
		return result
	}

	result.Analysis = strings.TrimSpace(raw)
	return result
}

func extractJSONObject(raw string) string {
	start := strings.Index(raw, "{")
	end := strings.LastIndex(raw, "}")
	if start == -1 || end == -1 || start >= end {
		return ""
	}
	return strings.TrimSpace(raw[start : end+1])
}

func (s *SymptomAnalysisService) normalizeToAllowedSpecialty(candidate string) string {
	if candidate == "" {
		return ""
	}

	normalized := normalizeSpecialtyKey(candidate)
	if normalized == "" {
		return ""
	}

	if canonical, ok := s.specialtyLookup[normalized]; ok {
		return canonical
	}

	for _, specialty := range s.allowedSpecialties {
		key := normalizeSpecialtyKey(specialty)
		if strings.Contains(normalized, key) || strings.Contains(key, normalized) {
			return specialty
		}
	}

	return ""
}

func (s *SymptomAnalysisService) detectSpecialtyFromText(text string) string {
	normalized := normalizeSpecialtyKey(text)
	if normalized == "" {
		return ""
	}

	for key, canonical := range s.specialtyLookup {
		if strings.Contains(normalized, key) {
			return canonical
		}
	}

	return ""
}

func normalizeSpecialtyKey(value string) string {
	normalized := strings.ToLower(strings.TrimSpace(value))
	normalized = strings.Trim(normalized, " \t\n\r\"'`.,;:!?()[]{}")
	normalized = strings.ReplaceAll(normalized, "_", " ")
	normalized = strings.ReplaceAll(normalized, "-", " ")
	normalized = strings.Join(strings.Fields(normalized), " ")
	return normalized
}

func normalizeUrgency(value string) string {
	switch normalizeSpecialtyKey(value) {
	case "low", "mild":
		return "low"
	case "high", "urgent", "severe":
		return "high"
	case "emergency", "critical":
		return "emergency"
	default:
		return "normal"
	}
}

func normalizeSuggestions(suggestions []string, specialty string) []string {
	seen := make(map[string]struct{}, len(suggestions))
	normalized := make([]string, 0, len(suggestions))
	for _, suggestion := range suggestions {
		trimmed := strings.TrimSpace(suggestion)
		if trimmed == "" {
			continue
		}
		key := strings.ToLower(trimmed)
		if _, exists := seen[key]; exists {
			continue
		}
		seen[key] = struct{}{}
		normalized = append(normalized, trimmed)
		if len(normalized) == 3 {
			break
		}
	}

	if len(normalized) > 0 {
		return normalized
	}

	if specialty == "" {
		return []string{
			"Track symptom progression and seek in-person evaluation if symptoms worsen.",
			"If severe or sudden symptoms appear, seek urgent medical care immediately.",
		}
	}

	return []string{
		fmt.Sprintf("Book a consultation with a %s specialist for focused evaluation.", specialty),
		"Bring any relevant previous test results or prescriptions to the appointment.",
	}
}

func extractSymptoms(query string) []string {
	cleaned := strings.TrimSpace(query)
	if cleaned == "" {
		return []string{}
	}

	tokens := strings.FieldsFunc(cleaned, func(r rune) bool {
		switch r {
		case ',', ';', '\n', '\r', '.', '|':
			return true
		default:
			return false
		}
	})

	seen := map[string]struct{}{}
	out := make([]string, 0, len(tokens))
	for _, token := range tokens {
		trimmed := strings.TrimSpace(token)
		if trimmed == "" {
			continue
		}
		key := strings.ToLower(trimmed)
		if _, exists := seen[key]; exists {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, trimmed)
		if len(out) == 8 {
			break
		}
	}

	if len(out) > 0 {
		return out
	}

	return []string{cleaned}
}
