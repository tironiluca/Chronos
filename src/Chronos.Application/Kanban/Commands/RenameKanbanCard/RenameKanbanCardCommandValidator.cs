using FluentValidation;

namespace Chronos.Application.Kanban.Commands.RenameKanbanCard;

public class RenameKanbanCardCommandValidator : AbstractValidator<RenameKanbanCardCommand>
{
    public RenameKanbanCardCommandValidator()
    {
        RuleFor(x => x.CallerOrganizationId).NotEmpty();
        RuleFor(x => x.BoardId).NotEmpty();
        RuleFor(x => x.ColumnId).NotEmpty();
        RuleFor(x => x.CardId).NotEmpty();
        RuleFor(x => x.Title).NotEmpty().MaximumLength(200);
    }
}
