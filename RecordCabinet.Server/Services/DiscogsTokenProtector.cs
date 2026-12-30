using System.Security.Cryptography;
using Microsoft.AspNetCore.DataProtection;

namespace RecordCabinet.Server.Services;

/// <summary>Encrypts Discogs OAuth credentials before they are stored in the database.</summary>
public class DiscogsTokenProtector(IDataProtectionProvider provider)
{
    // Marks encrypted values, so tokens saved before encryption was added can still be recognised
    private const string Prefix = "enc:";

    private readonly IDataProtector _protector = provider.CreateProtector("RecordCabinet.DiscogsTokens.v1");

    public static bool IsProtected(string value) => value.StartsWith(Prefix, StringComparison.Ordinal);

    public string Protect(string token) => Prefix + _protector.Protect(token);

    public string Unprotect(string stored)
    {
        if (!IsProtected(stored))
            return stored;

        try
        {
            return _protector.Unprotect(stored[Prefix.Length..]);
        }
        catch (CryptographicException ex)
        {
            throw new InvalidOperationException(
                "Your saved Discogs connection can no longer be read. Please disconnect and connect again.", ex);
        }
    }
}
