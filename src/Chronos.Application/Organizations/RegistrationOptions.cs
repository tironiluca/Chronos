namespace Chronos.Application.Organizations;

// Who can start an organization. Open by default, because someone has to be able to create the first
// one; a deployment that has all of its organizations turns it off.
public class RegistrationOptions
{
    public const string SectionName = "Registration";

    public bool AllowNewOrganizations { get; set; } = true;
}
