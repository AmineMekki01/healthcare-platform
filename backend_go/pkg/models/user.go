package models

type User struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	NameAr string `json:"nameAr,omitempty"`
	Email  string `json:"email"`
	Role   string `json:"role"`
}

type UserListResponse struct {
	Users []User `json:"users"`
}
