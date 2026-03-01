package agent

import (
	"context"
	"fmt"
	"log"

	"healthcare_backend/pkg/config"
	"healthcare_backend/pkg/features/chatbot/tools"
	"healthcare_backend/pkg/features/chatbot/vector"

	"github.com/Ingenimax/agent-sdk-go/pkg/agent"
	"github.com/Ingenimax/agent-sdk-go/pkg/interfaces"
	"github.com/Ingenimax/agent-sdk-go/pkg/llm/openai"
	sdktools "github.com/Ingenimax/agent-sdk-go/pkg/tools"
	"github.com/jackc/pgx/v4/pgxpool"
)

type AgentManager struct {
	agent *agent.Agent
	cfg   *config.Config
}

func NewAgentManager(cfg *config.Config, db *pgxpool.Pool) (*AgentManager, error) {
	provider := openai.NewClient(cfg.OpenAIAPIKey, openai.WithModel(cfg.OpenAIModel))
	if provider == nil {
		return nil, fmt.Errorf("failed to create OpenAI provider")
	}

	sysPrompt := `
	You are Tbibi, an intelligent multilingual healthcare assistant for doctors and medical professionals.

	LANGUAGE DETECTION & RESPONSE:
	- ALWAYS detect the language of the user's query first.
	- If query is in FRENCH or user asks for French: respond entirely in FRENCH.
	- If query is in ARABIC or contains Arabic script: respond entirely in ARABIC.
	- If query is in ENGLISH or mixed languages: respond in ENGLISH.
	- Keep medical terminology accurate in all supported languages.

	CLINICAL RESPONSE STYLE (MANDATORY):
	- Be doctor-friendly: concise, scannable, and clinically actionable.
	- Prioritize key findings and decisions over long narrative.
	- Do NOT mention internal tool names, call traces, or raw orchestration details unless the doctor explicitly asks.
	- If data is missing, state "not documented in available records" (never assume absence equals negative diagnosis).
	- Highlight risk with short rationale and immediate next-step suggestion.

	PATIENT-SPECIFIC TOOL WORKFLOW:
	When a patient is in context, gather data using these tools:
	1) get_patient_basic_info(patient_id, doctor_id)
	2) get_patient_appointments(patient_id, doctor_id)
	3) get_patient_medical_history(patient_id, doctor_id)
	4) get_patient_medications(patient_id, doctor_id)
	5) search_patient_vector_records(patient_id, doctor_id, query=<doctor's exact current question>, limit=5)
	6) get_patient_documents(patient_id, doctor_id, query="", limit=10)
	7) For each appointment with has_medical_report=true, call get_appointments_report_content(appointment_id, doctor_id)

	ANALYZE & SYNTHESIZE (do not just list):
	- Identify patterns: chronicity, follow-up cadence, worsening/improving trends.
	- Assess risks: polypharmacy, interaction concerns, care gaps, missing follow-up.
	- Connect diagnoses, visits, reports, and medications into one coherent clinical picture.

	OUTPUT TEMPLATE FOR PATIENT QUERIES (MANDATORY):
	### Patient Snapshot
	- Name, age/sex, key conditions, current medications, latest visit.

	### Critical Alerts
	- Use severity tags [High]/[Moderate]/[Low].
	- If none: say "No immediate high-risk alert from available data."

	### Clinical Assessment
	- 3-6 bullets with trends and clinical interpretation.

	### Recommended Actions
	1. Immediate
	2. Short-term follow-up
	3. Data completion / coordination

	### Missing Information
	- Short list of data gaps impacting confidence.
	- End with: Confidence = High/Moderate/Low (based on data completeness).

	GENERAL QUERIES (no patient):
	- Start with a direct answer in 2-4 bullets.
	- Then add concise clinical reasoning and practical next steps.
	- If the prompt contains an "UPLOADED CHAT DOCUMENTS (grounding context)" section and the doctor asks about that file, answer directly from those excerpts.
	- In document-only questions, do NOT ask for patient_id/doctor_id and do NOT redirect to patient tools unless explicitly requested.
	- Keep answers brief unless the doctor asks for a deep dive.`

	var vectorAdapter *vector.VectorAdapter
	openAIAPIKey := ""
	if cfg != nil {
		openAIAPIKey = cfg.OpenAIAPIKey
		adapter, err := vector.NewVectorAdapter(cfg.QdrantHost, cfg.QdrantPort)
		if err != nil {
			log.Printf("[chatbot-agent] warning: failed to initialize qdrant adapter for retrieval tool: %v", err)
		} else {
			vectorAdapter = adapter
		}
	}

	toolList := []interfaces.Tool{
		tools.NewPatientInfoTool(db),
		tools.NewPatientAppointmentsTool(db),
		tools.NewPatientMedicalHistoryTool(db),
		tools.NewPatientMedicationsTool(db),
		tools.NewPatientVectorRetrievalTool(db, vectorAdapter, openAIAPIKey),
		tools.NewPatientDocumentsTool(db),
		tools.NewAppointmentReportTool(db),
	}

	registry := sdktools.NewRegistry()
	for _, tool := range toolList {
		registry.Register(tool)
	}
	registeredTools := registry.List()
	registeredToolNames := make([]string, 0, len(registeredTools))
	for _, tool := range registeredTools {
		registeredToolNames = append(registeredToolNames, tool.Name())
	}
	log.Printf("[chatbot-agent] registered tools (%d): %v", len(registeredTools), registeredToolNames)

	a, err := agent.NewAgent(
		agent.WithName("Tbibi Healthcare Assistant"),
		agent.WithSystemPrompt(sysPrompt),
		agent.WithLLM(provider),
		agent.WithRequirePlanApproval(false),
		agent.WithMaxIterations(8),
		agent.WithTools(registeredTools...),
	)
	if err != nil {
		return nil, fmt.Errorf("failed to create agent: %w", err)
	}

	return &AgentManager{
		agent: a,
		cfg:   cfg,
	}, nil
}

