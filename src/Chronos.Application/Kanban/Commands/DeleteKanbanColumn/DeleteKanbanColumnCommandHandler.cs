using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Kanban.Commands.DeleteKanbanColumn;

public class DeleteKanbanColumnCommandHandler : IRequestHandler<DeleteKanbanColumnCommand, Result>
{
    private readonly IBoardRepository _boardRepository;

    public DeleteKanbanColumnCommandHandler(IBoardRepository boardRepository)
    {
        _boardRepository = boardRepository;
    }

    public async Task<Result> Handle(DeleteKanbanColumnCommand request, CancellationToken cancellationToken)
    {
        var board = await _boardRepository.GetByIdAsync(request.BoardId, cancellationToken);

        if (board is null || board.OrganizationId != request.CallerOrganizationId)
            return Result.Failure($"Board '{request.BoardId}' was not found.");

        try
        {
            board.RemoveColumn(request.ColumnId);
        }
        catch (InvalidOperationException ex)
        {
            return Result.Failure(ex.Message);
        }

        await _boardRepository.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
