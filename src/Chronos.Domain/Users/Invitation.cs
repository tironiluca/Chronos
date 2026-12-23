using Chronos.Domain.Common;

namespace Chronos.Domain.Users;

// An Admin's open offer to one person to join the organization, with the role they will get. It is
// deleted when it's used or withdrawn, so every row is an offer that still stands or has expired.
public class Invitation : Entity
{
    public static readonly TimeSpan Lifetime = TimeSpan.FromDays(7);

    public Guid OrganizationId { get; private set; }
    public string Email { get; private set; } = default!;
    public UserRole Role { get; private set; }

    // Only a hash: whoever can read the table still can't join with what they find there.
    public string TokenHash { get; private set; } = default!;
    public DateTime ExpiresAtUtc { get; private set; }

    private Invitation() { } // EF Core

    public Invitation(Guid organizationId, string email, UserRole role, string tokenHash, DateTime expiresAtUtc)
    {
        if (organizationId == Guid.Empty)
            throw new ArgumentException("Organization id is required.", nameof(organizationId));
        if (string.IsNullOrWhiteSpace(email))
            throw new ArgumentException("Email is required.", nameof(email));
        if (string.IsNullOrWhiteSpace(tokenHash))
            throw new ArgumentException("Token hash is required.", nameof(tokenHash));

        OrganizationId = organizationId;
        Email = email.Trim().ToLowerInvariant();
        Role = role;
        TokenHash = tokenHash;
        ExpiresAtUtc = expiresAtUtc;
    }

    public bool IsExpired(DateTime nowUtc) => nowUtc >= ExpiresAtUtc;
}
