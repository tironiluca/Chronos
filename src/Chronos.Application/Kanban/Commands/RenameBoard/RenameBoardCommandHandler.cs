using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Kanban.Commands.RenameBoard;

public class RenameBoardCommandHandler : IRequestHandler<RenameBoardCommand, Result>
{
    private readonly IBoardRepository _boardRepository;

    public RenameBoardCommandHandler(IBoardRepository boardRepository)
    {
        _boardRepository = boardRepository;
    }

    public async Task<Result> Handle(RenameBoardCommand request, CancellationToken cancellationToken)
    {
        var board = await _boardRepository.GetByIdAsync(request.BoardId, cancellationToken);

        if (board is null || board.OrganizationId != request.CallerOrganizationId)
            return Result.Failure($"Board '{request.BoardId}' was not found.");

        board.Rename(request.Name);
        await _boardRepository.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
