using Chronos.Domain.Common;

namespace Chronos.Domain.Kanban;

public class KanbanColumn : Entity
{
    private readonly List<KanbanCard> _cards = new();

    public Guid BoardId { get; private set; }
    public string Name { get; private set; } = default!;
    public int Order { get; private set; }

    public IReadOnlyCollection<KanbanCard> Cards => _cards.AsReadOnly();

    // Cards comes in whatever order the database returned. The id decides between equal orders: cards
    // from before there was one, or two moves saved at the same moment.
    public IEnumerable<KanbanCard> CardsInOrder() => _cards.OrderBy(c => c.Order).ThenBy(c => c.Id);

    private KanbanColumn() { } // EF Core

    public KanbanColumn(Guid boardId, string name, int order)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new ArgumentException("Column name is required.", nameof(name));

        BoardId = boardId;
        Name = name;
        Order = order;
    }

    public void Rename(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new ArgumentException("Column name is required.", nameof(name));

        Name = name;
    }

    // At the bottom. Not the number of cards: deleting one leaves a gap.
    public KanbanCard AddCard(string title, Guid? ganttTaskId = null)
    {
        var order = _cards.Count == 0 ? 0 : _cards.Max(c => c.Order) + 1;
        var card = new KanbanCard(Id, title, order, ganttTaskId);
        _cards.Add(card);
        return card;
    }

    public void RemoveCard(Guid cardId)
    {
        var card = _cards.FirstOrDefault(c => c.Id == cardId)
            ?? throw new InvalidOperationException($"Card '{cardId}' was not found.");

        _cards.Remove(card);
    }

    // Board.MoveCard is the only caller of these two -- moving a card is a board-level operation,
    // since it can touch two columns of the same aggregate.
    internal void DetachCard(KanbanCard card) => _cards.Remove(card);

    // Above beforeCardId, which has to be in this column, or at the bottom when null. Numbers the
    // whole column again: columns are short, and only the cards that moved are written.
    internal void InsertCard(KanbanCard card, Guid? beforeCardId)
    {
        var cards = CardsInOrder().ToList();
        cards.Insert(beforeCardId is null ? cards.Count : cards.FindIndex(c => c.Id == beforeCardId), card);
        for (var i = 0; i < cards.Count; i++)
            cards[i].PlaceIn(Id, i);

        _cards.Add(card);
    }
}
