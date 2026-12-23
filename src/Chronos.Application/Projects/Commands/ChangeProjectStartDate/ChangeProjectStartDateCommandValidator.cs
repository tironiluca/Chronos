using FluentValidation;

namespace Chronos.Application.Projects.Commands.ChangeProjectStartDate;

public class ChangeProjectStartDateCommandValidator : AbstractValidator<ChangeProjectStartDateCommand>
{
    public ChangeProjectStartDateCommandValidator()
    {
        RuleFor(x => x.CallerOrganizationId).NotEmpty();
        RuleFor(x => x.ProjectId).NotEmpty();
        RuleFor(x => x.StartDate).NotEmpty();
    }
}
