using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Projects.Commands.ReopenProject;

public class ReopenProjectCommandHandler : IRequestHandler<ReopenProjectCommand, Result>
{
    private readonly IProjectRepository _projectRepository;

    public ReopenProjectCommandHandler(IProjectRepository projectRepository)
    {
        _projectRepository = projectRepository;
    }

    public async Task<Result> Handle(ReopenProjectCommand request, CancellationToken cancellationToken)
    {
        var project = await _projectRepository.GetByIdAsync(request.ProjectId, cancellationToken);

        if (project is null || project.OrganizationId != request.CallerOrganizationId)
            return Result.Failure($"Project '{request.ProjectId}' was not found.");

        try
        {
            project.Reopen();
        }
        catch (InvalidOperationException ex)
        {
            return Result.Failure(ex.Message);
        }

        await _projectRepository.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
