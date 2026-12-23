namespace Chronos.Infrastructure.Security;

public class JwtOptions
{
    public const string SectionName = "Jwt";

    public string Issuer { get; set; } = default!;
    public string Audience { get; set; } = default!;
    public string SigningKey { get; set; } = default!;
    // Short, because a token can't be taken back: a new role, a logout or a changed password reaches
    // the API when the next one is made. The session cookie renews it (see UserSession).
    public int ExpiryMinutes { get; set; } = 15;
}
