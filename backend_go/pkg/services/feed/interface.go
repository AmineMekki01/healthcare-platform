package feed

import (
	"mime/multipart"

	"healthcare_backend/pkg/models"

	"github.com/google/uuid"
)

// Service defines the interface for feed/blog operations.
type Service interface {
	CreateBlogPost(title, content, userID, specialty string, keywords []string) (uuid.UUID, error)
	LikePost(postID, userID uuid.UUID, userType string) error
	UnlikePost(postID, userID uuid.UUID, userType string) error
	AddComment(postID, userID uuid.UUID, userType, content string) (*models.Comment, error)
	GetComments(postID uuid.UUID) ([]models.Comment, error)
	GetFeed(userType, userID, specialty, searchQuery string) ([]models.BlogPost, error)
	GetPostByID(postID, userID uuid.UUID, userType string) (*models.BlogPost, error)
	GetDoctorPosts(userID string) ([]models.BlogPost, error)
	EditDoctorPost(postID, doctorID, title, content, specialty string, keywords []string) error
	DeleteDoctorPost(postID string) error
	UploadPostImage(postID, doctorID uuid.UUID, file multipart.File, header *multipart.FileHeader) (string, string, error)
}
