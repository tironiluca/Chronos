using FluentValidation;

namespace Chronos.Application.Projects.Commands.PutProjectOnHold;

public class PutProjectOnHoldCommandValidator : AbstractValidator<PutProjectOnHoldCommand>
{
    public PutProjectOnHoldCommandValidator()
    {
        RuleFor(x => x.CallerOrganizationId).NotEmpty();
        RuleFor(x => x.ProjectId).NotEmpty();
    }
}
