export type FeedPost = {
  postId: string;
  doctorId: string;
  title: string;
  content: string;
  specialty: string;
  keywords: string[];
  imageKey?: string;
  imageUrl?: string;
  createdAt: string;
  updatedAt: string;
  doctorName?: string;
  doctorFirstName?: string;
  doctorFirstNameAr?: string;
  doctorLastName?: string;
  doctorLastNameAr?: string;
  doctorAvatar?: string;
  likesCount?: number;
  commentsCount?: number;
  isLiked?: boolean;
};

export type FeedComment = {
  commentId: string;
  postId: string;
  userId: string;
  userName?: string;
  userFirstName?: string;
  userFirstNameAr?: string;
  userLastName?: string;
  userLastNameAr?: string;
  userAvatar?: string;
  content: string;
  createdAt: string;
};

export type CreatePostInput = {
  title: string;
  content: string;
  specialty: string;
  keywords: string[];
};

export type UpdatePostInput = {
  title: string;
  content: string;
  specialty: string;
  keywords: string[];
};
