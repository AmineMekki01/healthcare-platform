package utils

import (
	"net/http"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

func TestWSClientManager_CheckOrigin_StrictAllowlist(t *testing.T) {
	m := NewWSClientManager([]string{"https://app.example.com"})

	allowedReq, _ := http.NewRequest(http.MethodGet, "http://localhost/ws", nil)
	allowedReq.Header.Set("Origin", "https://app.example.com")
	assert.True(t, m.checkOrigin(allowedReq))

	rejectedReq, _ := http.NewRequest(http.MethodGet, "http://localhost/ws", nil)
	rejectedReq.Header.Set("Origin", "https://evil.example.com")
	assert.False(t, m.checkOrigin(rejectedReq))

	missingOriginReq, _ := http.NewRequest(http.MethodGet, "http://localhost/ws", nil)
	assert.False(t, m.checkOrigin(missingOriginReq))
}

func TestWSClientManager_CheckOrigin_EmptyAllowlistRejects(t *testing.T) {
	m := NewWSClientManager(nil)

	req, _ := http.NewRequest(http.MethodGet, "http://localhost/ws", nil)
	req.Header.Set("Origin", "https://app.example.com")

	assert.False(t, m.checkOrigin(req))
}

func TestWSClientManager_AllowConnection_FloodingLimited(t *testing.T) {
	m := NewWSClientManager([]string{"https://app.example.com"})
	ip := "127.0.0.1"

	for i := 0; i < MaxConnAttemptsPerIP; i++ {
		assert.True(t, m.AllowConnection(ip))
	}
	assert.False(t, m.AllowConnection(ip), "should reject when attempts exceed limit in time window")

	m.rateMu.Lock()
	m.ipAttempts[ip] = []time.Time{time.Now().Add(-(RateLimitWindow + time.Second))}
	m.rateMu.Unlock()

	assert.True(t, m.AllowConnection(ip), "should allow again once previous attempts age out")
}
