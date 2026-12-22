using System.Security.Claims;
using Chronos.Domain.Users;
using Chronos.Infrastructure.Security;

namespace Chronos.Api.Security;

public static class ClaimsPrincipalExtensions
{
    public static Guid GetUserId(this ClaimsPrincipal principal) =>
        Guid.Parse(principal.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? throw new InvalidOperationException("Missing NameIdentifier claim."));

    public static Guid GetOrganizationId(this ClaimsPrincipal principal) =>
        Guid.Parse(principal.FindFirstValue(ChronosClaimTypes.OrganizationId)
            ?? throw new InvalidOperationException("Missing organization claim."));

    public static bool IsAdmin(this ClaimsPrincipal principal) =>
        principal.IsInRole(nameof(UserRole.Admin));

    // Same roles as the ApproverOrAdmin policy (see Program.cs).
    public static bool IsApproverOrAdmin(this ClaimsPrincipal principal) =>
        principal.IsInRole(nameof(UserRole.Approver)) || principal.IsAdmin();

    public static UserRole GetRole(this ClaimsPrincipal principal) =>
        Enum.Parse<UserRole>(principal.FindFirstValue(ClaimTypes.Role)
            ?? throw new InvalidOperationException("Missing role claim."));
}
