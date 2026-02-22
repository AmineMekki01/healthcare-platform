package utils

import (
	"log"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

const (
	MaxConnectionsPerUser = 3
	RateLimitWindow       = 10 * time.Second
	MaxConnAttemptsPerIP  = 5
	WSMaxMessageBytes     = 64 * 1024
	WSWriteWait           = 10 * time.Second
	WSPongWait            = 60 * time.Second
	WSPingInterval        = 45 * time.Second
	WSSendBufferSize      = 256
)

type WSClient struct {
	UserID string
	Conn   *websocket.Conn
	Send   chan []byte
}

type WSClientManager struct {
	mu      sync.RWMutex
	clients map[string][]*WSClient

	rateMu         sync.Mutex
	ipAttempts     map[string][]time.Time
	allowedOrigins []string
	upgrader       websocket.Upgrader
}

func NewWSClientManager(allowedOrigins []string) *WSClientManager {
	trimmedOrigins := make([]string, 0, len(allowedOrigins))
	for _, origin := range allowedOrigins {
		if cleaned := strings.TrimSpace(origin); cleaned != "" {
			trimmedOrigins = append(trimmedOrigins, cleaned)
		}
	}

	m := &WSClientManager{
		clients:        make(map[string][]*WSClient),
		ipAttempts:     make(map[string][]time.Time),
		allowedOrigins: trimmedOrigins,
	}
	m.upgrader = websocket.Upgrader{
		ReadBufferSize:  1024,
		WriteBufferSize: 1024,
		Subprotocols:    []string{"bearer"},
		CheckOrigin:     m.checkOrigin,
	}
	return m
}

func (m *WSClientManager) checkOrigin(r *http.Request) bool {
	origin := strings.TrimSpace(r.Header.Get("Origin"))

	if len(m.allowedOrigins) == 0 {
		log.Printf("WS origin rejected: allowlist is empty")
		return false
	}

	if origin == "" {
		log.Printf("WS origin rejected: missing Origin header")
		return false
	}

	for _, allowed := range m.allowedOrigins {
		if strings.EqualFold(origin, allowed) {
			return true
		}
	}
	log.Printf("WS origin rejected: %s", origin)
	return false
}

func (m *WSClientManager) Upgrade(w http.ResponseWriter, r *http.Request, responseHeader http.Header) (*websocket.Conn, error) {
	return m.upgrader.Upgrade(w, r, responseHeader)
}

func (m *WSClientManager) AllowConnection(ip string) bool {
	m.rateMu.Lock()
	defer m.rateMu.Unlock()

	now := time.Now()
	cutoff := now.Add(-RateLimitWindow)

	attempts := m.ipAttempts[ip]
	filtered := attempts[:0]
	for _, t := range attempts {
		if t.After(cutoff) {
			filtered = append(filtered, t)
		}
	}
	filtered = append(filtered, now)
	m.ipAttempts[ip] = filtered

	return len(filtered) <= MaxConnAttemptsPerIP
}

func (m *WSClientManager) Add(client *WSClient) bool {
	m.mu.Lock()
	defer m.mu.Unlock()

	existing := m.clients[client.UserID]
	if len(existing) >= MaxConnectionsPerUser {
		return false
	}
	m.clients[client.UserID] = append(existing, client)
	return true
}

func (m *WSClientManager) Remove(client *WSClient) {
	m.mu.Lock()
	defer m.mu.Unlock()

	conns := m.clients[client.UserID]
	for i, c := range conns {
		if c == client {
			m.clients[client.UserID] = append(conns[:i], conns[i+1:]...)
			break
		}
	}
	if len(m.clients[client.UserID]) == 0 {
		delete(m.clients, client.UserID)
	}
	client.Conn.Close()
}

func (m *WSClientManager) Get(userID string) []*WSClient {
	m.mu.RLock()
	defer m.mu.RUnlock()
	conns := m.clients[userID]
	out := make([]*WSClient, len(conns))
	copy(out, conns)
	return out
}

func (m *WSClientManager) Send(userID string, message []byte) {
	m.mu.RLock()
	conns := m.clients[userID]
	snapshot := make([]*WSClient, len(conns))
	copy(snapshot, conns)
	m.mu.RUnlock()

	if len(snapshot) == 0 {
		return
	}

	for _, client := range snapshot {
		select {
		case client.Send <- message:
		default:
			log.Printf("WS send buffer full, dropping client")
			m.Remove(client)
		}
	}
}

func (m *WSClientManager) ClientCount() int {
	m.mu.RLock()
	defer m.mu.RUnlock()
	total := 0
	for _, conns := range m.clients {
		total += len(conns)
	}
	return total
}
