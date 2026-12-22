using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;

namespace Chronos.Api;

// What the generated OpenAPI document can't know by itself: a readable introduction, and which
// endpoints take the bearer token.
internal static class ApiDocumentation
{
    private const string Scheme = "Bearer";

    public static void Configure(OpenApiOptions options)
    {
        options.AddDocumentTransformer((document, _, _) =>
        {
            document.Info = new OpenApiInfo
            {
                Title = "Chronos API",
                Version = "v1",
                Description = "Projects and Gantt tasks, Kanban boards, leave requests and resource availability. "
                    + "Get a token from POST /api/auth/login and send it as a bearer token. The organization and the "
                    + "acting user always come from the token, never from the request. A rejected request is a 400 "
                    + "with the reason as a plain string."
            };
            // The host is whoever happens to generate the document, which is noise for a reader.
            document.Servers = [];
            document.AddComponent<IOpenApiSecurityScheme>(Scheme, new OpenApiSecurityScheme
            {
                Type = SecuritySchemeType.Http,
                Scheme = "bearer",
                BearerFormat = "JWT"
            });
            return Task.CompletedTask;
        });

        options.AddOperationTransformer((operation, context, _) =>
        {
            var authorization = context.Description.ActionDescriptor.EndpointMetadata.OfType<IAuthorizeData>().ToList();
            if (authorization.Count == 0) return Task.CompletedTask;

            operation.Security = [new OpenApiSecurityRequirement { [new OpenApiSecuritySchemeReference(Scheme, context.Document)] = [] }];
            operation.Responses ??= [];
            operation.Responses.TryAdd("401", new OpenApiResponse { Description = "Missing or expired token" });
            if (authorization.FirstOrDefault(a => a.Policy is not null)?.Policy is { } policy)
                operation.Responses.TryAdd("403", new OpenApiResponse { Description = $"The caller's role is not allowed ({policy})" });
            return Task.CompletedTask;
        });
    }
}
