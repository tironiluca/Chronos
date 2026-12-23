using Chronos.Domain.Common;

namespace Chronos.Domain.Users;

// One signed-in browser. It outlives the short access tokens that are renewed from it, and deleting
// it is what signs that browser out.
public class UserSession : Entity
{
    // Counted from the last use.
    public static readonly TimeSpan Lifetime = TimeSpan.FromDays(14);

    public Guid UserId { get; private set; }

    // Only a hash: whoever can read the table still can't continue a session with what they find.
    public string TokenHash { get; private set; } = default!;
    public DateTime ExpiresAtUtc { get; private set; }

    private UserSession() { } // EF Core

    public UserSession(Guid userId, string tokenHash, DateTime nowUtc)
    {
        if (userId == Guid.Empty)
            throw new ArgumentException("User id is required.", nameof(userId));
        if (string.IsNullOrWhiteSpace(tokenHash))
            throw new ArgumentException("Token hash is required.", nameof(tokenHash));

        UserId = userId;
        TokenHash = tokenHash;
        ExpiresAtUtc = nowUtc + Lifetime;
    }

    public bool IsExpired(DateTime nowUtc) => nowUtc >= ExpiresAtUtc;

    // At most once a day, so that renewing a token every few minutes doesn't write to the database.
    public void Extend(DateTime nowUtc)
    {
        if (ExpiresAtUtc - nowUtc < Lifetime - TimeSpan.FromDays(1))
            ExpiresAtUtc = nowUtc + Lifetime;
    }
}
