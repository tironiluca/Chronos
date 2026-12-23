using Chronos.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Chronos.Infrastructure.Persistence.Configurations;

public class InvitationConfiguration : IEntityTypeConfiguration<Invitation>
{
    public void Configure(EntityTypeBuilder<Invitation> builder)
    {
        builder.ToTable("Invitations");
        builder.HasKey(i => i.Id);
        builder.Property(i => i.Email).HasMaxLength(320).IsRequired();
        builder.Property(i => i.TokenHash).HasMaxLength(64).IsRequired();
        // SQLite and SQL Server give dates back without a kind, and the API would then send them
        // without the "Z" that tells a browser they are UTC.
        builder.Property(i => i.ExpiresAtUtc).HasConversion(date => date, date => DateTime.SpecifyKind(date, DateTimeKind.Utc));
        builder.HasIndex(i => i.TokenHash).IsUnique();
        builder.HasIndex(i => new { i.OrganizationId, i.Email }).IsUnique();
    }
}
