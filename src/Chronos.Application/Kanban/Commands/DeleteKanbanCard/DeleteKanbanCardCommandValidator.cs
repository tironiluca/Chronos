using FluentValidation;

namespace Chronos.Application.Kanban.Commands.DeleteKanbanCard;

public class DeleteKanbanCardCommandValidator : AbstractValidator<DeleteKanbanCardCommand>
{
    public DeleteKanbanCardCommandValidator()
    {
        RuleFor(x => x.CallerOrganizationId).NotEmpty();
        RuleFor(x => x.BoardId).NotEmpty();
        RuleFor(x => x.ColumnId).NotEmpty();
        RuleFor(x => x.CardId).NotEmpty();
    }
}
