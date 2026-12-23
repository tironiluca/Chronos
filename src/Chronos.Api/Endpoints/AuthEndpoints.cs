using System.Security.Claims;
using MediatR;
using Chronos.Api.Security;
using Chronos.Application.Users.Commands.ChangePassword;
using Chronos.Application.Users.Commands.Login;
using Chronos.Application.Users.Commands.Logout;
using Chronos.Application.Users.Commands.RefreshSession;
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

        // Signs this browser in: a short-lived token in the body, and a cookie that renews it.
        group.MapPost("/login", async (LoginCommand command, HttpContext context, ISender sender) =>
        {
            var result = await sender.Send(command);
            return result.IsSuccess ? SignedIn(context, result.Value!) : Results.Unauthorized();
        }).Produces<LoginResultDto>().Produces(StatusCodes.Status401Unauthorized);

        // Anonymous like the login: the token it replaces may have expired, and the cookie is what counts.
        group.MapPost("/refresh", async (HttpContext context, ISender sender) =>
        {
            if (SessionCookie.Read(context.Request) is not { } sessionToken) return Results.Unauthorized();

            var result = await sender.Send(new RefreshSessionCommand(sessionToken));
            if (result.IsSuccess) return SignedIn(context, result.Value!);

            SessionCookie.Delete(context);
            return Results.Unauthorized();
        }).Produces<LoginResultDto>().Produces(StatusCodes.Status401Unauthorized);

        group.MapPost("/logout", async (HttpContext context, ISender sender) =>
        {
            if (SessionCookie.Read(context.Request) is { } sessionToken)
                await sender.Send(new LogoutCommand(sessionToken));

            SessionCookie.Delete(context);
            return Results.NoContent();
        }).Produces(StatusCodes.Status204NoContent);

        // Ends the person's sessions in every other browser.
        group.MapPost("/change-password", async (ChangePasswordBody body, ClaimsPrincipal user, HttpRequest request, ISender sender) =>
        {
            var command = new ChangePasswordCommand(
                user.GetUserId(), body.CurrentPassword, body.NewPassword, SessionCookie.Read(request));
            var result = await sender.Send(command);
            return result.IsSuccess ? Results.NoContent() : Results.BadRequest(result.Error);
        }).ReturnsNoContent().RequireAuthorization();
    }

    private static IResult SignedIn(HttpContext context, SessionDto session)
    {
        SessionCookie.Write(context, session.SessionToken, session.SessionExpiresAtUtc);
        return Results.Ok(session.Login);
    }

    public record InvitationLookupBody(string Token);
    public record RegisterUserBody(string InvitationToken, string DisplayName, string Password);
    public record ChangePasswordBody(string CurrentPassword, string NewPassword);
}
