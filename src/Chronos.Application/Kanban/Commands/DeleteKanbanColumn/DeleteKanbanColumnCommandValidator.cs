using FluentValidation;

namespace Chronos.Application.Kanban.Commands.DeleteKanbanColumn;

public class DeleteKanbanColumnCommandValidator : AbstractValidator<DeleteKanbanColumnCommand>
{
    public DeleteKanbanColumnCommandValidator()
    {
        RuleFor(x => x.CallerOrganizationId).NotEmpty();
        RuleFor(x => x.BoardId).NotEmpty();
        RuleFor(x => x.ColumnId).NotEmpty();
    }
}
