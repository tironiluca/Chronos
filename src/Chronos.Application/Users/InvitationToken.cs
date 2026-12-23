using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;

namespace Chronos.Application.Users;

// The secret in an invitation link. It is random and long enough that a fast hash is safe to store,
// unlike a password.
public static class InvitationToken
{
    public static string Create() => Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));

    public static string Hash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
}
