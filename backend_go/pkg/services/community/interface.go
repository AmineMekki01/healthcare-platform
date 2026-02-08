package community

import (
	"context"

	"healthcare_backend/pkg/models"
)

// Service defines the interface for community operations.
type Service interface {
	GetCommunityStats(ctx context.Context) (*models.CommunityStats, error)
}
