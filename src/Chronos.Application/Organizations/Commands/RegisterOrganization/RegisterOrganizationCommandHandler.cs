using Chronos.Application.Common;
using Chronos.Application.Users;
using Chronos.Domain.Organizations;
using Chronos.Domain.Users;
using MediatR;

namespace Chronos.Application.Organizations.Commands.RegisterOrganization;

public class RegisterOrganizationCommandHandler : IRequestHandler<RegisterOrganizationCommand, Result<Guid>>
{
    public const string RegistrationClosed =
        "New organizations can't be created here. To join an existing one, ask its Admin for an invitation.";

    private readonly RegistrationOptions _registration;
    private readonly IOrganizationRepository _organizationRepository;
    private readonly IUserRepository _userRepository;
    private readonly IPasswordHasher _passwordHasher;

    public RegisterOrganizationCommandHandler(
        RegistrationOptions registration,
        IOrganizationRepository organizationRepository,
        IUserRepository userRepository,
        IPasswordHasher passwordHasher)
    {
        _registration = registration;
        _organizationRepository = organizationRepository;
        _userRepository = userRepository;
        _passwordHasher = passwordHasher;
    }

    public async Task<Result<Guid>> Handle(RegisterOrganizationCommand request, CancellationToken cancellationToken)
    {
        // First, so a closed deployment doesn't tell anyone which codes and emails it already has.
        if (!_registration.AllowNewOrganizations)
            return Result.Failure<Guid>(RegistrationClosed);

        // Also enforced by RegisterOrganizationCommandValidator (via ValidationBehavior) before this
        // handler runs; kept as defense in depth for callers that bypass the pipeline.
        if (string.IsNullOrWhiteSpace(request.Name))
            return Result.Failure<Guid>("Organization name is required.");
        if (string.IsNullOrWhiteSpace(request.Code))
            return Result.Failure<Guid>("Organization code is required.");

        var code = request.Code.Trim().ToUpperInvariant();
        var existing = await _organizationRepository.GetByCodeAsync(code, cancellationToken);
        if (existing is not null)
            return Result.Failure<Guid>($"Organization code '{code}' is already registered.");

        if (await _userRepository.GetByEmailAsync(request.Email, cancellationToken) is not null)
            return Result.Failure<Guid>($"Email '{request.Email}' is already registered.");

        var organization = new Organization(request.Name, code);

        // Everyone else joins by an Admin's invitation, so the organization starts with one. Saved
        // together (the repositories share one DbContext): never an organization nobody can enter.
        var admin = new User(organization.Id, request.Email, request.DisplayName, _passwordHasher.Hash(request.Password), UserRole.Admin);

        await _organizationRepository.AddAsync(organization, cancellationToken);
        await _userRepository.AddAsync(admin, cancellationToken);
        await _organizationRepository.SaveChangesAsync(cancellationToken);

        return Result.Success(organization.Id);
    }
}
