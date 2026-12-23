using System.Net.Http.Json;
using System.Text.Json;
using Chronos.Application.Common;
using Chronos.Domain.Users;
using Chronos.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Chronos.Api.Tests.TestSupport;

public static class AuthTestHelper
{
    public const string DefaultPassword = "TestPassword123";

    // An organization comes with its first Admin, whom most tests have no use for.
    public static async Task<Guid> CreateOrganizationAsync(HttpClient client, string? adminEmail = null)
    {
        var code = Guid.NewGuid().ToString("N")[..12];
        var response = await client.PostAsJsonAsync("/api/organizations", new
        {
            Name = "Test Organization",
            Code = code,
            Email = adminEmail ?? $"founder-{code}@example.com",
            DisplayName = "Founder",
            Password = DefaultPassword
        });
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<Guid>();
    }

    // Straight into the database, past the invitation a real user needs (InvitationEndpointsTests
    // covers that), purely for test setup.
    public static async Task<Guid> SeedUserAsync(
        WebApplicationFactory<Program> factory, Guid organizationId, string email, string displayName = "Test Employee", UserRole role = UserRole.Employee)
    {
        using var scope = factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ChronosDbContext>();
        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

        var user = new User(organizationId, email, displayName, hasher.Hash(DefaultPassword), role);
        dbContext.Users.Add(user);
        await dbContext.SaveChangesAsync();
        return user.Id;
    }

    public static async Task<string> SeedAndLoginAsync(
        WebApplicationFactory<Program> factory, HttpClient client, Guid organizationId, string email = "employee@example.com")
    {
        await SeedUserAsync(factory, organizationId, email);
        return await LoginAsync(client, email);
    }

    public static async Task<string> SeedAndLoginAsApproverAsync(
        WebApplicationFactory<Program> factory, HttpClient client, Guid organizationId, string email = "approver@example.com")
    {
        await SeedUserAsync(factory, organizationId, email, "Test Approver", UserRole.Approver);
        return await LoginAsync(client, email);
    }

    public static async Task<string> SeedAndLoginAsAdminAsync(
        WebApplicationFactory<Program> factory, HttpClient client, Guid organizationId, string email = "admin@example.com")
    {
        await SeedUserAsync(factory, organizationId, email, "Test Admin", UserRole.Admin);
        return await LoginAsync(client, email);
    }

    // The way docs/deployment.md does it: the app itself has no way to make someone a group Admin.
    public static async Task SetGroupAdminAsync(WebApplicationFactory<Program> factory, string email, bool isGroupAdmin = true)
    {
        using var scope = factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ChronosDbContext>();
        await dbContext.Users.Where(u => u.Email == email)
            .ExecuteUpdateAsync(update => update.SetProperty(u => u.IsGroupAdmin, isGroupAdmin));
    }

    public static async Task<string> LoginAsync(HttpClient client, string email)
    {
        var response = await client.PostAsJsonAsync("/api/auth/login", new { Email = email, Password = DefaultPassword });
        response.EnsureSuccessStatusCode();

        var json = await response.Content.ReadAsStringAsync();
        using var doc = JsonDocument.Parse(json);
        return doc.RootElement.GetProperty("token").GetString()!;
    }
}
