using Chronos.Application.Common;
using MediatR;

namespace Chronos.Application.Users.Queries.GetInvitationByToken;

public record GetInvitationByTokenQuery(string Token) : IRequest<Result<InvitationPreviewDto>>;
