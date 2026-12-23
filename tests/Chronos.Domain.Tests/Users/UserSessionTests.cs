using Chronos.Domain.Users;
using FluentAssertions;
using Xunit;

namespace Chronos.Domain.Tests.Users;

public class UserSessionTests
{
    private static readonly DateTime Start = new(2026, 1, 8, 12, 0, 0, DateTimeKind.Utc);
    private readonly UserSession _session = new(Guid.NewGuid(), "hash", Start);

    [Fact]
    public void ExpiresALifetimeAfterItsLastUse()
    {
        _session.IsExpired(Start + UserSession.Lifetime - TimeSpan.FromSeconds(1)).Should().BeFalse();
        _session.IsExpired(Start + UserSession.Lifetime).Should().BeTrue();

        _session.Extend(Start.AddDays(10));

        _session.ExpiresAtUtc.Should().Be(Start.AddDays(10) + UserSession.Lifetime);
    }

    [Fact]
    public void Extend_ChangesNothing_WithinADay()
    {
        _session.Extend(Start.AddHours(23));

        _session.ExpiresAtUtc.Should().Be(Start + UserSession.Lifetime);
    }
}
