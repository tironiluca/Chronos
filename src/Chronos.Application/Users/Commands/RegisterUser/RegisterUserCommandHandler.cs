using Chronos.Application.Common;
using Chronos.Application.Organizations;
using Chronos.Domain.Users;
using MediatR;

namespace Chronos.Application.Users.Commands.RegisterUser;

public class RegisterUserCommandHandler : IRequestHandler<RegisterUserCommand, Result<Guid>>
{
    private readonly IUserRepository _userRepository;
    private readonly IOrganizationRepository _organizationRepository;
    private readonly IPasswordHasher _passwordHasher;

    public RegisterUserCommandHandler(
        IUserRepository userRepository, IOrganizationRepository organizationRepository, IPasswordHasher passwordHasher)
    {
        _userRepository = userRepository;
        _organizationRepository = organizationRepository;
        _passwordHasher = passwordHasher;
    }

    public async Task<Result<Guid>> Handle(RegisterUserCommand request, CancellationToken cancellationToken)
    {
        // User.OrganizationId is a plain scalar with no FK behind it, so nothing else would stop a
        // mistyped id from creating a user stranded in an organization that doesn't exist.
        var organization = await _organizationRepository.GetByIdAsync(request.OrganizationId, cancellationToken);
        if (organization is null)
            return Result.Failure<Guid>($"Organization '{request.OrganizationId}' was not found.");

        var existing = await _userRepository.GetByEmailAsync(request.Email, cancellationToken);
        if (existing is not null)
            return Result.Failure<Guid>($"Email '{request.Email}' is already registered.");

        var passwordHash = _passwordHasher.Hash(request.Password);

        // Self-registration always starts as Employee -- promoting to Approver/Admin is an
        // admin-only operation (see PromoteUserRoleCommand), never something the registering
        // client can request for itself.
        var user = new User(request.OrganizationId, request.Email, request.DisplayName, passwordHash);

        await _userRepository.AddAsync(user, cancellationToken);
        await _userRepository.SaveChangesAsync(cancellationToken);

        return Result.Success(user.Id);
    }
}
