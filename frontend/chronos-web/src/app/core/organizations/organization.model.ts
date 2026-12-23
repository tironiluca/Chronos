export interface RegisterOrganizationPayload {
  name: string;
  code: string;
  // The first Admin, created with it.
  email: string;
  displayName: string;
  password: string;
}
