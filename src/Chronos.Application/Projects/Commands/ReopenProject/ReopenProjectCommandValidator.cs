using FluentValidation;

namespace Chronos.Application.Projects.Commands.ReopenProject;

public class ReopenProjectCommandValidator : AbstractValidator<ReopenProjectCommand>
{
    public ReopenProjectCommandValidator()
    {
        RuleFor(x => x.CallerOrganizationId).NotEmpty();
        RuleFor(x => x.ProjectId).NotEmpty();
    }
}
