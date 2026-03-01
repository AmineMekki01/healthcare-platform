package document

type DecisionEngine struct {
	MaxContextTokens int
}

func NewDecisionEngine(maxContextTokens int) *DecisionEngine {
	if maxContextTokens == 0 {
		maxContextTokens = 16000
	}
	return &DecisionEngine{MaxContextTokens: maxContextTokens}
}

type StorageDecision struct {
	Route       string
	TTLDays     int
	ChunkSize   int
	OverlapSize int
}

func (e *DecisionEngine) Decide(tokenCount int) StorageDecision {
	if tokenCount <= e.MaxContextTokens {
		return StorageDecision{
			Route:       "context",
			TTLDays:     0,
			ChunkSize:   1000,
			OverlapSize: 200,
		}
	}

	return StorageDecision{
		Route:       "temporary",
		TTLDays:     7,
		ChunkSize:   1000,
		OverlapSize: 200,
	}
}
