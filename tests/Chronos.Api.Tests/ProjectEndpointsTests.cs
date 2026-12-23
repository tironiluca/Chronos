using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Chronos.Api.Tests.TestSupport;
using FluentAssertions;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Chronos.Api.Tests;

public class ProjectEndpointsTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;
    private readonly HttpClient _client;

    public ProjectEndpointsTests(WebApplicationFactory<Program> factory)
    {
        // Development environment wires the Sqlite connection string, overridden to a fresh temp
        // file per factory (see IsolatedTestFactory) so this test needs neither SQL Server nor
        // Docker, and doesn't collide with the other Api.Tests classes on disk.
        _factory = factory.WithIsolatedSqlite();
        _client = _factory.CreateClient();
    }

    private async Task AuthenticateAsync(Guid organizationId, string email = "project-owner@example.com")
    {
        var token = await AuthTestHelper.SeedAndLoginAsync(_factory, _client, organizationId, email);
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
    }

    [Fact]
    public async Task PostProject_WithoutToken_ReturnsUnauthorized()
    {
        var response = await _client.PostAsJsonAsync("/api/projects", new
        {
            Name = "Line 3 Upgrade",
            Code = "L3U",
            StartDate = new DateOnly(2026, 1, 1)
        });

        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task PostProject_WithValidPayload_ReturnsCreated()
    {
        await AuthenticateAsync(await AuthTestHelper.CreateOrganizationAsync(_client));

        var response = await _client.PostAsJsonAsync("/api/projects", new
        {
            Name = "Line 3 Upgrade",
            Code = "L3U",
            StartDate = new DateOnly(2026, 1, 1)
        });

        response.StatusCode.Should().Be(HttpStatusCode.Created);
    }

    private record ProjectResponse(Guid Id, string Name, string Code, string Status, List<TaskResponse> Tasks);
    private record TaskResponse(Guid Id, string Name, DateOnly StartDate, DateOnly EndDate, List<Guid> Dependencies);

    private async Task<Guid> CreateProjectAsync(string name, string code)
    {
        var response = await _client.PostAsJsonAsync("/api/projects", new { Name = name, Code = code, StartDate = new DateOnly(2026, 1, 1) });
        return await response.Content.ReadFromJsonAsync<Guid>();
    }

    [Fact]
    public async Task GetProjects_ReturnsOnlyCallerOrganizationProjects_WithTasks()
    {
        await AuthenticateAsync(await AuthTestHelper.CreateOrganizationAsync(_client), "project-lister-other@example.com");
        await CreateProjectAsync("Other Org Project", "OOP");

        await AuthenticateAsync(await AuthTestHelper.CreateOrganizationAsync(_client), "project-lister@example.com");
        var projectId = await CreateProjectAsync("Line 3 Upgrade", "L3U");
        await _client.PostAsJsonAsync($"/api/projects/{projectId}/tasks", new
        {
            Name = "Install PLC",
            StartDate = new DateOnly(2026, 1, 5),
            EndDate = new DateOnly(2026, 1, 10)
        });

        var response = await _client.GetAsync("/api/projects");
        var body = await response.Content.ReadFromJsonAsync<List<ProjectResponse>>();

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        body.Should().ContainSingle();
        body![0].Id.Should().Be(projectId);
        body[0].Status.Should().Be("Planned");
        body[0].Tasks.Should().ContainSingle(t => t.Name == "Install PLC" && t.Dependencies.Count == 0);
    }

    [Fact]
    public async Task GetProjects_WithoutToken_ReturnsUnauthorized()
    {
        var response = await _client.GetAsync("/api/projects");

        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task GetProjectById_InCallerOrganization_ReturnsProject()
    {
        await AuthenticateAsync(await AuthTestHelper.CreateOrganizationAsync(_client), "project-reader@example.com");
        var projectId = await CreateProjectAsync("Line 3 Upgrade", "L3U");

        var response = await _client.GetAsync($"/api/projects/{projectId}");
        var body = await response.Content.ReadFromJsonAsync<ProjectResponse>();

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        body!.Code.Should().Be("L3U");
        body.Tasks.Should().BeEmpty();
    }

    [Fact]
    public async Task GetProjectById_InAnotherOrganization_ReturnsBadRequest()
    {
        await AuthenticateAsync(await AuthTestHelper.CreateOrganizationAsync(_client), "project-reader-owner@example.com");
        var projectId = await CreateProjectAsync("Line 3 Upgrade", "L3U");

        await AuthenticateAsync(await AuthTestHelper.CreateOrganizationAsync(_client), "project-reader-intruder@example.com");
        var response = await _client.GetAsync($"/api/projects/{projectId}");

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task PostProject_WithCodeAlreadyUsedInOrganization_ReturnsBadRequest()
    {
        await AuthenticateAsync(await AuthTestHelper.CreateOrganizationAsync(_client), "project-duplicate@example.com");
        await CreateProjectAsync("Line 3 Upgrade", "L3U");

        var response = await _client.PostAsJsonAsync("/api/projects", new
        {
            Name = "Another project",
            Code = " l3u ",
            StartDate = new DateOnly(2026, 1, 1)
        });

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await response.Content.ReadFromJsonAsync<string>()).Should().Contain("L3U");
    }

    [Fact]
    public async Task PostProject_WithCodeUsedByAnotherOrganization_ReturnsCreated()
    {
        await AuthenticateAsync(await AuthTestHelper.CreateOrganizationAsync(_client), "project-code-org-a@example.com");
        await CreateProjectAsync("Line 3 Upgrade", "L3U");

        await AuthenticateAsync(await AuthTestHelper.CreateOrganizationAsync(_client), "project-code-org-b@example.com");
        var response = await _client.PostAsJsonAsync("/api/projects", new
        {
            Name = "Line 3 Upgrade",
            Code = "L3U",
            StartDate = new DateOnly(2026, 1, 1)
        });

        response.StatusCode.Should().Be(HttpStatusCode.Created);
    }

    private void UseToken(string token) => _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

    private async Task<Guid> CreateNamedProjectAsync(string name = "Lien 3", string code = "L3U") =>
        await (await _client.PostAsJsonAsync("/api/projects", new { Name = name, Code = code, StartDate = new DateOnly(2026, 1, 5) }))
            .Content.ReadFromJsonAsync<Guid>();

    private Task<System.Text.Json.JsonElement> GetProjectAsync(Guid projectId) =>
        _client.GetFromJsonAsync<System.Text.Json.JsonElement>($"/api/projects/{projectId}");

    [Fact]
    public async Task PatchName_ChangesNameAndCode_AndRefusesATakenOrEmptyOne()
    {
        await AuthenticateAsync(await AuthTestHelper.CreateOrganizationAsync(_client), "project-renamer@example.com");
        var projectId = await CreateNamedProjectAsync();
        await CreateNamedProjectAsync("Warehouse move", "WHM");
        var url = $"/api/projects/{projectId}/name";

        (await _client.PatchAsJsonAsync(url, new { Name = "Line 3", Code = "ln3" })).StatusCode.Should().Be(HttpStatusCode.NoContent);
        var taken = await _client.PatchAsJsonAsync(url, new { Name = "Line 3", Code = "whm" });
        taken.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await taken.Content.ReadFromJsonAsync<string>()).Should().Be("Project code 'WHM' is already registered for this organization.");
        (await _client.PatchAsJsonAsync(url, new { Name = " ", Code = "LN3" })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await _client.PatchAsJsonAsync(url, new { Name = "Line 3" })).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        var project = await GetProjectAsync(projectId);
        (project.GetProperty("name").GetString(), project.GetProperty("code").GetString()).Should().Be(("Line 3", "LN3"));
    }

    [Fact]
    public async Task Status_CanBeSetToActiveThenCompletedThenReopened()
    {
        await AuthenticateAsync(await AuthTestHelper.CreateOrganizationAsync(_client), "project-closer@example.com");
        var projectId = await CreateNamedProjectAsync();
        async Task<(string?, string?)> StatusAsync()
        {
            var project = await GetProjectAsync(projectId);
            return (project.GetProperty("status").GetString(), project.GetProperty("endDate").GetString());
        }

        (await _client.PostAsync($"/api/projects/{projectId}/activate", null)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await StatusAsync()).Should().Be(("Active", null));

        foreach (var refused in new object[] { new { EndDate = "2026-01-04" }, new { } })
            (await _client.PostAsJsonAsync($"/api/projects/{projectId}/complete", refused)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await _client.PostAsJsonAsync($"/api/projects/{projectId}/complete", new { EndDate = "2026-03-31" })).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await StatusAsync()).Should().Be(("Completed", "2026-03-31"));

        (await _client.PostAsync($"/api/projects/{projectId}/reopen", null)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await StatusAsync()).Should().Be(("Active", null));
        (await _client.PostAsync($"/api/projects/{projectId}/reopen", null)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task DeleteProject_TakesAnAdmin_AndLeavesItsBoardStandingAlone()
    {
        var organizationId = await AuthTestHelper.CreateOrganizationAsync(_client);
        await AuthenticateAsync(organizationId, "project-employee@example.com");
        var projectId = await CreateNamedProjectAsync();
        var taskId = await (await _client.PostAsJsonAsync($"/api/projects/{projectId}/tasks",
            new { Name = "Install PLC", StartDate = new DateOnly(2026, 1, 5), EndDate = new DateOnly(2026, 1, 9) })).Content.ReadFromJsonAsync<Guid>();
        var boardId = await (await _client.PostAsJsonAsync("/api/boards", new { Name = "Line 3 Kanban", ProjectId = projectId })).Content.ReadFromJsonAsync<Guid>();
        Task<System.Text.Json.JsonElement> BoardAsync() => _client.GetFromJsonAsync<System.Text.Json.JsonElement>($"/api/boards/{boardId}");
        var columnId = (await BoardAsync()).GetProperty("columns")[0].GetProperty("id").GetGuid();
        await _client.PostAsJsonAsync($"/api/boards/{boardId}/columns/{columnId}/cards", new { Title = "Order the PLC", GanttTaskId = taskId });

        (await _client.DeleteAsync($"/api/projects/{projectId}")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        UseToken(await AuthTestHelper.SeedAndLoginAsApproverAsync(_factory, _client, organizationId, "project-approver@example.com"));
        (await _client.DeleteAsync($"/api/projects/{projectId}")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await GetProjectAsync(projectId)).GetProperty("tasks").GetArrayLength().Should().Be(1);

        UseToken(await AuthTestHelper.SeedAndLoginAsAdminAsync(_factory, _client, organizationId, "project-admin@example.com"));
        (await _client.DeleteAsync($"/api/projects/{projectId}")).StatusCode.Should().Be(HttpStatusCode.NoContent);

        (await _client.GetAsync($"/api/projects/{projectId}")).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var board = await BoardAsync();
        board.GetProperty("projectId").GetString().Should().BeNull();
        var card = board.GetProperty("columns")[0].GetProperty("cards").EnumerateArray().Should().ContainSingle().Subject;
        card.GetProperty("ganttTaskId").GetString().Should().BeNull();
        await CreateNamedProjectAsync(); // its code is free again
        (await _client.GetFromJsonAsync<System.Text.Json.JsonElement>("/api/projects")).GetArrayLength().Should().Be(1);
    }

    [Fact]
    public async Task ChangingAProject_OfAnotherOrganization_ReturnsTheSameNotFound_AlsoForAnAdmin()
    {
        await AuthenticateAsync(await AuthTestHelper.CreateOrganizationAsync(_client), "project-owner-2@example.com");
        var projectId = await CreateNamedProjectAsync();
        var owner = _client.DefaultRequestHeaders.Authorization;
        UseToken(await AuthTestHelper.SeedAndLoginAsAdminAsync(_factory, _client, await AuthTestHelper.CreateOrganizationAsync(_client), "project-intruder@example.com"));

        foreach (var response in new[]
        {
            await _client.PatchAsJsonAsync($"/api/projects/{projectId}/name", new { Name = "Mine", Code = "MINE" }),
            await _client.PostAsync($"/api/projects/{projectId}/activate", null),
            await _client.PostAsJsonAsync($"/api/projects/{projectId}/complete", new { EndDate = "2026-03-31" }),
            await _client.PostAsync($"/api/projects/{projectId}/reopen", null),
            await _client.PostAsync($"/api/projects/{projectId}/hold", null),
            await _client.PostAsync($"/api/projects/{projectId}/cancel", null),
            await _client.PatchAsJsonAsync($"/api/projects/{projectId}/start-date", new { StartDate = "2026-02-01" }),
            await _client.DeleteAsync($"/api/projects/{projectId}")
        })
        {
            response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
            (await response.Content.ReadFromJsonAsync<string>()).Should().Be($"Project '{projectId}' was not found.");
        }

        _client.DefaultRequestHeaders.Authorization = owner;
        var project = await GetProjectAsync(projectId);
        (project.GetProperty("name").GetString(), project.GetProperty("status").GetString(), project.GetProperty("startDate").GetString())
            .Should().Be(("Lien 3", "Planned", "2026-01-05"));
    }

    [Fact]
    public async Task HoldCancelAndStartDate_ChangeTheProject_AndRefuseWhatDoesNotFit()
    {
        await AuthenticateAsync(await AuthTestHelper.CreateOrganizationAsync(_client), "project-pauser@example.com");
        var projectId = await CreateNamedProjectAsync();
        async Task<string?> StatusAfterAsync(string action, HttpStatusCode expected = HttpStatusCode.NoContent)
        {
            (await _client.PostAsync($"/api/projects/{projectId}/{action}", null)).StatusCode.Should().Be(expected, action);
            return (await GetProjectAsync(projectId)).GetProperty("status").GetString();
        }
        Task<HttpResponseMessage> StartOnAsync(object body) => _client.PatchAsJsonAsync($"/api/projects/{projectId}/start-date", body);

        (await StatusAfterAsync("hold", HttpStatusCode.BadRequest)).Should().Be("Planned");
        (await StatusAfterAsync("activate")).Should().Be("Active");
        (await StatusAfterAsync("hold")).Should().Be("OnHold");
        (await StatusAfterAsync("reopen")).Should().Be("Active");
        (await StatusAfterAsync("cancel")).Should().Be("Cancelled");
        (await StatusAfterAsync("cancel", HttpStatusCode.BadRequest)).Should().Be("Cancelled");
        (await StatusAfterAsync("reopen")).Should().Be("Active");

        (await StartOnAsync(new { StartDate = "2026-02-01" })).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await StartOnAsync(new { })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await _client.PostAsJsonAsync($"/api/projects/{projectId}/complete", new { EndDate = "2026-03-31" })).StatusCode.Should().Be(HttpStatusCode.NoContent);
        var refused = await StartOnAsync(new { StartDate = "2026-04-01" });
        refused.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await refused.Content.ReadFromJsonAsync<string>()).Should().Be("The project ended on 2026-03-31, so it cannot start on 2026-04-01.");
        (await GetProjectAsync(projectId)).GetProperty("startDate").GetString().Should().Be("2026-02-01");
    }
}
