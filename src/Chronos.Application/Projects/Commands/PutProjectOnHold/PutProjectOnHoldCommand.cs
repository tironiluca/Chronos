using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Projects.Commands.PutProjectOnHold;

public record PutProjectOnHoldCommand(Guid CallerOrganizationId, Guid ProjectId) : IRequest<Result>;
