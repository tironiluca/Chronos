using Chronos.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Chronos.Infrastructure.Persistence.Configurations;

public class UserSessionConfiguration : IEntityTypeConfiguration<UserSession>
{
    public void Configure(EntityTypeBuilder<UserSession> builder)
    {
        builder.ToTable("UserSessions");
        builder.HasKey(s => s.Id);
        builder.Property(s => s.TokenHash).HasMaxLength(64).IsRequired();
        // Same reason as in InvitationConfiguration: without it the cookie's expiry is off by the
        // server's time zone on SQLite and SQL Server.
        builder.Property(s => s.ExpiresAtUtc).HasConversion(date => date, date => DateTime.SpecifyKind(date, DateTimeKind.Utc));
        builder.HasIndex(s => s.TokenHash).IsUnique();
        builder.HasIndex(s => s.UserId);
    }
}
