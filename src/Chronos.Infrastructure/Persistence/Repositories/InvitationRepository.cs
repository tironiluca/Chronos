using Chronos.Application.Users;
using Chronos.Domain.Users;
using Microsoft.EntityFrameworkCore;

namespace Chronos.Infrastructure.Persistence.Repositories;

public class InvitationRepository : IInvitationRepository
{
    private readonly ChronosDbContext _context;

    public InvitationRepository(ChronosDbContext context)
    {
        _context = context;
    }

    public Task<Invitation?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default) =>
        _context.Invitations.FirstOrDefaultAsync(i => i.Id == id, cancellationToken);

    public Task<Invitation?> GetByTokenHashAsync(string tokenHash, CancellationToken cancellationToken = default) =>
        _context.Invitations.FirstOrDefaultAsync(i => i.TokenHash == tokenHash, cancellationToken);

    public async Task<IReadOnlyList<Invitation>> GetByOrganizationAsync(Guid organizationId, CancellationToken cancellationToken = default) =>
        await _context.Invitations
            .Where(i => i.OrganizationId == organizationId)
            .ToListAsync(cancellationToken);

    public async Task AddAsync(Invitation invitation, CancellationToken cancellationToken = default) =>
        await _context.Invitations.AddAsync(invitation, cancellationToken);

    public void Remove(Invitation invitation) => _context.Invitations.Remove(invitation);

    public Task SaveChangesAsync(CancellationToken cancellationToken = default) =>
        _context.SaveChangesAsync(cancellationToken);
}
