using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Chronos.Api.Tests.TestSupport;
using Chronos.Application.Organizations;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Chronos.Api.Tests;

public class OrganizationEndpointsTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;
    private readonly HttpClient _client;

    public OrganizationEndpointsTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory.WithIsolatedSqlite();
        _client = _factory.CreateClient();
    }

    private Task<HttpResponseMessage> RegisterAsync(
        string name, string code, string email, string? password = AuthTestHelper.DefaultPassword, HttpClient? client = null) =>
        (client ?? _client).PostAsJsonAsync("/api/organizations", new { Name = name, Code = code, Email = email, DisplayName = "Ada", Password = password });

    [Fact]
    public async Task Register_MakesTheCallerItsAdmin()
    {
        var response = await RegisterAsync("Acme North", "NORTH", "ada.north@example.com");

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        _client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", await AuthTestHelper.LoginAsync(_client, "ada.north@example.com"));
        var adminOnly = await _client.PostAsJsonAsync("/api/departments", new { Name = "Engineering", Code = "ENG" });
        adminOnly.StatusCode.Should().Be(HttpStatusCode.Created);
    }

    [Fact]
    public async Task Register_WithDuplicateCode_ReturnsBadRequest()
    {
        await RegisterAsync("Acme South", "SOUTH", "ada.south@example.com");

        var second = await RegisterAsync("Different Name", "south", "ben.south@example.com");

        second.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Register_WithAnEmailInUse_ReturnsBadRequestAndCreatesNoOrganization()
    {
        await RegisterAsync("Acme East", "EAST", "ada.east@example.com");

        var second = await RegisterAsync("Acme West", "WEST", "Ada.East@example.com");
        var retryWithAnotherEmail = await RegisterAsync("Acme West", "WEST", "ben.west@example.com");

        second.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        retryWithAnotherEmail.StatusCode.Should().Be(HttpStatusCode.Created);
    }

    [Theory]
    [InlineData("", "ada.invalid@example.com", AuthTestHelper.DefaultPassword)]
    [InlineData("Acme", "not-an-email", AuthTestHelper.DefaultPassword)]
    [InlineData("Acme", "ada.invalid@example.com", "short")]
    [InlineData("Acme", "ada.invalid@example.com", null)]
    public async Task Register_WithInvalidInput_ReturnsBadRequest(string name, string email, string? password)
    {
        var response = await RegisterAsync(name, "INVALID", email, password);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Registration_IsOpen_UnlessConfiguredOtherwise()
    {
        var registration = await _client.GetFromJsonAsync<OrganizationRegistrationDto>("/api/organizations/registration");

        registration!.Open.Should().BeTrue();
    }

    [Fact]
    public async Task Register_WhenClosed_IsRefused_WithoutSayingWhatIsTaken()
    {
        await RegisterAsync("Acme Closed", "CLOSED", "ada.closed@example.com");
        // The same database, as after a restart with the setting changed.
        var closed = _factory
            .WithWebHostBuilder(builder => builder.UseSetting("Registration:AllowNewOrganizations", "false"))
            .CreateClient();

        var registration = await closed.GetFromJsonAsync<OrganizationRegistrationDto>("/api/organizations/registration");
        var fresh = await RegisterAsync("Acme New", "NEW", "ben.closed@example.com", client: closed);
        var taken = await RegisterAsync("Acme Closed", "CLOSED", "ada.closed@example.com", client: closed);

        registration!.Open.Should().BeFalse();
        fresh.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await fresh.Content.ReadFromJsonAsync<string>()).Should().Contain("ask its Admin for an invitation");
        (await taken.Content.ReadAsStringAsync()).Should().Be(await fresh.Content.ReadAsStringAsync());
        (await AuthTestHelper.LoginAsync(closed, "ada.closed@example.com")).Should().NotBeEmpty();
    }
}
