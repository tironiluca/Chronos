using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Users.Commands.RevokeInvitation;

public record RevokeInvitationCommand(Guid CallerOrganizationId, Guid InvitationId) : IRequest<Result>;
