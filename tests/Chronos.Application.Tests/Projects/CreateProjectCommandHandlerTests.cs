using Chronos.Application.Projects;
using Chronos.Application.Projects.Commands.CreateProject;
using Chronos.Domain.Projects;
using FluentAssertions;
using NSubstitute;
using Xunit;

namespace Chronos.Application.Tests.Projects;

public class CreateProjectCommandHandlerTests
{
    [Fact]
    public async Task Handle_WithValidCommand_PersistsProjectAndReturnsItsId()
    {
        var repository = Substitute.For<IProjectRepository>();
        var handler = new CreateProjectCommandHandler(repository);
        var command = new CreateProjectCommand(Guid.NewGuid(), "Line 3 Upgrade", "L3U", new DateOnly(2026, 1, 1));

        var result = await handler.Handle(command, CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        result.Value.Should().NotBeEmpty();
        await repository.Received(1).AddAsync(Arg.Is<Project>(p => p.Name == "Line 3 Upgrade"), Arg.Any<CancellationToken>());
        await repository.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_WithCodeAlreadyUsedInOrganization_ReturnsFailureWithoutPersisting()
    {
        var organizationId = Guid.NewGuid();
        var repository = Substitute.For<IProjectRepository>();
        repository.GetByCodeAsync(organizationId, "L3U", Arg.Any<CancellationToken>())
            .Returns(new Project(organizationId, "Line 3 Upgrade", "L3U", new DateOnly(2026, 1, 1)));
        var handler = new CreateProjectCommandHandler(repository);

        // Lower case + padding: the lookup must use the same normalized form that gets stored.
        var result = await handler.Handle(
            new CreateProjectCommand(organizationId, "Another", " l3u ", new DateOnly(2026, 1, 1)), CancellationToken.None);

        result.IsSuccess.Should().BeFalse();
        result.Error.Should().Contain("already registered");
        await repository.DidNotReceive().AddAsync(Arg.Any<Project>(), Arg.Any<CancellationToken>());
    }
}
