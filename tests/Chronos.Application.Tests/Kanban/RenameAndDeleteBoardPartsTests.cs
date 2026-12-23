using Chronos.Application.Common;
using Chronos.Application.Kanban;
using Chronos.Application.Kanban.Commands.DeleteBoard;
using Chronos.Application.Kanban.Commands.DeleteKanbanCard;
using Chronos.Application.Kanban.Commands.DeleteKanbanColumn;
using Chronos.Application.Kanban.Commands.RenameBoard;
using Chronos.Application.Kanban.Commands.RenameKanbanCard;
using Chronos.Application.Kanban.Commands.RenameKanbanColumn;
using Chronos.Domain.Kanban;
using FluentAssertions;
using NSubstitute;
using Xunit;

namespace Chronos.Application.Tests.Kanban;

public class RenameAndDeleteBoardPartsTests
{
    private readonly Guid _organizationId = Guid.NewGuid();
    private readonly IBoardRepository _boardRepository = Substitute.For<IBoardRepository>();
    private readonly Board _board;
    private readonly KanbanColumn _column;
    private readonly KanbanCard _card;

    public RenameAndDeleteBoardPartsTests()
    {
        _board = new Board(_organizationId, "Lien 3");
        _column = _board.AddColumn("Too Do", 0);
        _card = _column.AddCard("Instal PLC");
        _boardRepository.GetByIdAsync(_board.Id, Arg.Any<CancellationToken>()).Returns(_board);
    }

    private Task<Result> RenameBoard(Guid organizationId, Guid boardId) =>
        new RenameBoardCommandHandler(_boardRepository).Handle(new RenameBoardCommand(organizationId, boardId, "Line 3"), CancellationToken.None);

    private Task<Result> DeleteBoard(Guid organizationId, Guid boardId) =>
        new DeleteBoardCommandHandler(_boardRepository).Handle(new DeleteBoardCommand(organizationId, boardId), CancellationToken.None);

    private Task<Result> RenameColumn(Guid organizationId, Guid columnId) =>
        new RenameKanbanColumnCommandHandler(_boardRepository).Handle(new RenameKanbanColumnCommand(organizationId, _board.Id, columnId, "To Do"), CancellationToken.None);

    private Task<Result> DeleteColumn(Guid organizationId, Guid columnId) =>
        new DeleteKanbanColumnCommandHandler(_boardRepository).Handle(new DeleteKanbanColumnCommand(organizationId, _board.Id, columnId), CancellationToken.None);

    private Task<Result> RenameCard(Guid organizationId, Guid columnId, Guid cardId) =>
        new RenameKanbanCardCommandHandler(_boardRepository).Handle(new RenameKanbanCardCommand(organizationId, _board.Id, columnId, cardId, "Install PLC"), CancellationToken.None);

    private Task<Result> DeleteCard(Guid organizationId, Guid columnId, Guid cardId) =>
        new DeleteKanbanCardCommandHandler(_boardRepository).Handle(new DeleteKanbanCardCommand(organizationId, _board.Id, columnId, cardId), CancellationToken.None);

    [Fact]
    public async Task Rename_ChangesBoardColumnAndCard_AndSavesEach()
    {
        (await RenameBoard(_organizationId, _board.Id)).IsSuccess.Should().BeTrue();
        (await RenameColumn(_organizationId, _column.Id)).IsSuccess.Should().BeTrue();
        (await RenameCard(_organizationId, _column.Id, _card.Id)).IsSuccess.Should().BeTrue();

        (_board.Name, _column.Name, _card.Title).Should().Be(("Line 3", "To Do", "Install PLC"));
        await _boardRepository.Received(3).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task DeleteColumn_IsRefusedWhileItHasCards()
    {
        var refused = await DeleteColumn(_organizationId, _column.Id);

        refused.Error.Should().Be("Column 'Too Do' still has cards. Move or delete them first.");
        await _boardRepository.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());

        (await DeleteCard(_organizationId, _column.Id, _card.Id)).IsSuccess.Should().BeTrue();
        (await DeleteColumn(_organizationId, _column.Id)).IsSuccess.Should().BeTrue();

        _board.Columns.Should().BeEmpty();
        await _boardRepository.Received(2).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task DeleteBoard_RemovesItWithItsCards()
    {
        (await DeleteBoard(_organizationId, _board.Id)).IsSuccess.Should().BeTrue();

        _boardRepository.Received(1).Remove(_board);
        await _boardRepository.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task AnotherOrganizationsBoard_IsNotFound_LikeAMissingOne()
    {
        var intruder = Guid.NewGuid();
        var missing = Guid.NewGuid();

        var results = new[]
        {
            await RenameBoard(intruder, _board.Id),
            await DeleteBoard(intruder, _board.Id),
            await RenameColumn(intruder, _column.Id),
            await DeleteColumn(intruder, _column.Id),
            await RenameCard(intruder, _column.Id, _card.Id),
            await DeleteCard(intruder, _column.Id, _card.Id)
        };

        results.Should().OnlyContain(r => r.Error == $"Board '{_board.Id}' was not found.");
        (await RenameBoard(_organizationId, missing)).Error.Should().Be($"Board '{missing}' was not found.");
        (_board.Name, _column.Name, _card.Title).Should().Be(("Lien 3", "Too Do", "Instal PLC"));
        _boardRepository.DidNotReceive().Remove(Arg.Any<Board>());
        await _boardRepository.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task UnknownColumnOrCard_IsNotFound()
    {
        var missing = Guid.NewGuid();

        (await RenameColumn(_organizationId, missing)).Error.Should().Be($"Column '{missing}' was not found.");
        (await DeleteColumn(_organizationId, missing)).Error.Should().Be($"Column '{missing}' was not found.");
        (await RenameCard(_organizationId, missing, _card.Id)).Error.Should().Be($"Column '{missing}' was not found.");
        (await DeleteCard(_organizationId, missing, _card.Id)).Error.Should().Be($"Column '{missing}' was not found.");
        (await RenameCard(_organizationId, _column.Id, missing)).Error.Should().Be($"Card '{missing}' was not found.");
        (await DeleteCard(_organizationId, _column.Id, missing)).Error.Should().Be($"Card '{missing}' was not found.");
        await _boardRepository.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());
    }
}
