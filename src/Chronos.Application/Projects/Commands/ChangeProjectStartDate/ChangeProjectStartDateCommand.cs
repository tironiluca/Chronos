using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Projects.Commands.ChangeProjectStartDate;

public record ChangeProjectStartDateCommand(Guid CallerOrganizationId, Guid ProjectId, DateOnly StartDate) : IRequest<Result>;
