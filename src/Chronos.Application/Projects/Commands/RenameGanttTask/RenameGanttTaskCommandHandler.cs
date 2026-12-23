using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Projects.Commands.RenameGanttTask;

public class RenameGanttTaskCommandHandler : IRequestHandler<RenameGanttTaskCommand, Result>
{
    private readonly IProjectRepository _projectRepository;

    public RenameGanttTaskCommandHandler(IProjectRepository projectRepository)
    {
        _projectRepository = projectRepository;
    }

    public async Task<Result> Handle(RenameGanttTaskCommand request, CancellationToken cancellationToken)
    {
        var project = await _projectRepository.GetByIdAsync(request.ProjectId, cancellationToken);

        if (project is null || project.OrganizationId != request.CallerOrganizationId)
            return Result.Failure($"Project '{request.ProjectId}' was not found.");

        var task = project.Tasks.FirstOrDefault(t => t.Id == request.TaskId);
        if (task is null)
            return Result.Failure($"Task '{request.TaskId}' was not found.");

        task.Rename(request.Name);
        await _projectRepository.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
