using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Projects.Commands.ChangeProjectStartDate;

public class ChangeProjectStartDateCommandHandler : IRequestHandler<ChangeProjectStartDateCommand, Result>
{
    private readonly IProjectRepository _projectRepository;

    public ChangeProjectStartDateCommandHandler(IProjectRepository projectRepository)
    {
        _projectRepository = projectRepository;
    }

    public async Task<Result> Handle(ChangeProjectStartDateCommand request, CancellationToken cancellationToken)
    {
        var project = await _projectRepository.GetByIdAsync(request.ProjectId, cancellationToken);

        if (project is null || project.OrganizationId != request.CallerOrganizationId)
            return Result.Failure($"Project '{request.ProjectId}' was not found.");

        try
        {
            project.ChangeStartDate(request.StartDate);
        }
        catch (InvalidOperationException ex)
        {
            return Result.Failure(ex.Message);
        }

        await _projectRepository.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
