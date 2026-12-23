using MediatR;
using Chronos.Application.Organizations;
using Chronos.Application.Organizations.Commands.RegisterOrganization;

namespace Chronos.Api.Endpoints;

public static class OrganizationEndpoints
{
    public static void MapOrganizationEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/organizations").WithTags("Organizations");

        // Lets the sign-up pages offer only what works. Open to anyone, like the POST it is about.
        group.MapGet("/registration", (RegistrationOptions registration) =>
            Results.Ok(new OrganizationRegistrationDto(registration.AllowNewOrganizations)))
            .Produces<OrganizationRegistrationDto>();

        // Anonymous, because someone has to be able to start; Registration:AllowNewOrganizations closes
        // it. It only creates a new, empty organization with the caller as its Admin; joining an
        // existing one takes an invitation (see InvitationEndpoints).
        group.MapPost("/", async (RegisterOrganizationBody body, ISender sender) =>
        {
            var command = new RegisterOrganizationCommand(body.Name, body.Code, body.Email, body.DisplayName, body.Password);
            var result = await sender.Send(command);
            return result.IsSuccess
                ? Results.Created($"/api/organizations/{result.Value}", result.Value)
                : Results.BadRequest(result.Error);
        }).ReturnsCreated();
    }

    public record RegisterOrganizationBody(string Name, string Code, string Email, string DisplayName, string Password);
}
