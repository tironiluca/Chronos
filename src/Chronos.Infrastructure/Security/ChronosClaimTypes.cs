namespace Chronos.Infrastructure.Security;

public static class ChronosClaimTypes
{
    public const string OrganizationId = "org";

    // Only in a group Admin's token.
    public const string GroupAdmin = "group_admin";
}
