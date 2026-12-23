using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Chronos.Api.Tests.TestSupport;
using Chronos.Application.Leave;
using Chronos.Domain.Leave;
using Chronos.Infrastructure.Persistence;
using FluentAssertions;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Chronos.Api.Tests;

public class GroupLeaveEndpointsTests : IClassFixture<WebApplicationFactory<Program>>
{
    private const string May = "/api/leave-requests/group?from=2031-05-01&to=2031-05-31";
    private readonly WebApplicationFactory<Program> _factory;
    private readonly HttpClient _client;

    public GroupLeaveEndpointsTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory.WithIsolatedSqlite();
        _client = _factory.CreateClient();
    }

    private void UseToken(string token) =>
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

    private async Task<Guid> SeedLeaveAsync(Guid organizationId, string name, DateOnly start, DateOnly end, Action<LeaveRequest>? review = null)
    {
        var userId = await AuthTestHelper.SeedUserAsync(_factory, organizationId, $"{Guid.NewGuid():N}@example.com", name);
        var request = new LeaveRequest(organizationId, userId, LeaveType.SickLeave, start, end);
        review?.Invoke(request);
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ChronosDbContext>();
        db.LeaveRequests.Add(request);
        await db.SaveChangesAsync();
        return request.Id;
    }

    [Fact]
    public async Task AGroupAdmin_SeesEveryOrganizationsLeave_WhateverTheirRole()
    {
        var own = await AuthTestHelper.CreateOrganizationAsync(_client);
        var other = await AuthTestHelper.CreateOrganizationAsync(_client);
        var quiet = await AuthTestHelper.CreateOrganizationAsync(_client);
        await SeedLeaveAsync(own, "Ada", new DateOnly(2031, 5, 5), new DateOnly(2031, 5, 9));
        await SeedLeaveAsync(other, "Cleo", new DateOnly(2031, 5, 20), new DateOnly(2031, 6, 2), l => l.Approve(Guid.NewGuid()));
        await SeedLeaveAsync(other, "Ben", new DateOnly(2031, 4, 28), new DateOnly(2031, 5, 1));
        await SeedLeaveAsync(other, "Dario", new DateOnly(2031, 5, 5), new DateOnly(2031, 5, 9), l => l.Reject(Guid.NewGuid(), "Private reason"));
        await SeedLeaveAsync(other, "Elin", new DateOnly(2031, 6, 1), new DateOnly(2031, 6, 9));
        await AuthTestHelper.SeedUserAsync(_factory, own, "group@example.com");
        await AuthTestHelper.SetGroupAdminAsync(_factory, "group@example.com");
        UseToken(await AuthTestHelper.LoginAsync(_client, "group@example.com"));

        var response = await _client.GetAsync(May);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await response.Content.ReadAsStringAsync()).Should().NotContain("Private reason");
        var organizations = (await response.Content.ReadFromJsonAsync<List<OrganizationLeaveDto>>())!.ToDictionary(o => o.OrganizationId, o => o.Leave);
        organizations[own].Select(l => l.RequesterName).Should().Equal("Ada");
        organizations[other].Select(l => (l.RequesterName, l.Type, l.Status)).Should()
            .Equal(("Ben", "SickLeave", "Pending"), ("Cleo", "SickLeave", "Approved"));
        organizations[quiet].Should().BeEmpty();
    }

    [Fact]
    public async Task AnyoneElse_IsRefused_AlsoAnAdmin()
    {
        var organizationId = await AuthTestHelper.CreateOrganizationAsync(_client);
        (await _client.GetAsync(May)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        UseToken(await AuthTestHelper.SeedAndLoginAsAdminAsync(_factory, _client, organizationId, "plain-admin@example.com"));
        (await _client.GetAsync(May)).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        UseToken(await AuthTestHelper.SeedAndLoginAsApproverAsync(_factory, _client, organizationId, "plain-approver@example.com"));
        (await _client.GetAsync(May)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task AGroupAdmin_StillCannotTouchAnotherOrganizationsLeave()
    {
        var own = await AuthTestHelper.CreateOrganizationAsync(_client);
        var other = await AuthTestHelper.CreateOrganizationAsync(_client);
        var leaveId = await SeedLeaveAsync(other, "Cleo", new DateOnly(2031, 5, 5), new DateOnly(2031, 5, 9));
        await AuthTestHelper.SeedAndLoginAsAdminAsync(_factory, _client, own, "group-and-admin@example.com");
        await AuthTestHelper.SetGroupAdminAsync(_factory, "group-and-admin@example.com");
        UseToken(await AuthTestHelper.LoginAsync(_client, "group-and-admin@example.com"));

        var approve = await _client.PostAsync($"/api/leave-requests/{leaveId}/approve", null);
        var reject = await _client.PostAsJsonAsync($"/api/leave-requests/{leaveId}/reject", new { Reason = "No" });
        var cancel = await _client.PostAsync($"/api/leave-requests/{leaveId}/cancel", null);

        foreach (var response in new[] { approve, reject, cancel })
        {
            response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
            (await response.Content.ReadAsStringAsync()).Should().Contain("was not found");
        }
        var ownList = await _client.GetFromJsonAsync<List<LeaveRequestDto>>("/api/leave-requests");
        ownList.Should().BeEmpty();
    }

    [Fact]
    public async Task ThePermission_ComesAndGoes_WithTheNextToken()
    {
        await AuthTestHelper.SeedUserAsync(_factory, await AuthTestHelper.CreateOrganizationAsync(_client), "renewed@example.com");
        await AuthTestHelper.LoginAsync(_client, "renewed@example.com");

        await AuthTestHelper.SetGroupAdminAsync(_factory, "renewed@example.com");
        (await RefreshAsync()).Should().BeTrue();
        (await _client.GetAsync(May)).StatusCode.Should().Be(HttpStatusCode.OK);

        await AuthTestHelper.SetGroupAdminAsync(_factory, "renewed@example.com", isGroupAdmin: false);
        (await RefreshAsync()).Should().BeFalse();
        (await _client.GetAsync(May)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    // Takes over the new token, and says whether it is a group Admin's.
    private async Task<bool> RefreshAsync()
    {
        var response = await _client.PostAsync("/api/auth/refresh", null);
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var login = await response.Content.ReadFromJsonAsync<JsonElement>();
        UseToken(login.GetProperty("token").GetString()!);
        return login.GetProperty("isGroupAdmin").GetBoolean();
    }

    [Fact]
    public async Task APeriodThatEndsBeforeItStarts_IsRefused()
    {
        await AuthTestHelper.SeedUserAsync(_factory, await AuthTestHelper.CreateOrganizationAsync(_client), "backwards@example.com");
        await AuthTestHelper.SetGroupAdminAsync(_factory, "backwards@example.com");
        UseToken(await AuthTestHelper.LoginAsync(_client, "backwards@example.com"));

        var response = await _client.GetAsync("/api/leave-requests/group?from=2031-05-31&to=2031-05-01");

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await response.Content.ReadAsStringAsync()).Should().Contain("End date cannot precede start date.");
    }
}
