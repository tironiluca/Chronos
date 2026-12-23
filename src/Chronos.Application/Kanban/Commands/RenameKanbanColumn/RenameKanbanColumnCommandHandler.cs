using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Kanban.Commands.RenameKanbanColumn;

public class RenameKanbanColumnCommandHandler : IRequestHandler<RenameKanbanColumnCommand, Result>
{
    private readonly IBoardRepository _boardRepository;

    public RenameKanbanColumnCommandHandler(IBoardRepository boardRepository)
    {
        _boardRepository = boardRepository;
    }

    public async Task<Result> Handle(RenameKanbanColumnCommand request, CancellationToken cancellationToken)
    {
        var board = await _boardRepository.GetByIdAsync(request.BoardId, cancellationToken);

        if (board is null || board.OrganizationId != request.CallerOrganizationId)
            return Result.Failure($"Board '{request.BoardId}' was not found.");

        var column = board.Columns.FirstOrDefault(c => c.Id == request.ColumnId);
        if (column is null)
            return Result.Failure($"Column '{request.ColumnId}' was not found.");

        column.Rename(request.Name);
        await _boardRepository.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
