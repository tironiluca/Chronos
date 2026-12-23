using FluentValidation;

namespace Chronos.Application.Leave.Queries.GetGroupLeave;

public class GetGroupLeaveQueryValidator : AbstractValidator<GetGroupLeaveQuery>
{
    public GetGroupLeaveQueryValidator()
    {
        RuleFor(x => x.To).GreaterThanOrEqualTo(x => x.From).WithMessage("End date cannot precede start date.");
    }
}
