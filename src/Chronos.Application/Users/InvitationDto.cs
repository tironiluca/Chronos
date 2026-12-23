namespace Chronos.Application.Users;

public record InvitationDto(Guid Id, string Email, string Role, DateTime ExpiresAtUtc);

// The only time the token leaves the server; it can't be read back later.
public record CreatedInvitationDto(Guid Id, string Token, DateTime ExpiresAtUtc);

// What the holder of a link sees before joining.
public record InvitationPreviewDto(string OrganizationName, string Email);
