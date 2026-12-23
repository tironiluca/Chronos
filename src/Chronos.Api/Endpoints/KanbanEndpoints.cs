using System.Security.Claims;
using MediatR;
using Chronos.Api.Security;
using Chronos.Application.Kanban.Commands.AssignKanbanCardUser;
using Chronos.Application.Kanban.Commands.CreateBoard;
using Chronos.Application.Kanban.Commands.CreateKanbanCard;
using Chronos.Application.Kanban.Commands.CreateKanbanColumn;
using Chronos.Application.Kanban.Commands.DeleteBoard;
using Chronos.Application.Kanban.Commands.DeleteKanbanCard;
using Chronos.Application.Kanban.Commands.DeleteKanbanColumn;
using Chronos.Application.Kanban.Commands.MoveKanbanCard;
using Chronos.Application.Kanban.Commands.RenameBoard;
using Chronos.Application.Kanban.Commands.RenameKanbanCard;
using Chronos.Application.Kanban.Commands.RenameKanbanColumn;
using Chronos.Application.Kanban.Queries.GetBoardById;
using Chronos.Application.Kanban.Queries.GetBoardsByOrganization;
using Chronos.Application.Kanban;

namespace Chronos.Api.Endpoints;

public static class KanbanEndpoints
{
    public static void MapKanbanEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/boards").WithTags("Kanban").RequireAuthorization();

        // No extra policy beyond authentication -- matches Project/GanttTask endpoints, which
        // also don't restrict creation/management to a specific role today.
        group.MapPost("/", async (CreateBoardBody body, ClaimsPrincipal user, ISender sender) =>
        {
            var command = new CreateBoardCommand(user.GetOrganizationId(), body.Name, body.ProjectId);
            var result = await sender.Send(command);
            return result.IsSuccess
                ? Results.Created($"/api/boards/{result.Value}", result.Value)
                : Results.BadRequest(result.Error);
        }).ReturnsCreated();

        group.MapGet("/", async (ClaimsPrincipal user, ISender sender) =>
        {
            var result = await sender.Send(new GetBoardsByOrganizationQuery(user.GetOrganizationId()));
            return result.IsSuccess ? Results.Ok(result.Value) : Results.BadRequest(result.Error);
        }).ReturnsOk<IReadOnlyList<BoardDto>>();

        group.MapGet("/{boardId:guid}", async (Guid boardId, ClaimsPrincipal user, ISender sender) =>
        {
            var result = await sender.Send(new GetBoardByIdQuery(user.GetOrganizationId(), boardId));
            return result.IsSuccess ? Results.Ok(result.Value) : Results.BadRequest(result.Error);
        }).ReturnsOk<BoardDetailDto>();

        group.MapPatch("/{boardId:guid}/name", async (
            Guid boardId, RenameBoardBody body, ClaimsPrincipal user, ISender sender) =>
        {
            var result = await sender.Send(new RenameBoardCommand(user.GetOrganizationId(), boardId, body.Name));
            return result.IsSuccess ? Results.NoContent() : Results.BadRequest(result.Error);
        }).ReturnsNoContent();

        // Takes its columns and cards with it, unlike a column, which has to be empty.
        group.MapDelete("/{boardId:guid}", async (
            Guid boardId, ClaimsPrincipal user, ISender sender) =>
        {
            var result = await sender.Send(new DeleteBoardCommand(user.GetOrganizationId(), boardId));
            return result.IsSuccess ? Results.NoContent() : Results.BadRequest(result.Error);
        }).ReturnsNoContent();

        group.MapPost("/{boardId:guid}/columns", async (Guid boardId, CreateKanbanColumnBody body, ClaimsPrincipal user, ISender sender) =>
        {
            var command = new CreateKanbanColumnCommand(user.GetOrganizationId(), boardId, body.Name, body.Order);
            var result = await sender.Send(command);
            return result.IsSuccess
                ? Results.Created($"/api/boards/{boardId}/columns/{result.Value}", result.Value)
                : Results.BadRequest(result.Error);
        }).ReturnsCreated();

