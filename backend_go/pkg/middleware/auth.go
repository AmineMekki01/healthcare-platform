package middleware

import (
	"fmt"
	"healthcare_backend/pkg/auth"
	"net/http"
	"strings"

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

		c.Set("userId", userID)
		c.Set("userType", userType)
		c.Next()
	}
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
