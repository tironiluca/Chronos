using System.Security.Claims;
using MediatR;
using Chronos.Api.Security;
using Chronos.Application.Users.Commands.ChangePassword;
using Chronos.Application.Users.Commands.Login;
using Chronos.Application.Users.Commands.RegisterUser;
using Chronos.Application.Users.Queries.GetInvitationByToken;
using Chronos.Application.Users;

namespace Chronos.Api.Endpoints;

public static class AuthEndpoints
{
    public static void MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/auth").WithTags("Auth");

        // Both anonymous: the invitation's token stands in for a login. It travels in the body, where
        // it stays out of access logs, also for the lookup.
        group.MapPost("/invitation", async (InvitationLookupBody body, ISender sender) =>
        {
            var result = await sender.Send(new GetInvitationByTokenQuery(body.Token));
            return result.IsSuccess ? Results.Ok(result.Value) : Results.BadRequest(result.Error);
        }).ReturnsOk<InvitationPreviewDto>();

        group.MapPost("/register", async (RegisterUserBody body, ISender sender) =>
        {
            var result = await sender.Send(new RegisterUserCommand(body.InvitationToken, body.DisplayName, body.Password));
            return result.IsSuccess
                ? Results.Created($"/api/users/{result.Value}", result.Value)
                : Results.BadRequest(result.Error);
        }).ReturnsCreated();

        group.MapPost("/login", async (LoginCommand command, ISender sender) =>
        {
            var result = await sender.Send(command);
            return result.IsSuccess ? Results.Ok(result.Value) : Results.Unauthorized();
        }).Produces<LoginResultDto>().Produces(StatusCodes.Status401Unauthorized);

        group.MapPost("/change-password", async (ChangePasswordBody body, ClaimsPrincipal user, ISender sender) =>
        {
            var command = new ChangePasswordCommand(user.GetUserId(), body.CurrentPassword, body.NewPassword);
            var result = await sender.Send(command);
            return result.IsSuccess ? Results.NoContent() : Results.BadRequest(result.Error);
        }).ReturnsNoContent().RequireAuthorization();
    }

    public record InvitationLookupBody(string Token);
    public record RegisterUserBody(string InvitationToken, string DisplayName, string Password);
    public record ChangePasswordBody(string CurrentPassword, string NewPassword);
}
