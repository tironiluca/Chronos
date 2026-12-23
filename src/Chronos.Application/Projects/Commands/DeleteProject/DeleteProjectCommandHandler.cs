using Chronos.Application.Common;
using Chronos.Application.Kanban;
using MediatR;

namespace Chronos.Application.Projects.Commands.DeleteProject;

public class DeleteProjectCommandHandler : IRequestHandler<DeleteProjectCommand, Result>
{
    private readonly IProjectRepository _projectRepository;
    private readonly IBoardRepository _boardRepository;

    public DeleteProjectCommandHandler(IProjectRepository projectRepository, IBoardRepository boardRepository)
    {
        _projectRepository = projectRepository;
        _boardRepository = boardRepository;
    }

    public async Task<Result> Handle(DeleteProjectCommand request, CancellationToken cancellationToken)
    {
        var project = await _projectRepository.GetByIdAsync(request.ProjectId, cancellationToken);

        if (project is null || project.OrganizationId != request.CallerOrganizationId)
            return Result.Failure($"Project '{request.ProjectId}' was not found.");

        var taskIds = project.Tasks.Select(t => t.Id).ToList();
        foreach (var board in await _boardRepository.GetByLinkedProjectAsync(request.CallerOrganizationId, project.Id, taskIds, cancellationToken))
            board.UnlinkProject(project.Id, taskIds);

        // One save for the project and the boards, as in DeleteGanttTaskCommandHandler.
        _projectRepository.Remove(project);
        await _projectRepository.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
