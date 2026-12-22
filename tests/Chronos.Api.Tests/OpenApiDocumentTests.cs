using Chronos.Api.Tests.TestSupport;
using FluentAssertions;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Chronos.Api.Tests;

// docs/openapi.json is what the API reference on the project site is rendered from, so it has to
// follow the endpoints. After changing one, write it again with:
//   UPDATE_OPENAPI=1 dotnet test tests/Chronos.Api.Tests --filter OpenApiDocumentTests
public class OpenApiDocumentTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public OpenApiDocumentTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory.WithIsolatedSqlite();
    }

    [Fact]
    public async Task CommittedDocument_MatchesTheEndpoints()
    {
        var path = Path.Combine(RepositoryRoot(), "docs", "openapi.json");
        var current = Normalize(await _factory.CreateClient().GetStringAsync("/openapi/v1.json"));

        if (Environment.GetEnvironmentVariable("UPDATE_OPENAPI") == "1")
            await File.WriteAllTextAsync(path, current);

        Normalize(await File.ReadAllTextAsync(path)).Should().Be(current, "docs/openapi.json must be regenerated after an endpoint change (see this test)");
    }

    private static string Normalize(string json) => json.ReplaceLineEndings("\n").TrimEnd() + "\n";

    private static string RepositoryRoot()
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (!File.Exists(Path.Combine(directory!.FullName, "Chronos.sln"))) directory = directory.Parent;
        return directory.FullName;
    }
}
