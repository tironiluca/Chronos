using FluentValidation;

namespace Chronos.Application.Projects.Commands.ActivateProject;

public class ActivateProjectCommandValidator : AbstractValidator<ActivateProjectCommand>
{
    public ActivateProjectCommandValidator()
    {
        RuleFor(x => x.CallerOrganizationId).NotEmpty();
        RuleFor(x => x.ProjectId).NotEmpty();
    }
}
