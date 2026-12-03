export const GUEST_ACTION_LIMIT = 5;

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  provider: 'local' | 'google';
  signedIn: boolean;
  signedInAt: string;
}

export type AuthDrawerMode = 'signin' | 'signup';

export type PendingGuestAction =
  | { type: 'search'; query: string }
  | { type: 'sample' }
  | { type: 'files'; files: File[]; source: 'file' | 'folder' };
