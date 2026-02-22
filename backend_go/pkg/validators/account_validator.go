package validators

import (
	utilsvalidators "healthcare_backend/pkg/utils/validators"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v4/pgxpool"
)

// Backward-compatible wrappers.
// Canonical implementation lives in pkg/utils/validators.
func SendVerificationEmail(recipientEmail, verificationLink string) error {
	return utilsvalidators.SendVerificationEmail(recipientEmail, verificationLink)
}

func GenerateSecureToken() string {
	return utilsvalidators.GenerateSecureToken()
}

func GenerateVerificationLink(email string, c *gin.Context, pool *pgxpool.Pool) string {
	return utilsvalidators.GenerateVerificationLink(email, c, pool)
}

func SaveVerificationToken(email, token string, pool *pgxpool.Pool) error {
	return utilsvalidators.SaveVerificationToken(email, token, pool)
}
