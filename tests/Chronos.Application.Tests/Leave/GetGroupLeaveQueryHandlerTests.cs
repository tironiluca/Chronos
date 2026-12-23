using Chronos.Application.Leave;
using Chronos.Application.Leave.Queries.GetGroupLeave;
using Chronos.Application.Organizations;
using Chronos.Application.Users;
using Chronos.Domain.Leave;
using Chronos.Domain.Organizations;
using Chronos.Domain.Users;
using FluentAssertions;
using NSubstitute;
using Xunit;

namespace Chronos.Application.Tests.Leave;

public class GetGroupLeaveQueryHandlerTests
{
    [Fact]
    public async Task Handle_SortsCompaniesByName_AndLeaveByDate_EvenWithoutThePersonWhoAsked()
    {
        var from = new DateOnly(2026, 8, 1);
        var to = new DateOnly(2026, 8, 31);
        var south = new Organization("South", "S");
        var north = new Organization("North", "N");
        var ada = new User(south.Id, "ada@example.com", "Ada", "hash");
        var organizations = Substitute.For<IOrganizationRepository>();
        organizations.GetAllAsync(Arg.Any<CancellationToken>()).Returns([south, north]);
        var leave = Substitute.For<ILeaveRequestRepository>();
        leave.GetPendingOrApprovedAsync(from, to, Arg.Any<CancellationToken>()).Returns([
            new LeaveRequest(south.Id, ada.Id, LeaveType.Vacation, new DateOnly(2026, 8, 20), new DateOnly(2026, 8, 21)),
            new LeaveRequest(south.Id, Guid.NewGuid(), LeaveType.Vacation, new DateOnly(2026, 8, 3), new DateOnly(2026, 8, 4))
        ]);
        var users = Substitute.For<IUserRepository>();
        users.GetByIdsAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>()).Returns([ada]);

        var result = await new GetGroupLeaveQueryHandler(organizations, leave, users)
            .Handle(new GetGroupLeaveQuery(from, to), CancellationToken.None);

        result.Value!.Select(o => o.OrganizationName).Should().Equal("North", "South");
        result.Value![0].Leave.Should().BeEmpty();
        result.Value[1].Leave.Select(l => l.RequesterName).Should().Equal("Unknown person", "Ada");
    }
}
