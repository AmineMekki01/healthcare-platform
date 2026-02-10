package auth

import (
	"context"
	"time"
)

// Service defines the interface for authentication operations.
type Service interface {
	ActivateAccount(token string) error
	RequestPasswordReset(email string) error
	UpdatePassword(token, newPassword string) error
	GenerateSecureToken() (string, error)
	SendResetPasswordEmail(recipientEmail, verificationLink string) error
	CreateAuthSession(ctx context.Context, userID, userType, refreshToken, ipAddress, userAgent string, expiresAt time.Time) error
	RotateAuthSession(ctx context.Context, oldRefreshToken, newRefreshToken, ipAddress, userAgent string, newExpiresAt time.Time) (bool, error)
	RevokeAuthSession(ctx context.Context, refreshToken string) error
}
