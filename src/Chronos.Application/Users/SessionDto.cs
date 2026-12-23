namespace Chronos.Application.Users;

// Login is the response body. The session's token goes into a cookie the page's scripts can't read.
public record SessionDto(LoginResultDto Login, string SessionToken, DateTime SessionExpiresAtUtc);
