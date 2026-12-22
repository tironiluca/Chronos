namespace Chronos.Api.Endpoints;

// The responses an endpoint documents in OpenAPI. Handlers return IResult, which says nothing about
// them. A rejected request is always a 400 with the reason as a plain string; 401/403 follow from
// the endpoint's authorization (see ApiDocumentation).
internal static class ResponseMetadata
{
    public static RouteHandlerBuilder ReturnsOk<T>(this RouteHandlerBuilder builder) =>
        builder.Produces<T>().Produces<string>(StatusCodes.Status400BadRequest);

    // The body is the new item's id.
    public static RouteHandlerBuilder ReturnsCreated(this RouteHandlerBuilder builder) =>
        builder.Produces<Guid>(StatusCodes.Status201Created).Produces<string>(StatusCodes.Status400BadRequest);

    public static RouteHandlerBuilder ReturnsNoContent(this RouteHandlerBuilder builder) =>
        builder.Produces(StatusCodes.Status204NoContent).Produces<string>(StatusCodes.Status400BadRequest);
}
