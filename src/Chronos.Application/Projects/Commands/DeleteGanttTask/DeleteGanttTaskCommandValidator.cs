using FluentValidation;

namespace Chronos.Application.Projects.Commands.DeleteGanttTask;

public class DeleteGanttTaskCommandValidator : AbstractValidator<DeleteGanttTaskCommand>
{
    public DeleteGanttTaskCommandValidator()
    {
        RuleFor(x => x.CallerOrganizationId).NotEmpty();
        RuleFor(x => x.ProjectId).NotEmpty();
        RuleFor(x => x.TaskId).NotEmpty();
    }
}
