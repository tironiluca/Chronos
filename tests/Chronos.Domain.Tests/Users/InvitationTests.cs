using Chronos.Domain.Users;
using FluentAssertions;
using Xunit;

namespace Chronos.Domain.Tests.Users;

public class InvitationTests
{
    private static readonly DateTime Expiry = new(2026, 1, 8, 12, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void Constructor_NormalizesTheEmailLikeUserDoes()
    {
        var invitation = new Invitation(Guid.NewGuid(), " Bea@Example.com ", UserRole.Employee, "hash", Expiry);

        invitation.Email.Should().Be("bea@example.com");
    }

    [Theory]
    [InlineData(-1, false)]
    [InlineData(0, true)]
    [InlineData(1, true)]
    public void IsExpired_FromTheMomentItExpires(int secondsAfterExpiry, bool expected)
    {
        var invitation = new Invitation(Guid.NewGuid(), "bea@example.com", UserRole.Employee, "hash", Expiry);

        invitation.IsExpired(Expiry.AddSeconds(secondsAfterExpiry)).Should().Be(expected);
    }

    [Theory]
    [InlineData("", "hash")]
    [InlineData("bea@example.com", " ")]
    public void Constructor_WithoutEmailOrTokenHash_Throws(string email, string tokenHash)
    {
        var act = () => new Invitation(Guid.NewGuid(), email, UserRole.Employee, tokenHash, Expiry);

        act.Should().Throw<ArgumentException>();
    }
}
