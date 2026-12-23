using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Projects.Commands.RenameProject;

public class RenameProjectCommandHandler : IRequestHandler<RenameProjectCommand, Result>
{
    private readonly IProjectRepository _projectRepository;

    public RenameProjectCommandHandler(IProjectRepository projectRepository)
    {
        _projectRepository = projectRepository;
    }

    public async Task<Result> Handle(RenameProjectCommand request, CancellationToken cancellationToken)
    {
        var project = await _projectRepository.GetByIdAsync(request.ProjectId, cancellationToken);

        if (project is null || project.OrganizationId != request.CallerOrganizationId)
            return Result.Failure($"Project '{request.ProjectId}' was not found.");

        var code = request.Code.Trim().ToUpperInvariant();
        var withCode = await _projectRepository.GetByCodeAsync(request.CallerOrganizationId, code, cancellationToken);
        if (withCode is not null && withCode.Id != project.Id)
            return Result.Failure($"Project code '{code}' is already registered for this organization.");

        project.Rename(request.Name, code);
        await _projectRepository.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
