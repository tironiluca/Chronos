import { UserRole } from '../auth/auth.model';

export interface InviteUserPayload {
  email: string;
  role: UserRole;
}

export interface InvitationDto {
  id: string;
  email: string;
  role: UserRole;
  expiresAtUtc: string;
}

// The token is only ever in this answer: the server keeps a hash of it.
export interface CreatedInvitationDto {
  id: string;
  token: string;
  expiresAtUtc: string;
}
