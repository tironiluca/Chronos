using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Kanban.Commands.RenameKanbanCard;

public class RenameKanbanCardCommandHandler : IRequestHandler<RenameKanbanCardCommand, Result>
{
    private readonly IBoardRepository _boardRepository;

    public RenameKanbanCardCommandHandler(IBoardRepository boardRepository)
    {
        _boardRepository = boardRepository;
    }

    public async Task<Result> Handle(RenameKanbanCardCommand request, CancellationToken cancellationToken)
    {
        var board = await _boardRepository.GetByIdAsync(request.BoardId, cancellationToken);

        if (board is null || board.OrganizationId != request.CallerOrganizationId)
            return Result.Failure($"Board '{request.BoardId}' was not found.");

        var column = board.Columns.FirstOrDefault(c => c.Id == request.ColumnId);
        if (column is null)
            return Result.Failure($"Column '{request.ColumnId}' was not found.");

        var card = column.Cards.FirstOrDefault(c => c.Id == request.CardId);
        if (card is null)
            return Result.Failure($"Card '{request.CardId}' was not found.");

        card.Rename(request.Title);
        await _boardRepository.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
