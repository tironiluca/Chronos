using Chronos.Domain.Users;

namespace Chronos.Application.Users;

public interface IUserSessionRepository
{
    Task<UserSession?> GetByTokenHashAsync(string tokenHash, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<UserSession>> GetByUserAsync(Guid userId, CancellationToken cancellationToken = default);
    Task AddAsync(UserSession session, CancellationToken cancellationToken = default);
    void Remove(UserSession session);
    Task SaveChangesAsync(CancellationToken cancellationToken = default);

    // These two run at once, without SaveChangesAsync, and are fine with rows that are already gone:
    // two tabs may well log out together.
    Task DeleteAsync(string tokenHash, CancellationToken cancellationToken = default);
    Task DeleteExpiredAsync(DateTime nowUtc, CancellationToken cancellationToken = default);
}
