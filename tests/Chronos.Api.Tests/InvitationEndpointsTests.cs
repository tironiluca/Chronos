using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Chronos.Api.Tests.TestSupport;
using Chronos.Application.Users;
using Chronos.Domain.Users;
using Chronos.Infrastructure.Persistence;
using FluentAssertions;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Chronos.Api.Tests;

public class InvitationEndpointsTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;
    private readonly HttpClient _client;

    public InvitationEndpointsTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory.WithIsolatedSqlite();
        _client = _factory.CreateClient();
    }

    private async Task<HttpClient> LoggedInAsync(string email)
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", await AuthTestHelper.LoginAsync(client, email));
        return client;
    }

    private async Task<HttpClient> AdminOfNewOrganizationAsync()
    {
        var email = $"admin-{Guid.NewGuid():N}@example.com";
        await AuthTestHelper.CreateOrganizationAsync(_client, email);
        return await LoggedInAsync(email);
    }

    private static async Task<CreatedInvitationDto> InviteAsync(HttpClient admin, string email, string role = "Employee")
    {
        var response = await admin.PostAsJsonAsync("/api/invitations", new { Email = email, Role = role });
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        return (await response.Content.ReadFromJsonAsync<CreatedInvitationDto>())!;
    }

    private Task<HttpResponseMessage> JoinAsync(string? token, string? password = AuthTestHelper.DefaultPassword) =>
        _client.PostAsJsonAsync("/api/auth/register", new { InvitationToken = token, DisplayName = "New Colleague", Password = password });

    private Task<HttpResponseMessage> LookUpAsync(string token) =>
        _client.PostAsJsonAsync("/api/auth/invitation", new { Token = token });

    [Fact]
    public async Task Join_WithAnInvitation_GivesTheOrganizationEmailAndRoleTheAdminChose()
    {
        var admin = await AdminOfNewOrganizationAsync();
        var invitation = await InviteAsync(admin, "Bea@Example.com", "Approver");

        var preview = await (await LookUpAsync(invitation.Token)).Content.ReadFromJsonAsync<InvitationPreviewDto>();
        var joined = await JoinAsync(invitation.Token);

        preview.Should().Be(new InvitationPreviewDto("Test Organization", "bea@example.com"));
        joined.StatusCode.Should().Be(HttpStatusCode.Created);
        var user = await admin.GetFromJsonAsync<UserDto>("/api/users?email=bea@example.com");
        user!.Role.Should().Be("Approver");
        (await LoggedInAsync("bea@example.com")).Should().NotBeNull();
        (await admin.GetFromJsonAsync<List<InvitationDto>>("/api/invitations")).Should().BeEmpty();
    }

    [Fact]
    public async Task Join_Twice_WithTheSameLink_ReturnsBadRequest()
    {
        var invitation = await InviteAsync(await AdminOfNewOrganizationAsync(), "once@example.com");
        await JoinAsync(invitation.Token);

        var second = await JoinAsync(invitation.Token);

        second.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await second.Content.ReadFromJsonAsync<string>()).Should().Contain("no longer valid");
    }

    [Fact]
    public async Task AnExpiredLink_CanNeitherBeLookedUpNorUsed()
    {
        var organizationId = await AuthTestHelper.CreateOrganizationAsync(_client);
        var token = InvitationToken.Create();
        using (var scope = _factory.Services.CreateScope())
        {
            var dbContext = scope.ServiceProvider.GetRequiredService<ChronosDbContext>();
            dbContext.Invitations.Add(new Invitation(
                organizationId, "late@example.com", UserRole.Employee, InvitationToken.Hash(token), DateTime.UtcNow.AddMinutes(-1)));
            await dbContext.SaveChangesAsync();
        }

        (await LookUpAsync(token)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await JoinAsync(token)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Theory]
    [InlineData("made-up")]
    [InlineData("")]
    [InlineData(null)]
    public async Task Join_WithoutAValidToken_ReturnsBadRequest(string? token)
    {
        (await JoinAsync(token)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Join_WithoutPassword_ReturnsBadRequestAndKeepsTheInvitation()
    {
        var invitation = await InviteAsync(await AdminOfNewOrganizationAsync(), "no-password@example.com");

        var rejected = await JoinAsync(invitation.Token, password: null);

        rejected.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await rejected.Content.ReadFromJsonAsync<string>()).Should().Contain("Password");
        (await JoinAsync(invitation.Token)).StatusCode.Should().Be(HttpStatusCode.Created);
    }

    [Fact]
    public async Task InvitingAgain_ReplacesTheLink()
    {
        var admin = await AdminOfNewOrganizationAsync();
        var first = await InviteAsync(admin, "again@example.com");
        var second = await InviteAsync(admin, "again@example.com", "Approver");

        var open = await admin.GetFromJsonAsync<List<InvitationDto>>("/api/invitations");

        open.Should().ContainSingle(i => i.Id == second.Id && i.Role == "Approver");
        (await JoinAsync(first.Token)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await JoinAsync(second.Token)).StatusCode.Should().Be(HttpStatusCode.Created);
    }

    [Fact]
    public async Task TheList_HasNoToken_AndSaysTheExpiryIsUtc()
    {
        var admin = await AdminOfNewOrganizationAsync();
        var invitation = await InviteAsync(admin, "listed@example.com");

        var json = await admin.GetStringAsync("/api/invitations");

        json.Should().NotContain(invitation.Token).And.NotContain(InvitationToken.Hash(invitation.Token));
        JsonDocument.Parse(json).RootElement[0].GetProperty("expiresAtUtc").GetString().Should().EndWith("Z");
    }

    [Fact]
    public async Task Withdrawing_StopsTheLink()
    {
        var admin = await AdminOfNewOrganizationAsync();
        var invitation = await InviteAsync(admin, "withdrawn@example.com");

        var response = await admin.DeleteAsync($"/api/invitations/{invitation.Id}");

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await JoinAsync(invitation.Token)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task AnotherOrganizationsInvitation_IsNeitherListedNorWithdrawn()
    {
        var invitation = await InviteAsync(await AdminOfNewOrganizationAsync(), "theirs@example.com");
        var outsider = await AdminOfNewOrganizationAsync();

        var list = await outsider.GetFromJsonAsync<List<InvitationDto>>("/api/invitations");
        var theirs = await outsider.DeleteAsync($"/api/invitations/{invitation.Id}");
        var missing = await outsider.DeleteAsync($"/api/invitations/{Guid.Empty}");

        list.Should().BeEmpty();
        theirs.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await theirs.Content.ReadAsStringAsync()).Replace(invitation.Id.ToString(), "")
            .Should().Be((await missing.Content.ReadAsStringAsync()).Replace(Guid.Empty.ToString(), ""));
        (await JoinAsync(invitation.Token)).StatusCode.Should().Be(HttpStatusCode.Created);
    }

    [Fact]
    public async Task InvitingAColleague_IsRejected_ButAnotherOrganizationsMemberIsNotRevealed()
    {
        var organizationId = await AuthTestHelper.CreateOrganizationAsync(_client, "admin-colleague@example.com");
        await AuthTestHelper.SeedUserAsync(_factory, organizationId, "colleague@example.com");
        await AuthTestHelper.SeedUserAsync(_factory, await AuthTestHelper.CreateOrganizationAsync(_client), "elsewhere@example.com");
        var admin = await LoggedInAsync("admin-colleague@example.com");

        var colleague = await admin.PostAsJsonAsync("/api/invitations", new { Email = "Colleague@example.com", Role = "Employee" });
        var elsewhere = await InviteAsync(admin, "elsewhere@example.com");

        colleague.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await JoinAsync(elsewhere.Token)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task OnlyAnAdmin_ManagesInvitations()
    {
        var organizationId = await AuthTestHelper.CreateOrganizationAsync(_client);
        await AuthTestHelper.SeedUserAsync(_factory, organizationId, "approver-invites@example.com", role: UserRole.Approver);
        var approver = await LoggedInAsync("approver-invites@example.com");
        var body = new { Email = "x@example.com", Role = "Admin" };

        (await approver.GetAsync("/api/invitations")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await approver.PostAsJsonAsync("/api/invitations", body)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await approver.DeleteAsync($"/api/invitations/{Guid.NewGuid()}")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await _client.PostAsJsonAsync("/api/invitations", body)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }
}
