using FluentValidation;

namespace Chronos.Application.Users.Queries.GetInvitationByToken;

public class GetInvitationByTokenQueryValidator : AbstractValidator<GetInvitationByTokenQuery>
{
    public GetInvitationByTokenQueryValidator()
    {
        RuleFor(x => x.Token).NotEmpty();
    }
}
