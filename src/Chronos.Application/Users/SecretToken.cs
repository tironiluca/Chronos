using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;

namespace Chronos.Application.Users;

// The secret in an invitation link or a session cookie. Only its hash is stored, and because it is
// random and long, a fast hash is enough, unlike for a password.
public static class SecretToken
{
    public static string Create() => Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));

    public static string Hash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
}
