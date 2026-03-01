package document

import (
	"regexp"
	"strings"
)

type SemanticChunk struct {
	Index      int
	Text       string
	TokenCount int
}

type SemanticChunkOptions struct {
	MaxTokens     int
	MinTokens     int
	OverlapTokens int
}

var paragraphSeparatorRegex = regexp.MustCompile(`\n{2,}`)
var inlineWhitespaceRegex = regexp.MustCompile(`[\t\f\v ]+`)
var multiBlankLineRegex = regexp.MustCompile(`\n{3,}`)

func SemanticChunkText(text string, opts SemanticChunkOptions) []SemanticChunk {
	normalized := normalizeForSemanticChunking(text)
	if normalized == "" {
		return nil
	}

	if opts.MaxTokens <= 0 {
		opts.MaxTokens = 900
	}
	if opts.MinTokens <= 0 {
		opts.MinTokens = 120
	}
	if opts.OverlapTokens < 0 {
		opts.OverlapTokens = 0
	}
	if opts.OverlapTokens >= opts.MaxTokens {
		opts.OverlapTokens = opts.MaxTokens / 4
	}

	units := buildSemanticUnits(normalized, opts.MaxTokens)
	if len(units) == 0 {
		return nil
	}

	chunks := make([]SemanticChunk, 0, len(units))
	currentParts := make([]string, 0, 8)
	currentTokens := 0

	flush := func() {
		if len(currentParts) == 0 {
			return
		}

		chunkText := strings.TrimSpace(strings.Join(currentParts, "\n\n"))
		if chunkText == "" {
			currentParts = currentParts[:0]
			currentTokens = 0
			return
		}

		chunks = append(chunks, SemanticChunk{
			Text:       chunkText,
			TokenCount: CountTokens(chunkText),
		})
		currentParts = currentParts[:0]
		currentTokens = 0
	}

	for _, unit := range units {
		unit = strings.TrimSpace(unit)
		if unit == "" {
			continue
		}

		unitTokens := CountTokens(unit)
		if unitTokens == 0 {
			continue
		}

		if currentTokens > 0 && currentTokens+unitTokens > opts.MaxTokens {
			flush()
			if opts.OverlapTokens > 0 && len(chunks) > 0 {
				overlapText := lastWords(chunks[len(chunks)-1].Text, opts.OverlapTokens)
				if overlapText != "" {
					currentParts = append(currentParts, overlapText)
					currentTokens = CountTokens(overlapText)
				}
			}
		}

		currentParts = append(currentParts, unit)
		currentTokens += unitTokens
	}

	flush()

	if len(chunks) > 1 {
		lastIndex := len(chunks) - 1
		if chunks[lastIndex].TokenCount < opts.MinTokens {
			mergedText := strings.TrimSpace(chunks[lastIndex-1].Text + "\n\n" + chunks[lastIndex].Text)
			chunks[lastIndex-1].Text = mergedText
			chunks[lastIndex-1].TokenCount = CountTokens(mergedText)
			chunks = chunks[:lastIndex]
		}
	}

	for idx := range chunks {
		chunks[idx].Index = idx
	}

	return chunks
}

func buildSemanticUnits(text string, maxTokens int) []string {
	rawParagraphs := paragraphSeparatorRegex.Split(text, -1)
	units := make([]string, 0, len(rawParagraphs))

	for _, paragraph := range rawParagraphs {
		paragraph = strings.TrimSpace(paragraph)
		if paragraph == "" {
			continue
		}

		if CountTokens(paragraph) <= maxTokens {
			units = append(units, paragraph)
			continue
		}

		units = append(units, splitLongParagraph(paragraph, maxTokens)...)
	}

	return units
}

func splitLongParagraph(paragraph string, maxTokens int) []string {
	sentences := splitIntoSentences(paragraph)
	if len(sentences) == 0 {
		return nil
	}

	chunks := make([]string, 0, len(sentences))
	current := make([]string, 0, 8)
	currentTokens := 0

	flush := func() {
		if len(current) == 0 {
			return
		}
		chunks = append(chunks, strings.TrimSpace(strings.Join(current, " ")))
		current = current[:0]
		currentTokens = 0
	}

	for _, sentence := range sentences {
		sentence = strings.TrimSpace(sentence)
		if sentence == "" {
			continue
		}

		sentenceTokens := CountTokens(sentence)
		if sentenceTokens > maxTokens {
			flush()
			chunks = append(chunks, splitByWordWindow(sentence, maxTokens)...)
			continue
		}

		if currentTokens > 0 && currentTokens+sentenceTokens > maxTokens {
			flush()
		}

		current = append(current, sentence)
		currentTokens += sentenceTokens
	}

	flush()

	return chunks
}

func splitIntoSentences(input string) []string {
	runes := []rune(input)
	if len(runes) == 0 {
		return nil
	}

	var (
		sentences []string
		current   strings.Builder
	)

	for idx, r := range runes {
		current.WriteRune(r)

		if !isSentenceBoundaryRune(r) {
			continue
		}

		nextIsBoundary := idx == len(runes)-1 || runes[idx+1] == ' ' || runes[idx+1] == '\n' || runes[idx+1] == '\t'
		if !nextIsBoundary {
			continue
		}

		sentence := strings.TrimSpace(current.String())
		if sentence != "" {
			sentences = append(sentences, sentence)
		}
		current.Reset()
	}

	tail := strings.TrimSpace(current.String())
	if tail != "" {
		sentences = append(sentences, tail)
	}

	if len(sentences) == 0 {
		trimmed := strings.TrimSpace(input)
		if trimmed != "" {
			return []string{trimmed}
		}
	}

	return sentences
}

func splitByWordWindow(text string, maxTokens int) []string {
	words := strings.Fields(text)
	if len(words) == 0 {
		return nil
	}

	wordsPerChunk := int(float64(maxTokens) / 1.6)
	if wordsPerChunk < 20 {
		wordsPerChunk = 20
	}

	chunks := make([]string, 0, (len(words)/wordsPerChunk)+1)
	for start := 0; start < len(words); start += wordsPerChunk {
		end := start + wordsPerChunk
		if end > len(words) {
			end = len(words)
		}
		chunks = append(chunks, strings.Join(words[start:end], " "))
	}

	return chunks
}

func lastWords(text string, tokenBudget int) string {
	if tokenBudget <= 0 {
		return ""
	}

	words := strings.Fields(text)
	if len(words) == 0 {
		return ""
	}

	wordBudget := int(float64(tokenBudget) / 1.5)
	if wordBudget < 1 {
		wordBudget = 1
	}
	if wordBudget >= len(words) {
		return strings.Join(words, " ")
	}

	return strings.Join(words[len(words)-wordBudget:], " ")
}

func isSentenceBoundaryRune(r rune) bool {
	switch r {
	case '.', '!', '?', ';', ':', '\n':
		return true
	default:
		return false
	}
}

func normalizeForSemanticChunking(input string) string {
	cleaned := strings.ReplaceAll(input, "\r\n", "\n")
	cleaned = strings.ReplaceAll(cleaned, "\r", "\n")
	cleaned = strings.TrimSpace(cleaned)
	if cleaned == "" {
		return ""
	}

	lines := strings.Split(cleaned, "\n")
	for idx, line := range lines {
		normalizedLine := inlineWhitespaceRegex.ReplaceAllString(line, " ")
		lines[idx] = strings.TrimSpace(normalizedLine)
	}

	cleaned = strings.Join(lines, "\n")
	cleaned = multiBlankLineRegex.ReplaceAllString(cleaned, "\n\n")

	return strings.TrimSpace(cleaned)
}
