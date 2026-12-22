using Chronos.Application.Common;
using Chronos.Domain.Projects;
using MediatR;

namespace Chronos.Application.Projects.Commands.CreateProject;

public class CreateProjectCommandHandler : IRequestHandler<CreateProjectCommand, Result<Guid>>
{
    private readonly IProjectRepository _projectRepository;

    public CreateProjectCommandHandler(IProjectRepository projectRepository)
    {
        _projectRepository = projectRepository;
    }

    public async Task<Result<Guid>> Handle(CreateProjectCommand request, CancellationToken cancellationToken)
    {
        var code = request.Code.Trim().ToUpperInvariant();
        var existing = await _projectRepository.GetByCodeAsync(request.OrganizationId, code, cancellationToken);
        if (existing is not null)
            return Result.Failure<Guid>($"Project code '{code}' is already registered for this organization.");

        var project = new Project(request.OrganizationId, request.Name, code, request.StartDate);

        await _projectRepository.AddAsync(project, cancellationToken);
        await _projectRepository.SaveChangesAsync(cancellationToken);

        return Result.Success(project.Id);
    }
}
