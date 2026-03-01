package document

import (
	"strings"
	"sync"

	"github.com/pkoukk/tiktoken-go"
)

const (
	defaultTokenizerModel    = "text-embedding-3-small"
	fallbackTokenizerEncoder = "cl100k_base"
)

var (
	tokenizerInitOnce sync.Once
	tokenizer         *tiktoken.Tiktoken
	tokenizerInitErr  error
)

func CountTokens(text string) int {
	trimmed := strings.TrimSpace(text)
	if trimmed == "" {
		return 0
	}

	encoder, err := getTokenizer()
	if err == nil && encoder != nil {
		return len(encoder.Encode(trimmed, nil, nil))
	}

	words := strings.Fields(trimmed)
	if len(words) == 0 {
		return 0
	}

	return int(float64(len(words)) * 1.5)
}

func getTokenizer() (*tiktoken.Tiktoken, error) {
	tokenizerInitOnce.Do(func() {
		tokenizer, tokenizerInitErr = tiktoken.EncodingForModel(defaultTokenizerModel)
		if tokenizerInitErr != nil {
			tokenizer, tokenizerInitErr = tiktoken.GetEncoding(fallbackTokenizerEncoder)
		}
	})

	return tokenizer, tokenizerInitErr
}
