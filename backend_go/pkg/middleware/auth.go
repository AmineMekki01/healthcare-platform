package middleware

import (
	"fmt"
	"healthcare_backend/pkg/auth"
	"net/http"
	"strings"

	"github.com/google/uuid"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
)

func AuthMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		wsProtocolHeader := c.GetHeader("Sec-WebSocket-Protocol")
		var tokenString string

		if authHeader != "" {
			if strings.HasPrefix(authHeader, "Bearer ") {
				tokenString = strings.TrimPrefix(authHeader, "Bearer ")
				if tokenString == "" {
					c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Invalid or expired token"})
					return
				}
			} else {
				tokenString = authHeader
			}
		} else {
			cookieToken, err := c.Cookie("access_token")
			if err == nil {
				tokenString = cookieToken
			}

			if tokenString == "" {
				tokenString = tokenFromWSProtocolHeader(wsProtocolHeader)
			}
		}
		if tokenString == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Authorization header missing"})
			return
		}

		token, err := jwt.Parse(tokenString, func(token *jwt.Token) (interface{}, error) {
			if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
				return nil, fmt.Errorf("unexpected signing method: %v", token.Header["alg"])
			}
			return auth.JWTSecret, nil
		})

		if err != nil || !token.Valid {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Invalid or expired token"})
			return
		}

		claims, ok := token.Claims.(jwt.MapClaims)
		if !ok {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Invalid token claims"})
			return
		}

		userID, ok := claims["userId"].(string)
		if !ok {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Invalid user ID in token"})
			return
		}

		userType, ok := claims["userType"].(string)
		if !ok {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Invalid user type in token"})
			return
		}

		accountID, _ := claims["accountId"].(string)
		activeRole, _ := claims["activeRole"].(string)
		roles := extractStringSliceClaim(claims["roles"])
		if activeRole == "" {
			activeRole = userType
		}

		c.Set("userId", userID)
		c.Set("userType", userType)
		if accountID != "" {
			c.Set("accountId", accountID)
		}
		c.Set("activeRole", activeRole)
		c.Set("roles", roles)
		if profileIDs := extractProfileIDs(claims["profileIdsByRole"]); profileIDs != nil {
			c.Set("profileIdsByRole", profileIDs)
		}
		c.Next()
	}
}

func extractStringSliceClaim(raw any) []string {
	values, ok := raw.([]any)
	if !ok {
		return nil
	}
	result := make([]string, 0, len(values))
	for _, value := range values {
		if str, ok := value.(string); ok && str != "" {
			result = append(result, str)
		}
	}
	return result
}

func extractProfileIDs(raw any) map[string]uuid.UUID {
	claims, ok := raw.(map[string]any)
	if !ok {
		return nil
	}

	result := make(map[string]uuid.UUID)
	for _, key := range []string{"doctorId", "patientId", "receptionistId"} {
		if value, ok := claims[key].(string); ok && strings.TrimSpace(value) != "" {
			if parsed, err := uuid.Parse(value); err == nil {
				result[key] = parsed
			}
		}
	}

	if len(result) == 0 {
		return nil
	}

	return result
}

func tokenFromWSProtocolHeader(header string) string {
	if strings.TrimSpace(header) == "" {
		return ""
	}

	parts := strings.Split(header, ",")
	trimmed := make([]string, 0, len(parts))
	for _, part := range parts {
		candidate := strings.TrimSpace(part)
		if candidate != "" {
			trimmed = append(trimmed, candidate)
		}
	}

	for i := 0; i < len(trimmed); i++ {
		value := trimmed[i]
		if strings.EqualFold(value, "bearer") {
			if i+1 < len(trimmed) {
				next := strings.TrimSpace(trimmed[i+1])
				if next != "" {
					return next
				}
			}
			continue
		}

		if strings.HasPrefix(strings.ToLower(value), "bearer ") {
			token := strings.TrimSpace(value[len("bearer "):])
			if token != "" {
				return token
			}
		}
	}

	return ""
}
