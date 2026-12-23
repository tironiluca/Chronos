using FluentValidation;

namespace Chronos.Application.Kanban.Commands.RenameKanbanColumn;

public class RenameKanbanColumnCommandValidator : AbstractValidator<RenameKanbanColumnCommand>
{
    public RenameKanbanColumnCommandValidator()
    {
        RuleFor(x => x.CallerOrganizationId).NotEmpty();
        RuleFor(x => x.BoardId).NotEmpty();
        RuleFor(x => x.ColumnId).NotEmpty();
        RuleFor(x => x.Name).NotEmpty().MaximumLength(200);
    }
}