        group.MapPatch("/{boardId:guid}/columns/{columnId:guid}/name", async (
            Guid boardId, Guid columnId, RenameKanbanColumnBody body, ClaimsPrincipal user, ISender sender) =>
        {
            var result = await sender.Send(new RenameKanbanColumnCommand(user.GetOrganizationId(), boardId, columnId, body.Name));
            return result.IsSuccess ? Results.NoContent() : Results.BadRequest(result.Error);
        }).ReturnsNoContent();

        group.MapDelete("/{boardId:guid}/columns/{columnId:guid}", async (
            Guid boardId, Guid columnId, ClaimsPrincipal user, ISender sender) =>
        {
            var result = await sender.Send(new DeleteKanbanColumnCommand(user.GetOrganizationId(), boardId, columnId));
            return result.IsSuccess ? Results.NoContent() : Results.BadRequest(result.Error);
        }).ReturnsNoContent();

        group.MapPost("/{boardId:guid}/columns/{columnId:guid}/cards", async (
            Guid boardId, Guid columnId, CreateKanbanCardBody body, ClaimsPrincipal user, ISender sender) =>
        {
            var command = new CreateKanbanCardCommand(user.GetOrganizationId(), boardId, columnId, body.Title, body.GanttTaskId);
            var result = await sender.Send(command);
            return result.IsSuccess
                ? Results.Created($"/api/boards/{boardId}/columns/{columnId}/cards/{result.Value}", result.Value)
                : Results.BadRequest(result.Error);
        }).ReturnsCreated();

        group.MapPatch("/{boardId:guid}/columns/{columnId:guid}/cards/{cardId:guid}/title", async (
            Guid boardId, Guid columnId, Guid cardId, RenameKanbanCardBody body, ClaimsPrincipal user, ISender sender) =>
        {
            var result = await sender.Send(new RenameKanbanCardCommand(user.GetOrganizationId(), boardId, columnId, cardId, body.Title));
            return result.IsSuccess ? Results.NoContent() : Results.BadRequest(result.Error);
        }).ReturnsNoContent();

        group.MapDelete("/{boardId:guid}/columns/{columnId:guid}/cards/{cardId:guid}", async (
            Guid boardId, Guid columnId, Guid cardId, ClaimsPrincipal user, ISender sender) =>
        {
            var result = await sender.Send(new DeleteKanbanCardCommand(user.GetOrganizationId(), boardId, columnId, cardId));
            return result.IsSuccess ? Results.NoContent() : Results.BadRequest(result.Error);
        }).ReturnsNoContent();

        group.MapPatch("/{boardId:guid}/columns/{columnId:guid}/cards/{cardId:guid}/assignee", async (
            Guid boardId, Guid columnId, Guid cardId, AssignKanbanCardUserBody body, ClaimsPrincipal user, ISender sender) =>
        {
            var result = await sender.Send(new AssignKanbanCardUserCommand(user.GetOrganizationId(), boardId, columnId, cardId, body.UserId));
            return result.IsSuccess ? Results.NoContent() : Results.BadRequest(result.Error);
        }).ReturnsNoContent();

        // {columnId} is the card's current column; the body names the destination, which can be the same
        // column, and the card it goes above (none = the bottom). In another column the card's canonical
        // URL changes (it lives under the target column).
        group.MapPatch("/{boardId:guid}/columns/{columnId:guid}/cards/{cardId:guid}/column", async (
            Guid boardId, Guid columnId, Guid cardId, MoveKanbanCardBody body, ClaimsPrincipal user, ISender sender) =>
        {
            var result = await sender.Send(new MoveKanbanCardCommand(user.GetOrganizationId(), boardId, columnId, cardId, body.TargetColumnId, body.BeforeCardId));
            return result.IsSuccess ? Results.NoContent() : Results.BadRequest(result.Error);
        }).ReturnsNoContent();
    }

    public record CreateBoardBody(string Name, Guid? ProjectId);
    public record RenameBoardBody(string Name);
    public record RenameKanbanColumnBody(string Name);
    public record RenameKanbanCardBody(string Title);
    public record CreateKanbanColumnBody(string Name, int Order);
    public record CreateKanbanCardBody(string Title, Guid? GanttTaskId);
    public record AssignKanbanCardUserBody(Guid? UserId);
    public record MoveKanbanCardBody(Guid TargetColumnId, Guid? BeforeCardId = null);
}