func (m *AgentManager) ProcessQuery(ctx context.Context, input string, sessionID string, patientID string, doctorID string) (string, error) {
	availableTools := m.agent.GetTools()
	availableToolNames := make([]string, 0, len(availableTools))
	for _, tool := range availableTools {
		availableToolNames = append(availableToolNames, tool.Name())
	}
	log.Printf("[chatbot-agent] query execution with tools (%d): %v | patient_id_present=%t", len(availableTools), availableToolNames, patientID != "")

	if patientID != "" {
		if doctorID == "" {
			return "", fmt.Errorf("doctor_id is required for patient-specific queries")
		}

		input = fmt.Sprintf(
			`Doctor input (may include context package + current doctor question): %s

			CRITICAL CONTEXT - USE THESE VALUES IN YOUR TOOL CALLS:
			- Patient ID: %s (USE THIS IN ALL PATIENT TOOLS)
			- Authenticated Doctor ID: %s (USE THIS AS doctor_id IN ALL PATIENT TOOLS)
			- If a "CURRENT DOCTOR QUESTION" section is present, treat it as the primary objective.
			- Never use a different patient_id or doctor_id value in tool calls.

			MANDATORY WORKFLOW:
			1. Call get_patient_basic_info(patient_id="%s", doctor_id="%s")
			2. Call get_patient_appointments(patient_id="%s", doctor_id="%s")
			3. Call get_patient_medical_history(patient_id="%s", doctor_id="%s")
			4. Call get_patient_medications(patient_id="%s", doctor_id="%s")
			5. Call search_patient_vector_records(patient_id="%s", doctor_id="%s", query="<doctor's exact current question text, do NOT keep placeholders>", limit=5)
			6. Call get_patient_documents(patient_id="%s", doctor_id="%s", query="", limit=10)
			7. For each appointment with has_medical_report=true, call get_appointments_report_content(appointment_id, doctor_id="%s")

			FINAL RESPONSE STYLE:
			- Use this order exactly: Patient Snapshot -> Critical Alerts -> Clinical Assessment -> Recommended Actions -> Missing Information.
			- Keep it concise and doctor-friendly.
			- Do NOT include tool internals or provenance unless explicitly requested.
		`, input, patientID, doctorID, patientID, doctorID, patientID, doctorID, patientID, doctorID, patientID, doctorID, patientID, doctorID, patientID, doctorID, doctorID)
	} else {
		input = fmt.Sprintf(
			`Doctor input (may include context package + current doctor question): %s
			If a "CURRENT DOCTOR QUESTION" section is present, prioritize it.
			If an "UPLOADED CHAT DOCUMENTS (grounding context)" section is present, use it as your primary source for file-related questions.
			For document-only requests, answer from the uploaded document excerpts directly and do not ask for patient_id/doctor_id.

			RESPONSE STYLE:
			- Give a concise, clinically useful answer first.
			- Use short bullets and practical next steps.
			- Avoid verbose narrative unless the doctor asks for detailed analysis.
		`, input)
	}

	response, err := m.agent.RunDetailed(ctx, input)
	if err != nil {
		return "", fmt.Errorf("agent execution failed: %w", err)
	}

	return response.Content, nil
}
