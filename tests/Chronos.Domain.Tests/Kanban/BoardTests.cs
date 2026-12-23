using Chronos.Domain.Kanban;
using FluentAssertions;
using Xunit;

namespace Chronos.Domain.Tests.Kanban;

public class BoardTests
{
    [Fact]
    public void Constructor_DefaultsProjectIdToNull()
    {
        var board = new Board(Guid.NewGuid(), "Line 3 Kanban");

        board.ProjectId.Should().BeNull();
    }

    [Fact]
    public void Constructor_WithEmptyOrganizationId_Throws()
    {
        var act = () => new Board(Guid.Empty, "Line 3 Kanban");

        act.Should().Throw<ArgumentException>();
    }

    [Fact]
    public void Constructor_WithBlankName_Throws()
    {
        var act = () => new Board(Guid.NewGuid(), "   ");

        act.Should().Throw<ArgumentException>();
    }

    [Fact]
    public void AddColumn_AddsColumnToBoard()
    {
        var board = new Board(Guid.NewGuid(), "Line 3 Kanban");

        var column = board.AddColumn("To Do", 0);

        board.Columns.Should().ContainSingle().Which.Should().BeSameAs(column);
    }

    [Fact]
    public void MoveCard_MovesCardToTargetColumnAndUpdatesColumnId()
    {
        var board = new Board(Guid.NewGuid(), "Line 3 Kanban");
        var todo = board.AddColumn("To Do", 0);
        var done = board.AddColumn("Done", 1);
        var card = todo.AddCard("Install PLC");

        var moved = board.MoveCard(card.Id, todo.Id, done.Id);

        moved.Should().BeSameAs(card);
        todo.Cards.Should().BeEmpty();
        done.Cards.Should().ContainSingle().Which.Should().BeSameAs(card);
        card.ColumnId.Should().Be(done.Id);
    }

    private static (Board Board, KanbanColumn Todo, KanbanColumn Done, KanbanCard[] Cards) BoardWithThreeCards()
    {
        var board = new Board(Guid.NewGuid(), "Line 3 Kanban");
        var todo = board.AddColumn("To Do", 0);
        var cards = new[] { "A", "B", "C" }.Select(title => todo.AddCard(title)).ToArray();
        return (board, todo, board.AddColumn("Done", 1), cards);
    }

    private static string Titles(KanbanColumn column) => string.Concat(column.CardsInOrder().Select(c => c.Title));

    [Theory]
    [InlineData(0, null, "BCA")]
    [InlineData(0, 2, "BAC")]
    [InlineData(2, 0, "CAB")]
    [InlineData(1, 2, "ABC")] // where it already is
    [InlineData(2, null, "ABC")]
    public void MoveCard_WithinItsColumn_PutsItAboveTheOther_OrAtTheBottom(int moved, int? before, string expected)
    {
        var (board, todo, _, cards) = BoardWithThreeCards();

        board.MoveCard(cards[moved].Id, todo.Id, todo.Id, before is { } i ? cards[i].Id : null);

        Titles(todo).Should().Be(expected);
        todo.Cards.Should().HaveCount(3);
    }

    [Fact]
    public void MoveCard_ToAnotherColumn_GoesAboveTheOther_OrToTheBottom()
    {
        var (board, todo, done, cards) = BoardWithThreeCards();

        board.MoveCard(cards[0].Id, todo.Id, done.Id);
        board.MoveCard(cards[1].Id, todo.Id, done.Id);
        board.MoveCard(cards[2].Id, todo.Id, done.Id, cards[1].Id);

        Titles(done).Should().Be("ACB");
        todo.Cards.Should().BeEmpty();
    }

    [Fact]
    public void MoveCard_AboveACardThatIsNotThere_ThrowsAndChangesNothing()
    {
        var (board, todo, done, cards) = BoardWithThreeCards();
        var elsewhere = done.AddCard("D");

        board.Invoking(b => b.MoveCard(cards[0].Id, todo.Id, todo.Id, elsewhere.Id)).Should().Throw<InvalidOperationException>().WithMessage($"Card '{elsewhere.Id}' was not found.");
        board.Invoking(b => b.MoveCard(cards[0].Id, todo.Id, done.Id, cards[1].Id)).Should().Throw<InvalidOperationException>();
        board.Invoking(b => b.MoveCard(cards[0].Id, todo.Id, todo.Id, cards[0].Id)).Should().Throw<InvalidOperationException>();

        (Titles(todo), Titles(done)).Should().Be(("ABC", "D"));
    }

    [Fact]
    public void AddCard_AfterOneWasDeleted_StillGoesToTheBottom()
    {
        var (_, todo, _, cards) = BoardWithThreeCards();
        todo.RemoveCard(cards[0].Id);

        todo.AddCard("D");

        Titles(todo).Should().Be("BCD");
        todo.Cards.Select(c => c.Order).Should().OnlyHaveUniqueItems();
    }

