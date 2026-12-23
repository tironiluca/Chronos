namespace Chronos.Api.Security;

// Holds the session's token between visits. HttpOnly keeps it from the page's scripts, Strict from
// requests other sites cause, and the path from every endpoint that has no use for it. That takes a
// web app served from the API's own origin, as docs/deployment.md sets it up.
internal static class SessionCookie
{
    private const string Name = "chronos_session";

    public static string? Read(HttpRequest request) =>
        request.Cookies.TryGetValue(Name, out var token) && token.Length > 0 ? token : null;

    public static void Write(HttpContext context, string token, DateTime expiresAtUtc)
    {
        var options = Options(context);
        options.Expires = expiresAtUtc;
        context.Response.Cookies.Append(Name, token, options);
    }

    public static void Delete(HttpContext context) => context.Response.Cookies.Delete(Name, Options(context));

    private static CookieOptions Options(HttpContext context) => new()
    {
        HttpOnly = true,
        SameSite = SameSiteMode.Strict,
        Path = "/api/auth",
        // From the environment rather than the request, which looks like plain HTTP behind a proxy.
        Secure = !context.RequestServices.GetRequiredService<IHostEnvironment>().IsDevelopment()
    };
}
