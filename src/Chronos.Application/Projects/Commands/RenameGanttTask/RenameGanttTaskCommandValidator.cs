using FluentValidation;

namespace Chronos.Application.Projects.Commands.RenameGanttTask;

public class RenameGanttTaskCommandValidator : AbstractValidator<RenameGanttTaskCommand>
{
    public RenameGanttTaskCommandValidator()
    {
        RuleFor(x => x.CallerOrganizationId).NotEmpty();
        RuleFor(x => x.ProjectId).NotEmpty();
        RuleFor(x => x.TaskId).NotEmpty();
        RuleFor(x => x.Name).NotEmpty().MaximumLength(200);
    }
}
