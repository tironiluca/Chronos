using Chronos.Application.Common;
using Chronos.Application.Kanban;
using MediatR;

namespace Chronos.Application.Projects.Commands.DeleteGanttTask;

public class DeleteGanttTaskCommandHandler : IRequestHandler<DeleteGanttTaskCommand, Result>
{
    private readonly IProjectRepository _projectRepository;
    private readonly IBoardRepository _boardRepository;

    public DeleteGanttTaskCommandHandler(IProjectRepository projectRepository, IBoardRepository boardRepository)
    {
        _projectRepository = projectRepository;
        _boardRepository = boardRepository;
    }

    public async Task<Result> Handle(DeleteGanttTaskCommand request, CancellationToken cancellationToken)
    {
        var project = await _projectRepository.GetByIdAsync(request.ProjectId, cancellationToken);

        if (project is null || project.OrganizationId != request.CallerOrganizationId)
            return Result.Failure($"Project '{request.ProjectId}' was not found.");

        try
        {
            project.RemoveTask(request.TaskId);
        }
        catch (InvalidOperationException ex)
        {
            return Result.Failure(ex.Message);
        }

        foreach (var board in await _boardRepository.GetByLinkedTaskAsync(request.CallerOrganizationId, request.TaskId, cancellationToken))
            board.UnlinkTask(request.TaskId);

        // One save for the project and the boards: the repositories share the request's unit of work.
        await _projectRepository.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
