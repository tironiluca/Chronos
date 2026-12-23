using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Chronos.Api.Tests.TestSupport;
using FluentAssertions;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Chronos.Api.Tests;

public class KanbanEndpointsTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;
    private readonly HttpClient _client;

    public KanbanEndpointsTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory.WithIsolatedSqlite();
        _client = _factory.CreateClient();
    }

    private void UseToken(string token) =>
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

    private async Task<Guid> CreateBoardAsync(string name = "Line 3 Kanban") =>
        await (await _client.PostAsJsonAsync("/api/boards", new { Name = name, ProjectId = (Guid?)null }))
            .Content.ReadFromJsonAsync<Guid>();

    private async Task<Guid> CreateColumnAsync(Guid boardId, string name = "To Do", int order = 0) =>
        await (await _client.PostAsJsonAsync($"/api/boards/{boardId}/columns", new { Name = name, Order = order }))
            .Content.ReadFromJsonAsync<Guid>();

    [Fact]
    public async Task PostBoard_WithValidPayload_ReturnsCreated()
    {
        UseToken(await AuthTestHelper.SeedAndLoginAsync(_factory, _client, await AuthTestHelper.CreateOrganizationAsync(_client), "board-owner-1@example.com"));

        var response = await _client.PostAsJsonAsync("/api/boards", new { Name = "Line 3 Kanban", ProjectId = (Guid?)null });

        response.StatusCode.Should().Be(HttpStatusCode.Created);
    }

    [Fact]
    public async Task PostBoard_WithProjectInAnotherOrganization_ReturnsBadRequest()
    {
        var otherOrgToken = await AuthTestHelper.SeedAndLoginAsync(_factory, _client, await AuthTestHelper.CreateOrganizationAsync(_client), "board-other-owner@example.com");
        UseToken(otherOrgToken);
        var otherOrgProjectResponse = await _client.PostAsJsonAsync("/api/projects", new
        {
            Name = "Other Org Project",
            Code = "OOP",
            StartDate = new DateOnly(2026, 1, 1)
        });
        var otherOrgProjectId = await otherOrgProjectResponse.Content.ReadFromJsonAsync<Guid>();

        UseToken(await AuthTestHelper.SeedAndLoginAsync(_factory, _client, await AuthTestHelper.CreateOrganizationAsync(_client), "board-owner-2@example.com"));
        var response = await _client.PostAsJsonAsync("/api/boards", new { Name = "Line 3 Kanban", ProjectId = otherOrgProjectId });

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task GetBoards_OnlyReturnsTheCallersOwnOrganization()
    {
        UseToken(await AuthTestHelper.SeedAndLoginAsync(_factory, _client, await AuthTestHelper.CreateOrganizationAsync(_client), "board-org-a@example.com"));
        await CreateBoardAsync("Org A Board");

        UseToken(await AuthTestHelper.SeedAndLoginAsync(_factory, _client, await AuthTestHelper.CreateOrganizationAsync(_client), "board-org-b@example.com"));
        await CreateBoardAsync("Org B Board");

        var response = await _client.GetAsync("/api/boards");
        var body = await response.Content.ReadFromJsonAsync<List<object>>();

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        body.Should().ContainSingle(); // only orgB's board, since the client is now logged in as orgB's user
    }

    [Fact]
    public async Task GetBoardById_ForBoardInAnotherOrganization_ReturnsBadRequest()
    {
        UseToken(await AuthTestHelper.SeedAndLoginAsync(_factory, _client, await AuthTestHelper.CreateOrganizationAsync(_client), "board-owner-3@example.com"));
        var boardId = await CreateBoardAsync();

        UseToken(await AuthTestHelper.SeedAndLoginAsync(_factory, _client, await AuthTestHelper.CreateOrganizationAsync(_client), "board-intruder-1@example.com"));
        var response = await _client.GetAsync($"/api/boards/{boardId}");

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task PostColumn_ThenPostCard_ThenGetBoard_ReturnsColumnWithCard()
    {
        UseToken(await AuthTestHelper.SeedAndLoginAsync(_factory, _client, await AuthTestHelper.CreateOrganizationAsync(_client), "board-owner-4@example.com"));
        var boardId = await CreateBoardAsync();
        var columnId = await CreateColumnAsync(boardId);

        var cardResponse = await _client.PostAsJsonAsync($"/api/boards/{boardId}/columns/{columnId}/cards", new
        {
            Title = "Install PLC",
            GanttTaskId = (Guid?)null
        });
        cardResponse.StatusCode.Should().Be(HttpStatusCode.Created);

        var boardResponse = await _client.GetAsync($"/api/boards/{boardId}");
        var json = await boardResponse.Content.ReadAsStringAsync();

        boardResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        json.Should().Contain("Install PLC");
    }

    [Fact]
    public async Task PatchAssignee_WithUserInSameOrganization_ReturnsNoContent()
    {
        var organizationId = await AuthTestHelper.CreateOrganizationAsync(_client);
        UseToken(await AuthTestHelper.SeedAndLoginAsync(_factory, _client, organizationId, "board-owner-5@example.com"));
        var boardId = await CreateBoardAsync();
        var columnId = await CreateColumnAsync(boardId);
        var cardResponse = await _client.PostAsJsonAsync($"/api/boards/{boardId}/columns/{columnId}/cards", new
        {
            Title = "Install PLC",
            GanttTaskId = (Guid?)null
        });
        var cardId = await cardResponse.Content.ReadFromJsonAsync<Guid>();

        var assigneeUserId = await AuthTestHelper.SeedUserAsync(_factory, organizationId, "board-assignee-1@example.com", "Card Assignee");

        var response = await _client.PatchAsJsonAsync(
            $"/api/boards/{boardId}/columns/{columnId}/cards/{cardId}/assignee", new { UserId = assigneeUserId });

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
    }

    [Fact]
    public async Task PatchAssignee_WithUserInAnotherOrganization_ReturnsBadRequest()
    {
        var organizationId = await AuthTestHelper.CreateOrganizationAsync(_client);
        UseToken(await AuthTestHelper.SeedAndLoginAsync(_factory, _client, organizationId, "board-owner-6@example.com"));
        var boardId = await CreateBoardAsync();
        var columnId = await CreateColumnAsync(boardId);
        var cardResponse = await _client.PostAsJsonAsync($"/api/boards/{boardId}/columns/{columnId}/cards", new
        {
            Title = "Install PLC",
            GanttTaskId = (Guid?)null
        });
        var cardId = await cardResponse.Content.ReadFromJsonAsync<Guid>();

        var outsiderUserId = await AuthTestHelper.SeedUserAsync(_factory, await AuthTestHelper.CreateOrganizationAsync(_client), "board-outsider@example.com", "Outsider");

        var ownerToken = await AuthTestHelper.SeedAndLoginAsync(_factory, _client, organizationId, "board-owner-6b@example.com");
        UseToken(ownerToken);

        var response = await _client.PatchAsJsonAsync(
            $"/api/boards/{boardId}/columns/{columnId}/cards/{cardId}/assignee", new { UserId = outsiderUserId });

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    private async Task<Guid> CreateCardAsync(Guid boardId, Guid columnId, string title = "Install PLC") =>
        await (await _client.PostAsJsonAsync($"/api/boards/{boardId}/columns/{columnId}/cards", new { Title = title, GanttTaskId = (Guid?)null }))
            .Content.ReadFromJsonAsync<Guid>();

    [Fact]
    public async Task PatchCardColumn_MovesCardToTargetColumn()
    {
        UseToken(await AuthTestHelper.SeedAndLoginAsync(_factory, _client, await AuthTestHelper.CreateOrganizationAsync(_client), "board-mover-1@example.com"));
        var boardId = await CreateBoardAsync();
        var todo = await CreateColumnAsync(boardId, "To Do", 0);
        var done = await CreateColumnAsync(boardId, "Done", 1);
        var cardId = await CreateCardAsync(boardId, todo);

        var response = await _client.PatchAsJsonAsync(
            $"/api/boards/{boardId}/columns/{todo}/cards/{cardId}/column", new { TargetColumnId = done });

        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        var board = await _client.GetFromJsonAsync<System.Text.Json.JsonElement>($"/api/boards/{boardId}");
        var columns = board.GetProperty("columns").EnumerateArray()
            .ToDictionary(c => c.GetProperty("id").GetGuid(), c => c.GetProperty("cards"));
        columns[todo].GetArrayLength().Should().Be(0);
        columns[done].EnumerateArray().Select(c => c.GetProperty("id").GetGuid()).Should().Equal(cardId);
    }

    [Fact]
    public async Task PatchCardColumn_ToColumnOfAnotherBoard_ReturnsBadRequest()
    {
        UseToken(await AuthTestHelper.SeedAndLoginAsync(_factory, _client, await AuthTestHelper.CreateOrganizationAsync(_client), "board-mover-2@example.com"));
        var boardId = await CreateBoardAsync();
        var todo = await CreateColumnAsync(boardId, "To Do", 0);
        var cardId = await CreateCardAsync(boardId, todo);
        var otherBoardColumn = await CreateColumnAsync(await CreateBoardAsync("Other board"), "Done", 0);

        var response = await _client.PatchAsJsonAsync(
            $"/api/boards/{boardId}/columns/{todo}/cards/{cardId}/column", new { TargetColumnId = otherBoardColumn });

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task PatchCardColumn_ForBoardInAnotherOrganization_ReturnsBadRequest()
    {
        UseToken(await AuthTestHelper.SeedAndLoginAsync(_factory, _client, await AuthTestHelper.CreateOrganizationAsync(_client), "board-mover-3@example.com"));
        var boardId = await CreateBoardAsync();
        var todo = await CreateColumnAsync(boardId, "To Do", 0);
        var done = await CreateColumnAsync(boardId, "Done", 1);
        var cardId = await CreateCardAsync(boardId, todo);
        UseToken(await AuthTestHelper.SeedAndLoginAsync(_factory, _client, await AuthTestHelper.CreateOrganizationAsync(_client), "board-mover-intruder@example.com"));

        var response = await _client.PatchAsJsonAsync(
            $"/api/boards/{boardId}/columns/{todo}/cards/{cardId}/column", new { TargetColumnId = done });

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    private Task<System.Text.Json.JsonElement> GetBoardAsync(Guid boardId) =>
        _client.GetFromJsonAsync<System.Text.Json.JsonElement>($"/api/boards/{boardId}");

    [Fact]
    public async Task Rename_BoardColumnAndCard_ShowsTheNewNames()
    {
        UseToken(await AuthTestHelper.SeedAndLoginAsync(_factory, _client, await AuthTestHelper.CreateOrganizationAsync(_client), "board-renamer@example.com"));
        var boardId = await CreateBoardAsync("Lien 3");
        var column = (await GetBoardAsync(boardId)).GetProperty("columns")[0].GetProperty("id").GetGuid();
        var cardId = await CreateCardAsync(boardId, column, "Instal PLC");

        var responses = new[]
        {
            await _client.PatchAsJsonAsync($"/api/boards/{boardId}/name", new { Name = "Line 3" }),
            await _client.PatchAsJsonAsync($"/api/boards/{boardId}/columns/{column}/name", new { Name = "Backlog" }),
            await _client.PatchAsJsonAsync($"/api/boards/{boardId}/columns/{column}/cards/{cardId}/title", new { Title = "Install PLC" })
        };

        responses.Should().OnlyContain(r => r.StatusCode == HttpStatusCode.NoContent);
        var board = await GetBoardAsync(boardId);
        board.GetProperty("name").GetString().Should().Be("Line 3");
        board.GetProperty("columns")[0].GetProperty("name").GetString().Should().Be("Backlog");
        board.GetProperty("columns")[0].GetProperty("cards")[0].GetProperty("title").GetString().Should().Be("Install PLC");
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData(null)]
    public async Task Rename_ToNothing_ReturnsBadRequest(string? name)
    {
        UseToken(await AuthTestHelper.SeedAndLoginAsync(_factory, _client, await AuthTestHelper.CreateOrganizationAsync(_client), $"board-renamer-{Guid.NewGuid():N}@example.com"));
        var boardId = await CreateBoardAsync();
        var column = await CreateColumnAsync(boardId);
        var cardId = await CreateCardAsync(boardId, column);

        var responses = new[]
        {
            await _client.PatchAsJsonAsync($"/api/boards/{boardId}/name", new { Name = name }),
            await _client.PatchAsJsonAsync($"/api/boards/{boardId}/columns/{column}/name", new { Name = name }),
            await _client.PatchAsJsonAsync($"/api/boards/{boardId}/columns/{column}/cards/{cardId}/title", new { Title = name })
        };

        responses.Should().OnlyContain(r => r.StatusCode == HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Delete_CardThenColumnThenBoard_RemovesEach_AndAColumnWithCardsIsRefused()
    {
        UseToken(await AuthTestHelper.SeedAndLoginAsync(_factory, _client, await AuthTestHelper.CreateOrganizationAsync(_client), "board-deleter-1@example.com"));
        var boardId = await CreateBoardAsync();
        var column = await CreateColumnAsync(boardId, "Blocked", 3);
        var cardId = await CreateCardAsync(boardId, column);

        var refused = await _client.DeleteAsync($"/api/boards/{boardId}/columns/{column}");
        refused.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await refused.Content.ReadFromJsonAsync<string>()).Should().Be("Column 'Blocked' still has cards. Move or delete them first.");

        (await _client.DeleteAsync($"/api/boards/{boardId}/columns/{column}/cards/{cardId}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await _client.DeleteAsync($"/api/boards/{boardId}/columns/{column}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await GetBoardAsync(boardId)).GetProperty("columns").EnumerateArray()
            .Select(c => c.GetProperty("name").GetString()).Should().Equal("To Do", "In Progress", "Done");

        (await _client.DeleteAsync($"/api/boards/{boardId}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await _client.GetAsync($"/api/boards/{boardId}")).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await _client.GetFromJsonAsync<System.Text.Json.JsonElement>("/api/boards")).GetArrayLength().Should().Be(0);
    }

    [Fact]
    public async Task RenameAndDelete_ForBoardInAnotherOrganization_ReturnTheSameNotFound_AndChangeNothing()
    {
        var owner = await AuthTestHelper.SeedAndLoginAsync(_factory, _client, await AuthTestHelper.CreateOrganizationAsync(_client), "board-deleter-2@example.com");
        UseToken(owner);
        var boardId = await CreateBoardAsync();
        var column = (await GetBoardAsync(boardId)).GetProperty("columns")[0].GetProperty("id").GetGuid();
        var cardId = await CreateCardAsync(boardId, column);
        var before = (await GetBoardAsync(boardId)).GetRawText();
        UseToken(await AuthTestHelper.SeedAndLoginAsync(_factory, _client, await AuthTestHelper.CreateOrganizationAsync(_client), "board-deleter-intruder@example.com"));

        var responses = new[]
        {
            await _client.PatchAsJsonAsync($"/api/boards/{boardId}/name", new { Name = "Mine" }),
            await _client.PatchAsJsonAsync($"/api/boards/{boardId}/columns/{column}/name", new { Name = "Mine" }),
            await _client.PatchAsJsonAsync($"/api/boards/{boardId}/columns/{column}/cards/{cardId}/title", new { Title = "Mine" }),
            await _client.DeleteAsync($"/api/boards/{boardId}/columns/{column}/cards/{cardId}"),
            await _client.DeleteAsync($"/api/boards/{boardId}/columns/{column}"),
            await _client.DeleteAsync($"/api/boards/{boardId}")
        };

        foreach (var response in responses)
        {
            response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
            (await response.Content.ReadFromJsonAsync<string>()).Should().Be($"Board '{boardId}' was not found.");
        }
        UseToken(owner);
        (await GetBoardAsync(boardId)).GetRawText().Should().Be(before);
    }

    [Fact]
    public async Task Cards_ComeInTheOrderTheyWereAdded_AndCanBeMovedAboveAnother()
    {
        UseToken(await AuthTestHelper.SeedAndLoginAsync(_factory, _client, await AuthTestHelper.CreateOrganizationAsync(_client), "board-sorter@example.com"));
        var boardId = await CreateBoardAsync();
        var todo = await CreateColumnAsync(boardId, "Backlog", 7);
        var done = await CreateColumnAsync(boardId, "Shipped", 8);
        var ids = new Dictionary<string, Guid>();
        foreach (var title in new[] { "A", "B", "C", "D", "E", "F" })
            ids[title] = await CreateCardAsync(boardId, todo, title);
        async Task<string> TitlesAsync(Guid columnId) => string.Concat((await GetBoardAsync(boardId)).GetProperty("columns").EnumerateArray()
            .Single(c => c.GetProperty("id").GetGuid() == columnId).GetProperty("cards").EnumerateArray().Select(c => c.GetProperty("title").GetString()));
        Task<HttpResponseMessage> MoveAsync(string title, Guid from, Guid to, string? before) => _client.PatchAsJsonAsync(
            $"/api/boards/{boardId}/columns/{from}/cards/{ids[title]}/column", new { TargetColumnId = to, BeforeCardId = before is null ? (Guid?)null : ids[before] });

        (await TitlesAsync(todo)).Should().Be("ABCDEF");

        (await MoveAsync("E", todo, todo, "A")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await MoveAsync("B", todo, todo, null)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await TitlesAsync(todo)).Should().Be("EACDFB");

        (await MoveAsync("C", todo, done, null)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await MoveAsync("F", todo, done, "C")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await TitlesAsync(done)).Should().Be("FC");

        var refused = await MoveAsync("A", todo, todo, "C"); // C is in the other column by now
        refused.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await refused.Content.ReadFromJsonAsync<string>()).Should().Be($"Card '{ids["C"]}' was not found.");
        (await TitlesAsync(todo)).Should().Be("EADB");
    }
}
