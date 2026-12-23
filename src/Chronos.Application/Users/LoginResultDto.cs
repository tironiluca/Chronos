using Chronos.Application.Common;
using Chronos.Domain.Users;

namespace Chronos.Application.Users;

public record LoginResultDto(
    Guid UserId,
    Guid OrganizationId,
    string Email,
    string DisplayName,
    string Role,
    bool IsGroupAdmin,
    string Token,
    DateTime ExpiresAtUtc)
{
    public static LoginResultDto For(User user, AuthTokenDto token) => new(
        user.Id, user.OrganizationId, user.Email, user.DisplayName, user.Role.ToString(), user.IsGroupAdmin, token.Token, token.ExpiresAtUtc);
}