    [Fact]
    public void MoveCard_ToColumnNotOnTheBoard_ThrowsAndLeavesCardInPlace()
    {
        var board = new Board(Guid.NewGuid(), "Line 3 Kanban");
        var todo = board.AddColumn("To Do", 0);
        var card = todo.AddCard("Install PLC");
        var foreignColumn = new Board(Guid.NewGuid(), "Other").AddColumn("Done", 0);

        var act = () => board.MoveCard(card.Id, todo.Id, foreignColumn.Id);

        act.Should().Throw<InvalidOperationException>();
        todo.Cards.Should().ContainSingle();
        card.ColumnId.Should().Be(todo.Id);
    }

    [Fact]
    public void MoveCard_WithCardNotInSourceColumn_Throws()
    {
        var board = new Board(Guid.NewGuid(), "Line 3 Kanban");
        var todo = board.AddColumn("To Do", 0);
        var done = board.AddColumn("Done", 1);
        var card = done.AddCard("Install PLC");

        var act = () => board.MoveCard(card.Id, todo.Id, done.Id);

        act.Should().Throw<InvalidOperationException>().WithMessage("*Card*not found*");
    }

    [Fact]
    public void Rename_ChangesBoardColumnAndCard_AndRefusesAnEmptyName()
    {
        var board = new Board(Guid.NewGuid(), "Lien 3");
        var column = board.AddColumn("Too Do", 0);
        var card = column.AddCard("Instal PLC");

        board.Rename("Line 3");
        column.Rename("To Do");
        card.Rename("Install PLC");

        (board.Name, column.Name, card.Title).Should().Be(("Line 3", "To Do", "Install PLC"));
        board.Invoking(b => b.Rename(" ")).Should().Throw<ArgumentException>();
        column.Invoking(c => c.Rename("")).Should().Throw<ArgumentException>();
        card.Invoking(c => c.Rename(" ")).Should().Throw<ArgumentException>();
    }

    [Fact]
    public void RemoveColumn_WithCards_ThrowsUntilTheyAreGone()
    {
        var board = new Board(Guid.NewGuid(), "Line 3 Kanban");
        var todo = board.AddColumn("To Do", 0);
        var card = todo.AddCard("Install PLC");

        board.Invoking(b => b.RemoveColumn(todo.Id)).Should().Throw<InvalidOperationException>()
            .WithMessage("Column 'To Do' still has cards. Move or delete them first.");
        board.Columns.Should().ContainSingle();

        todo.RemoveCard(card.Id);
        board.RemoveColumn(todo.Id);

        board.Columns.Should().BeEmpty();
    }

    [Fact]
    public void Remove_WhatIsNotThere_Throws()
    {
        var board = new Board(Guid.NewGuid(), "Line 3 Kanban");
        var todo = board.AddColumn("To Do", 0);
        var cardElsewhere = board.AddColumn("Done", 1).AddCard("Install PLC");

        board.Invoking(b => b.RemoveColumn(Guid.NewGuid())).Should().Throw<InvalidOperationException>().WithMessage("*Column*not found*");
        todo.Invoking(c => c.RemoveCard(cardElsewhere.Id)).Should().Throw<InvalidOperationException>().WithMessage("*Card*not found*");
    }

    [Fact]
    public void UnlinkTask_ClearsTheLinkOfItsCardsOnly()
    {
        var board = new Board(Guid.NewGuid(), "Line 3 Kanban");
        var (deletedTask, otherTask) = (Guid.NewGuid(), Guid.NewGuid());
        var linked = board.AddColumn("To Do", 0).AddCard("Install PLC", deletedTask);
        var other = board.AddColumn("Done", 1).AddCard("Survey", otherTask);

        board.UnlinkTask(deletedTask);

        linked.GanttTaskId.Should().BeNull();
        other.GanttTaskId.Should().Be(otherTask);
    }

    [Fact]
    public void UnlinkProject_MakesTheBoardStandAlone_AndClearsTheLinksToItsTasks()
    {
        var (projectId, deletedTask, otherTask) = (Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
        var board = new Board(Guid.NewGuid(), "Line 3 Kanban", projectId);
        var column = board.AddColumn("To Do", 0);
        var linked = column.AddCard("Install PLC", deletedTask);
        var other = column.AddCard("Survey", otherTask);

        board.UnlinkProject(projectId, new[] { deletedTask });

        board.ProjectId.Should().BeNull();
        linked.GanttTaskId.Should().BeNull();
        other.GanttTaskId.Should().Be(otherTask);
    }

    [Fact]
    public void UnlinkProject_OnABoardOfAnotherProject_KeepsThatLink()
    {
        var (ownProject, deletedTask) = (Guid.NewGuid(), Guid.NewGuid());
        var board = new Board(Guid.NewGuid(), "Shared", ownProject);
        var card = board.AddColumn("To Do", 0).AddCard("Install PLC", deletedTask);

        board.UnlinkProject(Guid.NewGuid(), new[] { deletedTask });

        board.ProjectId.Should().Be(ownProject);
        card.GanttTaskId.Should().BeNull();
    }
}
