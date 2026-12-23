using System.Security.Claims;
using MediatR;
using Chronos.Api.Security;
using Chronos.Application.Users;
using Chronos.Application.Users.Commands.InviteUser;
using Chronos.Application.Users.Commands.RevokeInvitation;
using Chronos.Application.Users.Queries.GetInvitations;
using Chronos.Domain.Users;

namespace Chronos.Api.Endpoints;

public static class InvitationEndpoints
{
    // The only way into an existing organization. Always the Admin's own, from the token.
    public static void MapInvitationEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/invitations").WithTags("Invitations").RequireAuthorization("AdminOnly");

        group.MapGet("/", async (ClaimsPrincipal user, ISender sender) =>
        {
            var result = await sender.Send(new GetInvitationsQuery(user.GetOrganizationId()));
            return result.IsSuccess ? Results.Ok(result.Value) : Results.BadRequest(result.Error);
        }).ReturnsOk<IReadOnlyList<InvitationDto>>();

        // Chronos sends no mail: the Admin gets the token once and passes the link on.
        group.MapPost("/", async (InviteUserBody body, ClaimsPrincipal user, ISender sender) =>
        {
            var result = await sender.Send(new InviteUserCommand(user.GetOrganizationId(), body.Email, body.Role));
            return result.IsSuccess
                ? Results.Created($"/api/invitations/{result.Value!.Id}", result.Value)
                : Results.BadRequest(result.Error);
        }).Produces<CreatedInvitationDto>(StatusCodes.Status201Created).Produces<string>(StatusCodes.Status400BadRequest);

        group.MapDelete("/{id:guid}", async (Guid id, ClaimsPrincipal user, ISender sender) =>
        {
            var result = await sender.Send(new RevokeInvitationCommand(user.GetOrganizationId(), id));
            return result.IsSuccess ? Results.NoContent() : Results.BadRequest(result.Error);
        }).ReturnsNoContent();
    }

    public record InviteUserBody(string Email, UserRole Role);
}
