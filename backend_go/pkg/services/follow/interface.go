package follow

import "healthcare_backend/pkg/models"

// Service defines the interface for follow operations.
type Service interface {
	FollowDoctor(doctorID, followerID, followerType string) error
	UnfollowDoctor(doctorID, followerID, followerType string) error
	GetDoctorFollowerCount(doctorID string) (int, error)
	IsFollowingDoctor(doctorID, followerID, followerType string) (bool, error)
	GetUserFollowings(userID string) ([]models.Doctor, error)
}
