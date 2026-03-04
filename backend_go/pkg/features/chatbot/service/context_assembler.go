package service

import (
	"context"
	"fmt"
	"log"
	"strings"
)

const (
	contextRecentMessageLimit  = 10
	contextRecentMessageChars  = 5000
	contextRecentDocumentLimit = 5
	contextRecentDocumentChars = 7000
	contextTotalCharBudget     = 25000
	contextTruncationSuffix    = "\n...[truncated]"
)

func (s *ChatbotService) buildAgentInput(ctx context.Context, chatID, patientID, userInput string) string {
	trimmedInput := strings.TrimSpace(userInput)
	if trimmedInput == "" {
		return userInput
	}

	normalizedPatientID := strings.TrimSpace(patientID)

	historyContext, historyMessages, err := s.buildConversationContextFromRecentMessages(ctx, chatID, normalizedPatientID, contextRecentMessageLimit, contextRecentMessageChars)
	if err != nil {
		log.Printf("[chatbot-agent] failed to build recent chat memory chat_id=%s err=%v", chatID, err)
	}

	documentContext, groundingDocs, err := s.buildGroundingContextFromUploadedDocs(ctx, chatID, contextRecentDocumentLimit, contextRecentDocumentChars)
	if err != nil {
		log.Printf("[chatbot-agent] failed to build document grounding context chat_id=%s err=%v", chatID, err)
	}

	contextSections := make([]string, 0, 2)
	if historyContext != "" {
		contextSections = append(contextSections, historyContext)
	}
	if documentContext != "" {
		contextSections = append(contextSections, documentContext)
	}

	contextPackage := joinContextSectionsWithBudget(contextSections, contextTotalCharBudget)
	if contextPackage == "" {
		log.Printf("[chatbot-agent] no additional context assembled chat_id=%s", chatID)
		return trimmedInput
	}

	assembledInput := fmt.Sprintf(`CLINICAL CONTEXT PACKAGE:
Use the context below for continuity and grounding. If there is any conflict, prioritize the CURRENT DOCTOR QUESTION.

%s

CURRENT DOCTOR QUESTION:
%s`, contextPackage, trimmedInput)

	log.Printf(
		"[chatbot-agent] assembled context package chat_id=%s patient_scope=%q history_messages=%d grounding_docs=%d context_chars=%d",
		chatID,
		normalizedPatientID,
		historyMessages,
		groundingDocs,
		runeCount(contextPackage),
	)

	return assembledInput
}

func (s *ChatbotService) buildConversationContextFromRecentMessages(ctx context.Context, chatID string, patientID string, limit int, maxChars int) (string, int, error) {
	messages, err := s.repo.GetChatRecentMessages(ctx, chatID, patientID, limit)
	if err != nil {
		return "", 0, err
	}
	if len(messages) == 0 {
		return "", 0, nil
	}

	if maxChars <= 0 {
		maxChars = contextRecentMessageChars
	}

	header := "RECENT CHAT MEMORY:\nUse this prior conversation only for continuity. Do not repeat older answers verbatim.\n"
	usedChars := runeCount(header)

	var b strings.Builder
	b.WriteString(header)

	includedMessages := 0
	for _, msg := range messages {
		content := strings.TrimSpace(msg.Content)
		if content == "" {
			continue
		}

		roleLabel := "Assistant"
		switch strings.ToLower(strings.TrimSpace(msg.Role)) {
		case "user":
			roleLabel = "Doctor"
		case "assistant":
			roleLabel = "Assistant"
		default:
			if strings.TrimSpace(msg.Role) != "" {
				roleLabel = strings.TrimSpace(msg.Role)
			}
		}

		entry := fmt.Sprintf("- %s: %s\n", roleLabel, content)
		entry = truncateToRunes(entry, maxChars-usedChars)
		if strings.TrimSpace(entry) == "" {
			break
		}

		b.WriteString(entry)
		usedChars += runeCount(entry)
		includedMessages++

		if usedChars >= maxChars {
			break
		}
	}

	if includedMessages == 0 {
		return "", 0, nil
	}

	return strings.TrimSpace(b.String()), includedMessages, nil
}

func joinContextSectionsWithBudget(sections []string, maxChars int) string {
	if maxChars <= 0 {
		return ""
	}

	var b strings.Builder
	usedChars := 0

	for _, section := range sections {
		cleanSection := strings.TrimSpace(section)
		if cleanSection == "" {
			continue
		}

		candidate := cleanSection
		if usedChars > 0 {
			candidate = "\n\n" + cleanSection
		}

		remaining := maxChars - usedChars
		if remaining <= 0 {
			break
		}

		candidate = truncateToRunes(candidate, remaining)
		if strings.TrimSpace(candidate) == "" {
			break
		}

		b.WriteString(candidate)
		usedChars += runeCount(candidate)
	}

	return strings.TrimSpace(b.String())
}

func truncateToRunes(text string, maxRunes int) string {
	if maxRunes <= 0 {
		return ""
	}

	runes := []rune(text)
	if len(runes) <= maxRunes {
		return text
	}

	suffixRunes := []rune(contextTruncationSuffix)
	if maxRunes <= len(suffixRunes) {
		return string(runes[:maxRunes])
	}

	return string(runes[:maxRunes-len(suffixRunes)]) + contextTruncationSuffix
}

func runeCount(text string) int {
	return len([]rune(text))
}
