export interface LoginPayload {
  email: string;
  password: string;
}

// What an invitation link is for, shown before joining.
export interface InvitationPreview {
  organizationName: string;
  email: string;
}

export interface RegisterPayload {
  invitationToken: string;
  displayName: string;
  password: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export type UserRole = 'Employee' | 'Approver' | 'Admin';

export interface LoginResult {
  userId: string;
  organizationId: string;
  email: string;
  displayName: string;
  role: UserRole;
  // Sees leave in every company, whatever the role in their own.
  isGroupAdmin: boolean;
  token: string;
  expiresAtUtc: string;
}
