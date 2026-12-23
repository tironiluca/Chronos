using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Users.Queries.GetInvitations;

public record GetInvitationsQuery(Guid CallerOrganizationId) : IRequest<Result<IReadOnlyList<InvitationDto>>>;
