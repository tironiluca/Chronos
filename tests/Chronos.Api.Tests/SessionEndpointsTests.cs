using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Chronos.Api.Tests.TestSupport;
using Chronos.Application.Users;
using Chronos.Domain.Users;
using Chronos.Infrastructure.Persistence;
using FluentAssertions;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Chronos.Api.Tests;

// Each client here is a browser of its own, so cookies are handled by hand.
public class SessionEndpointsTests : IClassFixture<WebApplicationFactory<Program>>
{
    private const string NewPassword = "AnotherSecret2";
    private readonly WebApplicationFactory<Program> _factory;
    private readonly HttpClient _client;

    public SessionEndpointsTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory.WithIsolatedSqlite();
        _client = _factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = false });
    }

    private sealed record Browser(string SetCookie, LoginResultDto Login)
    {
        public string Cookie => SetCookie.Split(';')[0];
    }

    private async Task<Guid> SeedUserAsync(string email) =>
        await AuthTestHelper.SeedUserAsync(_factory, await AuthTestHelper.CreateOrganizationAsync(_client), email);

    private async Task<Browser> SignInAsync(string email, string password = AuthTestHelper.DefaultPassword)
    {
        var response = await _client.PostAsJsonAsync("/api/auth/login", new { Email = email, Password = password });
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        return new Browser(SetCookie(response)!, (await response.Content.ReadFromJsonAsync<LoginResultDto>())!);
    }

    private static string? SetCookie(HttpResponseMessage response) =>
        response.Headers.TryGetValues("Set-Cookie", out var values) ? values.Single() : null;

    private Task<HttpResponseMessage> PostAsync(string path, string? cookie, string? token = null, object? body = null)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, $"/api/auth/{path}");
        if (cookie is not null) request.Headers.Add("Cookie", cookie);
        if (token is not null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (body is not null) request.Content = JsonContent.Create(body);
        return _client.SendAsync(request);
    }

    private async Task WithDatabaseAsync(Func<ChronosDbContext, Task> action)
    {
        using var scope = _factory.Services.CreateScope();
        await action(scope.ServiceProvider.GetRequiredService<ChronosDbContext>());
    }

    [Fact]
    public async Task Login_KeepsTheSessionOutOfReach_OfScriptsOtherSitesAndTheDatabasesReaders()
    {
        var userId = await SeedUserAsync("cookie@example.com");

        var browser = await SignInAsync("cookie@example.com");

        browser.SetCookie.ToLowerInvariant().Should()
            .Contain("httponly").And.Contain("samesite=strict").And.Contain("path=/api/auth").And.Contain("expires=");
        var token = browser.Cookie.Split('=')[1];
        await WithDatabaseAsync(async db =>
            (await db.UserSessions.SingleAsync(s => s.UserId == userId)).TokenHash.Should().Be(SecretToken.Hash(token)).And.NotBe(token));
    }

    [Fact]
    public async Task Refresh_GivesAWorkingToken_WithTheRoleThePersonHasNow()
    {
        var userId = await SeedUserAsync("promoted@example.com");
        var browser = await SignInAsync("promoted@example.com");
        await WithDatabaseAsync(async db =>
        {
            (await db.Users.SingleAsync(u => u.Id == userId)).ChangeRole(UserRole.Admin);
            await db.SaveChangesAsync();
        });

        var response = await PostAsync("refresh", browser.Cookie);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var login = (await response.Content.ReadFromJsonAsync<LoginResultDto>())!;
        login.Role.Should().Be("Admin");
        login.UserId.Should().Be(userId);
        SetCookie(response).Should().StartWith(browser.Cookie);
        var adminOnly = new HttpRequestMessage(HttpMethod.Get, "/api/invitations");
        adminOnly.Headers.Authorization = new AuthenticationHeaderValue("Bearer", login.Token);
        (await _client.SendAsync(adminOnly)).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Refresh_FromTwoTabsAtOnce_WorksForBoth()
    {
        await SeedUserAsync("tabs@example.com");
        var browser = await SignInAsync("tabs@example.com");

        var responses = await Task.WhenAll(PostAsync("refresh", browser.Cookie), PostAsync("refresh", browser.Cookie));

        responses.Should().OnlyContain(r => r.StatusCode == HttpStatusCode.OK);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("chronos_session=")]
    [InlineData("chronos_session=made-up")]
    public async Task Refresh_WithoutASession_IsUnauthorized(string? cookie)
    {
        (await PostAsync("refresh", cookie)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Refresh_OfAnExpiredSession_IsUnauthorized_AndTheNextLoginCleansItUp()
    {
        var userId = await SeedUserAsync("expired@example.com");
        await WithDatabaseAsync(async db =>
        {
            db.UserSessions.Add(new UserSession(userId, SecretToken.Hash("old"), DateTime.UtcNow - UserSession.Lifetime));
            await db.SaveChangesAsync();
        });

        var response = await PostAsync("refresh", "chronos_session=old");
        await SignInAsync("expired@example.com");

        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        SetCookie(response).Should().StartWith("chronos_session=;");
        await WithDatabaseAsync(async db => (await db.UserSessions.CountAsync(s => s.UserId == userId)).Should().Be(1));
    }

    [Fact]
    public async Task Logout_EndsThisBrowsersSessionOnly()
    {
        await SeedUserAsync("logout@example.com");
        var here = await SignInAsync("logout@example.com");
        var elsewhere = await SignInAsync("logout@example.com");

        var response = await PostAsync("logout", here.Cookie);

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        SetCookie(response).Should().StartWith("chronos_session=;");
        (await PostAsync("refresh", here.Cookie)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await PostAsync("refresh", elsewhere.Cookie)).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Logout_WithoutASession_IsFine()
    {
        (await PostAsync("logout", null)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await PostAsync("logout", "chronos_session=made-up")).StatusCode.Should().Be(HttpStatusCode.NoContent);
    }

    [Fact]
    public async Task ChangingThePassword_EndsEveryOtherSession_OfThatPersonOnly()
    {
        await SeedUserAsync("rotating@example.com");
        await SeedUserAsync("bystander@example.com");
        var here = await SignInAsync("rotating@example.com");
        var elsewhere = await SignInAsync("rotating@example.com");
        var bystander = await SignInAsync("bystander@example.com");

        var response = await PostAsync("change-password", here.Cookie, here.Login.Token,
            new { CurrentPassword = AuthTestHelper.DefaultPassword, NewPassword });

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await PostAsync("refresh", here.Cookie)).StatusCode.Should().Be(HttpStatusCode.OK);
        (await PostAsync("refresh", elsewhere.Cookie)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await PostAsync("refresh", bystander.Cookie)).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task ARefusedPasswordChange_OrAMistypedLogin_EndsNoSession()
    {
        await SeedUserAsync("mistyped@example.com");
        var here = await SignInAsync("mistyped@example.com");
        var elsewhere = await SignInAsync("mistyped@example.com");

        var change = await PostAsync("change-password", here.Cookie, here.Login.Token, new { CurrentPassword = "wrong-one", NewPassword });
        var login = await PostAsync("login", here.Cookie, body: new { Email = "mistyped@example.com", Password = "wrong-one" });

        change.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        login.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        SetCookie(login).Should().BeNull();
        (await PostAsync("refresh", here.Cookie)).StatusCode.Should().Be(HttpStatusCode.OK);
        (await PostAsync("refresh", elsewhere.Cookie)).StatusCode.Should().Be(HttpStatusCode.OK);
    }
}
