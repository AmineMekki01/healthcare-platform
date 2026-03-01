package service

import "testing"

func TestNormalizeToAllowedSpecialty(t *testing.T) {
	svc := NewSymptomAnalysisService(nil, nil)

	tests := []struct {
		name      string
		candidate string
		expected  string
	}{
		{name: "exact canonical", candidate: "cardiology", expected: "cardiology"},
		{name: "physician alias", candidate: "Cardiologist", expected: "cardiology"},
		{name: "legacy typo alias", candidate: "endoctrinologist", expected: "endocrinology"},
		{name: "non-match", candidate: "unknown-specialty", expected: ""},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := svc.normalizeToAllowedSpecialty(tc.candidate)
			if got != tc.expected {
				t.Fatalf("normalizeToAllowedSpecialty(%q) = %q, expected %q", tc.candidate, got, tc.expected)
			}
		})
	}
}

func TestParseModelAnalysisPayload(t *testing.T) {
	raw := `{
		"recommended_specialty": "cardiologist",
		"analysis": "Chest pain and palpitations warrant cardiology evaluation.",
		"urgency": "high",
		"suggestions": ["Seek urgent consultation", "Avoid exertion"]
	}`
	parsed := parseModelAnalysisPayload(raw)
	if parsed.RecommendedSpecialty != "cardiologist" {
		t.Fatalf("unexpected specialty: %q", parsed.RecommendedSpecialty)
	}
	if parsed.Urgency != "high" {
		t.Fatalf("unexpected urgency: %q", parsed.Urgency)
	}
	if len(parsed.Suggestions) != 2 {
		t.Fatalf("expected 2 suggestions, got %d", len(parsed.Suggestions))
	}
}

func TestParseModelAnalysisPayloadFromCodeFence(t *testing.T) {
	raw := "```json\n{\"recommended_specialty\":\"neurologist\",\"analysis\":\"Persistent severe headache may need neurology.\"}\n```"
	parsed := parseModelAnalysisPayload(raw)
	if parsed.RecommendedSpecialty != "neurologist" {
		t.Fatalf("unexpected fenced specialty: %q", parsed.RecommendedSpecialty)
	}
}

func TestExtractSymptoms(t *testing.T) {
	symptoms := extractSymptoms("headache, nausea; blurry vision\nheadache")
	if len(symptoms) != 3 {
		t.Fatalf("expected 3 deduplicated symptoms, got %d (%v)", len(symptoms), symptoms)
	}
}

func TestNormalizeUrgency(t *testing.T) {
	if got := normalizeUrgency("critical"); got != "emergency" {
		t.Fatalf("expected emergency, got %q", got)
	}
	if got := normalizeUrgency("mild"); got != "low" {
		t.Fatalf("expected low, got %q", got)
	}
	if got := normalizeUrgency("anything-else"); got != "normal" {
		t.Fatalf("expected normal default, got %q", got)
	}
}
