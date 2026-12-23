using Chronos.Api;
using System.Text;
using System.Text.Json.Serialization;
using Chronos.Api.Endpoints;
using Chronos.Application.Common;
using Chronos.Application.Organizations;
using Chronos.Application.Projects.Commands.CreateProject;
using Chronos.Domain.Users;
using Chronos.Infrastructure;
using Chronos.Infrastructure.Security;
using FluentValidation;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddChronosInfrastructure(builder.Configuration);
builder.Services.AddMediatR(cfg =>
{
    cfg.RegisterServicesFromAssembly(typeof(CreateProjectCommand).Assembly);
    // Runs every IValidator<TRequest> registered below before a handler is invoked -- without
    // this, AddValidatorsFromAssembly only gets validators as far as DI construction; nothing
    // ever calls Validate/ValidateAsync on them (see ValidationBehavior).
    cfg.AddOpenBehavior(typeof(ValidationBehavior<,>));
});
builder.Services.AddValidatorsFromAssembly(typeof(CreateProjectCommand).Assembly);
builder.Services.AddSingleton(services =>
    services.GetRequiredService<IConfiguration>().GetSection(RegistrationOptions.SectionName).Get<RegistrationOptions>() ?? new());

var jwtOptions = builder.Configuration.GetSection(JwtOptions.SectionName).Get<JwtOptions>()
    ?? throw new InvalidOperationException($"Missing '{JwtOptions.SectionName}' configuration section.");

// SigningKey deliberately isn't in appsettings.json -- only appsettings.Development.json carries
// a (non-secret, dev/test-only) value. Every other environment must supply it out-of-band, e.g.
// `dotnet user-secrets set Jwt:SigningKey ...` locally, or a Jwt__SigningKey environment variable
// / Key Vault reference in real deployments -- never a value committed to source control.
if (string.IsNullOrWhiteSpace(jwtOptions.SigningKey))
    throw new InvalidOperationException(
        "Jwt:SigningKey is not configured. Set it via the Jwt__SigningKey environment variable, " +
        "a secret manager (e.g. Key Vault), or `dotnet user-secrets set Jwt:SigningKey <value>` for local dev.");

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtOptions.Issuer,
            ValidateAudience = true,
            ValidAudience = jwtOptions.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtOptions.SigningKey)),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(30)
        };
    });

builder.Services.AddAuthorization(options =>
{
    // Only Approvers/Admins may approve or reject a leave request -- an Employee can request
    // and cancel their own, never someone else's, and never approve anything.
    options.AddPolicy("ApproverOrAdmin", policy =>
        policy.RequireRole(nameof(UserRole.Approver), nameof(UserRole.Admin)));

    // Role promotion/demotion is an Admin-only action.
    options.AddPolicy("AdminOnly", policy =>
        policy.RequireRole(nameof(UserRole.Admin)));

    // Not a role: see User.IsGroupAdmin.
    options.AddPolicy("GroupAdmin", policy => policy.RequireClaim(ChronosClaimTypes.GroupAdmin));
});

// Endpoint request/response records use enums (e.g. LeaveType) by their string name over the
// wire -- without this, System.Text.Json only accepts their numeric value, and every request
// sending e.g. "Vacation" fails deserialization with a 400 before it ever reaches a handler.
builder.Services.ConfigureHttpJsonOptions(options =>
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddOpenApi(ApiDocumentation.Configure);
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy => policy
        .WithOrigins(builder.Configuration.GetSection("AllowedOrigins").Get<string[]>() ?? [])
        .AllowAnyHeader()
        .AllowAnyMethod());
});

var app = builder.Build();

// Applies whichever provider's migrations DI resolved ChronosDbContext to (see
// AddChronosInfrastructure) -- each provider owns its own migrations history, generated against
// its own DbContext subclass under Chronos.Infrastructure/Persistence/Migrations/<Provider>.
using (var scope = app.Services.CreateScope())
{
    var dbContext = scope.ServiceProvider.GetRequiredService<Chronos.Infrastructure.Persistence.ChronosDbContext>();
    dbContext.Database.Migrate();
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();

// Unauthenticated liveness + DB reachability probe for the hosting platform and smoke checks.
// Reports only up/down, never connection details.
app.MapGet("/api/health", async (Chronos.Infrastructure.Persistence.ChronosDbContext db, CancellationToken ct) =>
    await db.Database.CanConnectAsync(ct)
        ? Results.Ok(new { status = "ok", database = "ok" })
        : Results.Json(new { status = "degraded", database = "unreachable" }, statusCode: StatusCodes.Status503ServiceUnavailable))
    .WithTags("Health");

app.MapAuthEndpoints();
app.MapOrganizationEndpoints();
app.MapDepartmentEndpoints();
app.MapProjectEndpoints();
app.MapKanbanEndpoints();
app.MapLeaveEndpoints();
app.MapUserEndpoints();
app.MapInvitationEndpoints();
app.MapResourceAvailabilityEndpoints();

app.Run();

// Exposed so WebApplicationFactory<Program> can boot this app in-memory for integration tests.
public partial class Program { }
