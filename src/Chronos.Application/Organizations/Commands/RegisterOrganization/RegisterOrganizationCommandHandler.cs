using Chronos.Application.Common;
using Chronos.Domain.Organizations;
using MediatR;

namespace Chronos.Application.Organizations.Commands.RegisterOrganization;

public class RegisterOrganizationCommandHandler : IRequestHandler<RegisterOrganizationCommand, Result<Guid>>
{
    private readonly IOrganizationRepository _organizationRepository;

    public RegisterOrganizationCommandHandler(IOrganizationRepository organizationRepository)
    {
        _organizationRepository = organizationRepository;
    }

    public async Task<Result<Guid>> Handle(RegisterOrganizationCommand request, CancellationToken cancellationToken)
    {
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

        var organization = new Organization(request.Name, code);

        await _organizationRepository.AddAsync(organization, cancellationToken);
        await _organizationRepository.SaveChangesAsync(cancellationToken);

        return Result.Success(organization.Id);
    }
}
