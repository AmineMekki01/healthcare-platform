import { apiFetchAuth } from '@/lib/apiClient';
import { i18n } from '@/lib/i18n';

import type { CreatePostInput, FeedComment, FeedPost, UpdatePostInput } from '../types';

const qs = (params: Record<string, string | number | boolean | null | undefined>) => {
  const usp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === null || v === undefined) return;
    usp.set(k, String(v));
  });
  const s = usp.toString();
  return s ? `?${s}` : '';
};

const toUploadableFile = (file: any) => {
  if (!file) return null;

  if (typeof File !== 'undefined' && file instanceof File) {
    return file;
  }

  if (typeof File !== 'undefined' && file?.file instanceof File) {
    return file.file;
  }

  const uri = file?.uri;
  if (!uri) return null;

  const name = file?.name || uri.split('/').pop() || 'upload';
  const type = file?.mimeType || file?.type || 'application/octet-stream';

  return { uri, name, type };
};

export const feedService = {
  async uploadImage(file: any, opts?: { postId?: string }): Promise<{ url: string; key?: string }> {
    const uploadable = toUploadableFile(file);
    if (!uploadable) throw new Error(i18n.t('feed.errors.invalidImage', { defaultValue: 'Invalid image' }));

    const formData = new FormData();
    formData.append('image', uploadable as any);

    const postId = String(opts?.postId || '').trim();
    const endpoint = postId ? `/api/v1/feed/posts/${encodeURIComponent(postId)}/image` : '/api/v1/chats/upload-image';

    const data = (await apiFetchAuth(endpoint, {
      method: 'POST',
      body: formData as any,
    })) as any;

    const url = String(data?.presigned_url || data?.url || '').trim();
    if (!url) throw new Error(i18n.t('feed.errors.uploadNoUrl', { defaultValue: 'Upload succeeded but no URL returned' }));

    const key = data?.key || data?.s3_key || undefined;
    return { url, key };
  },

  async uploadPostImage(postId: string, file: any): Promise<{ url: string; key?: string }> {
    const id = String(postId || '').trim();
    if (!id) throw new Error(i18n.t('feed.errors.postIdRequired', { defaultValue: 'postId is required' }));
    return feedService.uploadImage(file, { postId: id });
  },

  async getFeed(params?: { specialty?: string; search?: string }): Promise<FeedPost[]> {
    const data = (await apiFetchAuth(
      `/api/v1/feed${qs({
        specialty: params?.specialty ? String(params.specialty).trim() : undefined,
        search: params?.search ? String(params.search).trim() : undefined,
      })}`
    )) as any;

    const posts = Array.isArray(data?.posts) ? data.posts : Array.isArray(data) ? data : [];
    return posts as FeedPost[];
  },

  async getPostById(postId: string): Promise<FeedPost> {
    const id = String(postId || '').trim();
    if (!id) throw new Error(i18n.t('feed.errors.postIdRequired', { defaultValue: 'postId is required' }));
    const data = (await apiFetchAuth(`/api/v1/feed/posts/${encodeURIComponent(id)}`)) as any;
    return data as FeedPost;
  },

  async createPost(input: CreatePostInput): Promise<any> {
    return apiFetchAuth('/api/v1/feed/posts', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async updatePost(postId: string, input: UpdatePostInput): Promise<any> {
    const id = String(postId || '').trim();
    if (!id) throw new Error(i18n.t('feed.errors.postIdRequired', { defaultValue: 'postId is required' }));
    return apiFetchAuth(`/api/v1/feed/posts/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  async deletePost(postId: string): Promise<any> {
    const id = String(postId || '').trim();
    if (!id) throw new Error(i18n.t('feed.errors.postIdRequired', { defaultValue: 'postId is required' }));
    return apiFetchAuth(`/api/v1/feed/posts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async likePost(postId: string): Promise<any> {
    const id = String(postId || '').trim();
    if (!id) throw new Error(i18n.t('feed.errors.postIdRequired', { defaultValue: 'postId is required' }));
    return apiFetchAuth(`/api/v1/feed/posts/${encodeURIComponent(id)}/like`, {
      method: 'POST',
    });
  },

  async unlikePost(postId: string): Promise<any> {
    const id = String(postId || '').trim();
    if (!id) throw new Error(i18n.t('feed.errors.postIdRequired', { defaultValue: 'postId is required' }));
    return apiFetchAuth(`/api/v1/feed/posts/${encodeURIComponent(id)}/like`, {
      method: 'DELETE',
    });
  },

  async getComments(postId: string): Promise<FeedComment[]> {
    const id = String(postId || '').trim();
    if (!id) throw new Error(i18n.t('feed.errors.postIdRequired', { defaultValue: 'postId is required' }));
    const data = (await apiFetchAuth(`/api/v1/feed/posts/${encodeURIComponent(id)}/comments`)) as any;
    const comments = Array.isArray(data?.comments) ? data.comments : Array.isArray(data) ? data : [];
    return comments as FeedComment[];
  },

  async addComment(postId: string, input: { content: string }): Promise<FeedComment> {
    const id = String(postId || '').trim();
    if (!id) throw new Error(i18n.t('feed.errors.postIdRequired', { defaultValue: 'postId is required' }));
    const data = (await apiFetchAuth(`/api/v1/feed/posts/${encodeURIComponent(id)}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content: String(input?.content || '') }),
    })) as any;

    return (data?.comment || data) as FeedComment;
  },

  async getDoctorPosts(doctorId: string): Promise<FeedPost[]> {
    const id = String(doctorId || '').trim();
    if (!id) throw new Error(i18n.t('feed.errors.doctorIdRequired', { defaultValue: 'doctorId is required' }));
    const data = (await apiFetchAuth(`/api/v1/feed/doctor/${encodeURIComponent(id)}/posts`)) as any;
    const posts = Array.isArray(data?.posts) ? data.posts : Array.isArray(data) ? data : [];
    return posts as FeedPost[];
  },
};
