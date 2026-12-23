using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Users.Commands.ChangePassword;

// SessionToken is the caller's own session, the one that goes on.
public record ChangePasswordCommand(Guid UserId, string CurrentPassword, string NewPassword, string? SessionToken = null) : IRequest<Result>;
