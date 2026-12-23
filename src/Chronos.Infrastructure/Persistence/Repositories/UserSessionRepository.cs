using Chronos.Application.Users;
using Chronos.Domain.Users;
using Microsoft.EntityFrameworkCore;

namespace Chronos.Infrastructure.Persistence.Repositories;

public class UserSessionRepository : IUserSessionRepository
{
    private readonly ChronosDbContext _context;

    public UserSessionRepository(ChronosDbContext context)
    {
        _context = context;
    }

    public Task<UserSession?> GetByTokenHashAsync(string tokenHash, CancellationToken cancellationToken = default) =>
        _context.UserSessions.FirstOrDefaultAsync(s => s.TokenHash == tokenHash, cancellationToken);

    public async Task<IReadOnlyList<UserSession>> GetByUserAsync(Guid userId, CancellationToken cancellationToken = default) =>
        await _context.UserSessions
            .Where(s => s.UserId == userId)
            .ToListAsync(cancellationToken);

    public async Task AddAsync(UserSession session, CancellationToken cancellationToken = default) =>
        await _context.UserSessions.AddAsync(session, cancellationToken);

    public void Remove(UserSession session) => _context.UserSessions.Remove(session);

    public Task SaveChangesAsync(CancellationToken cancellationToken = default) =>
        _context.SaveChangesAsync(cancellationToken);

    public Task DeleteAsync(string tokenHash, CancellationToken cancellationToken = default) =>
        _context.UserSessions.Where(s => s.TokenHash == tokenHash).ExecuteDeleteAsync(cancellationToken);

    public Task DeleteExpiredAsync(DateTime nowUtc, CancellationToken cancellationToken = default) =>
        _context.UserSessions.Where(s => s.ExpiresAtUtc <= nowUtc).ExecuteDeleteAsync(cancellationToken);
}
