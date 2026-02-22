package chatbot

import (
	"net/http"
	"net/http/httputil"
	"net/url"
	"strings"

	"healthcare_backend/pkg/config"

	"github.com/gin-gonic/gin"
)

func SetupChatbotRoutes(router *gin.RouterGroup, cfg *config.Config) {
	target, err := url.Parse(cfg.PythonAPIBaseURL)
	if err != nil {
		router.Any("/chatbot/*proxyPath", func(c *gin.Context) {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Invalid PYTHON_API_BASE_URL"})
		})
		return
	}

	proxy := httputil.NewSingleHostReverseProxy(target)

	proxy.ErrorHandler = func(w http.ResponseWriter, r *http.Request, e error) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusBadGateway)
		_, _ = w.Write([]byte("{\"error\":\"Upstream chatbot service unavailable\"}"))
	}

	proxy.Director = func(req *http.Request) {
		req.URL.Scheme = target.Scheme
		req.URL.Host = target.Host
		req.Host = target.Host

		query := req.URL.Query()
		query.Del("user_id")
		req.URL.RawQuery = query.Encode()
	}

	router.Any("/chatbot/*proxyPath", func(c *gin.Context) {
		userID := c.GetString("userId")
		if userID == "" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
			return
		}

		userType := strings.TrimSpace(strings.ToLower(c.GetString("userType")))
		if userType != "doctor" {
			c.JSON(http.StatusForbidden, gin.H{"error": "Access forbidden: Doctors only"})
			return
		}

		c.Request.Header.Set("X-Authenticated-User-Id", userID)
		c.Request.Header.Set("X-Authenticated-User-Type", userType)

		if q := strings.TrimSpace(c.Query("user_id")); q != "" && q != userID {
			c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
			return
		}

		path := c.Request.URL.Path
		if !validatePathUserID(path, userID) {
			c.JSON(http.StatusForbidden, gin.H{"error": "Forbidden"})
			return
		}

		proxy.ServeHTTP(c.Writer, c.Request)
		c.Abort()
	})
}

func validatePathUserID(path string, userID string) bool {
	parts := strings.Split(path, "/")

	for i := 0; i < len(parts); i++ {
		if parts[i] == "users" && i+1 < len(parts) {
			if parts[i+1] != userID {
				return false
			}
		}

		if parts[i] == "patients" && i+2 < len(parts) {
			if parts[i+1] == "search" && parts[i+2] != userID {
				return false
			}
		}

		if parts[i] == "doctors" && i+1 < len(parts) {
			if parts[i+1] != userID {
				return false
			}
		}
	}

	return true
}
