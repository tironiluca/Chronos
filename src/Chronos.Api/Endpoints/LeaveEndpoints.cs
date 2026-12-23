using System.Security.Claims;
using MediatR;
using Chronos.Api.Security;
using Chronos.Application.Leave.Commands.ApproveLeaveRequest;
using Chronos.Application.Leave.Commands.CancelLeaveRequest;
using Chronos.Application.Leave.Commands.CreateLeaveRequest;
using Chronos.Application.Leave.Commands.RejectLeaveRequest;
using Chronos.Application.Leave.Queries.GetGroupLeave;
using Chronos.Application.Leave.Queries.GetLeaveRequestsByOrganization;
using Chronos.Application.Leave;
using Chronos.Domain.Leave;

namespace Chronos.Api.Endpoints;

public static class LeaveEndpoints
{
    public static void MapLeaveEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/leave-requests").WithTags("Leave").RequireAuthorization();

        // Always the caller's own organization: all of it for Approvers/Admins, only their own
        // requests for everyone else.
        group.MapGet("/", async (ClaimsPrincipal user, ISender sender) =>
        {
            var result = await sender.Send(new GetLeaveRequestsByOrganizationQuery(
                user.GetOrganizationId(), user.GetUserId(), user.IsApproverOrAdmin()));
            return result.IsSuccess ? Results.Ok(result.Value) : Results.BadRequest(result.Error);
        }).ReturnsOk<IReadOnlyList<LeaveRequestDto>>();

        // Every organization's, to read only: approving stays with each one's own Approvers and Admins.
        group.MapGet("/group", async (DateOnly from, DateOnly to, ISender sender) =>
        {
            var result = await sender.Send(new GetGroupLeaveQuery(from, to));
            return result.IsSuccess ? Results.Ok(result.Value) : Results.BadRequest(result.Error);
        }).ReturnsOk<IReadOnlyList<OrganizationLeaveDto>>().RequireAuthorization("GroupAdmin");

        group.MapPost("/", async (CreateLeaveRequestBody body, ClaimsPrincipal user, ISender sender) =>
        {
            var command = new CreateLeaveRequestCommand(
                user.GetOrganizationId(), user.GetUserId(), body.Type, body.StartDate, body.EndDate);
            var result = await sender.Send(command);
            return result.IsSuccess
                ? Results.Created($"/api/leave-requests/{result.Value}", result.Value)
                : Results.BadRequest(result.Error);
        }).ReturnsCreated();

        group.MapPost("/{id:guid}/approve", async (Guid id, ClaimsPrincipal user, ISender sender) =>
        {
            var result = await sender.Send(new ApproveLeaveRequestCommand(user.GetOrganizationId(), id, user.GetUserId()));
            return result.IsSuccess ? Results.NoContent() : Results.BadRequest(result.Error);
        }).ReturnsNoContent().RequireAuthorization("ApproverOrAdmin");

        group.MapPost("/{id:guid}/reject", async (Guid id, RejectLeaveRequestBody body, ClaimsPrincipal user, ISender sender) =>
        {
            var result = await sender.Send(new RejectLeaveRequestCommand(user.GetOrganizationId(), id, user.GetUserId(), body.Reason));
            return result.IsSuccess ? Results.NoContent() : Results.BadRequest(result.Error);
        }).ReturnsNoContent().RequireAuthorization("ApproverOrAdmin");

        group.MapPost("/{id:guid}/cancel", async (Guid id, ClaimsPrincipal user, ISender sender) =>
        {
            var result = await sender.Send(new CancelLeaveRequestCommand(user.GetOrganizationId(), id, user.GetUserId(), user.IsAdmin()));
            return result.IsSuccess ? Results.NoContent() : Results.BadRequest(result.Error);
        }).ReturnsNoContent();
    }

    public record CreateLeaveRequestBody(LeaveType Type, DateOnly StartDate, DateOnly EndDate);
    public record RejectLeaveRequestBody(string Reason);
}
