using Chronos.Application.Common;
using Chronos.Domain.Users;
using MediatR;

namespace Chronos.Application.Users.Commands.InviteUser;

public record InviteUserCommand(Guid CallerOrganizationId, string Email, UserRole Role) : IRequest<Result<CreatedInvitationDto>>;
