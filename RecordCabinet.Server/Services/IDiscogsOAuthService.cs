using RecordCabinet.Server.DTOs;

namespace RecordCabinet.Server.Services;

public interface IDiscogsOAuthService
{
    Task<DiscogsConnectionStatusDto> GetStatusAsync(string userId);

    /// <param name="returnUrl">Set by the mobile app: where to send the user afterwards.</param>
    Task<string> StartAuthorizationAsync(string userId, string callbackUrl, string? returnUrl = null);

    /// <summary>The app address given when this sign-in was started, or null if it has expired.</summary>
    string? GetReturnUrl(string oauthToken);

    /// <param name="signedInUserId">
    /// Required for sign-ins started by the mobile app, and must be the user who started it.
    /// </param>
    Task<string> CompleteAuthorizationAsync(string oauthToken, string oauthVerifier, string? signedInUserId = null);

    Task<DiscogsImportResultDto> ImportLibraryAsync(string userId, DiscogsImportRequestDto options);
    Task DisconnectAsync(string userId);
}