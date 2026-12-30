using System.Security.Claims;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.WebUtilities;
using RecordCabinet.Server.DTOs;
using RecordCabinet.Server.Services;

namespace RecordCabinet.Server.Controllers;

[ApiController]
[Route("api/[controller]")]
public class DiscogsController(
    IDiscogsOAuthService discogsOAuth,
    IHostEnvironment environment,
    ILogger<DiscogsController> logger) : ControllerBase
{
    private string GetCurrentUserId() =>
        User.FindFirstValue(ClaimTypes.NameIdentifier)
        ?? throw new UnauthorizedAccessException("User is not authenticated.");

    [Authorize]
    [HttpGet("status")]
    public async Task<ActionResult<DiscogsConnectionStatusDto>> GetStatus()
    {
        return Ok(await discogsOAuth.GetStatusAsync(GetCurrentUserId()));
    }

    [Authorize]
    [HttpGet("connect")]
    public async Task<IActionResult> Connect()
    {
        var callbackUrl = $"{Request.Scheme}://{Request.Host}/api/discogs/callback";
        var authorizeUrl = await discogsOAuth.StartAuthorizationAsync(GetCurrentUserId(), callbackUrl);
        return Redirect(authorizeUrl);
    }

    [HttpGet("callback")]
    public async Task<IActionResult> Callback(
        [FromQuery(Name = "oauth_token")] string? oauthToken,
        [FromQuery(Name = "oauth_verifier")] string? oauthVerifier,
        [FromQuery] string? denied)
    {
        if (!string.IsNullOrEmpty(denied) ||
            string.IsNullOrWhiteSpace(oauthToken) ||
            string.IsNullOrWhiteSpace(oauthVerifier))
        {
            return Content(BuildPopupCloseHtml(false, "Discogs authorization was cancelled."), "text/html");
        }

        try
        {
            var discogsUserName = await discogsOAuth.CompleteAuthorizationAsync(oauthToken, oauthVerifier);
            return Content(BuildPopupCloseHtml(true, discogsUserName), "text/html");
        }
        catch (Exception ex)
        {
            return Content(BuildPopupCloseHtml(false, ex.Message), "text/html");
        }
    }

    // The mobile app cannot use the popup above. It opens Discogs in the phone's browser, is sent back
    // with a one-time code, and then finishes connecting as the signed-in user.

    [Authorize]
    [HttpPost("mobile/start")]
    public async Task<ActionResult<DiscogsAuthorizeDto>> StartMobile([FromBody] StartMobileDiscogsDto dto)
    {
        if (!IsAppUrl(dto.ReturnUrl))
            return BadRequest(new { title = "That is not a Record Cabinet app address." });

        try
        {
            var callbackUrl = $"{Request.Scheme}://{Request.Host}/api/discogs/mobile/callback";
            var url = await discogsOAuth.StartAuthorizationAsync(GetCurrentUserId(), callbackUrl, dto.ReturnUrl);
            return Ok(new DiscogsAuthorizeDto(url));
        }
        catch (Exception ex) when (ex is InvalidOperationException or HttpRequestException)
        {
            return DiscogsUnavailable(ex);
        }
    }

    [HttpGet("mobile/callback")]
    public IActionResult MobileCallback(
        [FromQuery(Name = "oauth_token")] string? oauthToken,
        [FromQuery(Name = "oauth_verifier")] string? oauthVerifier,
        [FromQuery] string? denied)
    {
        var returnUrl = discogsOAuth.GetReturnUrl(oauthToken ?? denied ?? string.Empty);
        logger.LogInformation("Discogs sent a mobile sign-in back. Known: {Known}, approved: {Approved}",
            returnUrl is not null, !string.IsNullOrEmpty(oauthVerifier));

        if (returnUrl is null)
            return Content("This sign-in has expired. Go back to Record Cabinet and try again.");

        if (!string.IsNullOrEmpty(oauthToken) && !string.IsNullOrEmpty(oauthVerifier))
        {
            returnUrl = QueryHelpers.AddQueryString(returnUrl, new Dictionary<string, string?>
            {
                ["oauth_token"] = oauthToken,
                ["oauth_verifier"] = oauthVerifier
            });
        }

        return Content(BuildReturnToAppHtml(returnUrl), "text/html");
    }

    [Authorize]
    [HttpPost("mobile/complete")]
    public async Task<ActionResult<DiscogsConnectionStatusDto>> CompleteMobile([FromBody] CompleteMobileDiscogsDto dto)
    {
        try
        {
            var name = await discogsOAuth.CompleteAuthorizationAsync(
                dto.OauthToken, dto.OauthVerifier, GetCurrentUserId());
            return Ok(new DiscogsConnectionStatusDto(true, name));
        }
        catch (Exception ex) when (ex is InvalidOperationException or HttpRequestException)
        {
            return DiscogsUnavailable(ex);
        }
    }

    private ObjectResult DiscogsUnavailable(Exception ex)
    {
        logger.LogWarning(ex, "Connecting a Discogs account from the mobile app failed.");
        return StatusCode(StatusCodes.Status502BadGateway,
            new { title = "Couldn't connect to Discogs. Please try again." });
    }

    /// <summary>Only the app may receive the one-time code. Expo Go's addresses are for development.</summary>
    private bool IsAppUrl(string url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var uri) &&
        (uri.Scheme == "recordcabinet" || (uri.Scheme == "exp" && environment.IsDevelopment()));

    [Authorize]
    [HttpPost("import")]
    public async Task<ActionResult<DiscogsImportResultDto>> Import([FromBody] DiscogsImportRequestDto dto)
    {
        try
        {
            var result = await discogsOAuth.ImportLibraryAsync(GetCurrentUserId(), dto);
            return Ok(result);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { title = ex.Message });
        }
    }

    [Authorize]
    [HttpDelete("disconnect")]
    public async Task<IActionResult> Disconnect()
    {
        await discogsOAuth.DisconnectAsync(GetCurrentUserId());
        return NoContent();
    }

    private static string BuildReturnToAppHtml(string appUrl) => $$"""
        <!DOCTYPE html>
        <html>
        <head>
          <title>Record Cabinet</title>
          <meta name="viewport" content="width=device-width, initial-scale=1">
        </head>
        <body style="background:#0b0c0e;font-family:sans-serif;color:#f2efe9;text-align:center;display:flex;flex-direction:column;gap:24px;align-items:center;justify-content:center;height:100vh;margin:0;">
          <p style="font-size:18px;margin:0 32px;">One more step: tap below to finish in the app.</p>
          <a href="{{HtmlEncoder.Default.Encode(appUrl)}}" style="background:#f2efe9;color:#0b0c0e;padding:16px 28px;border-radius:99px;text-decoration:none;font-weight:bold;">Return to Record Cabinet</a>
          <script>location.replace(document.querySelector('a').href);</script>
        </body>
        </html>
        """;

    private static string BuildPopupCloseHtml(bool success, string payload)
    {
        var encodedPayload = JavaScriptEncoder.Default.Encode(payload);
        var statusType = success ? "DISCOGS_CONNECTED" : "DISCOGS_ERROR";

        return $$"""
        <!DOCTYPE html>
        <html>
        <head><title>Connecting Discogs...</title></head>
        <body style="background:#0b0c0e;color:#f2efe9;font-family:monospace;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
          <p>Finishing Discogs connection... You can close this window.</p>
          <script>
            if (window.opener) {
              window.opener.postMessage(
                { type: "{{statusType}}", payload: "{{encodedPayload}}" },
                window.location.origin
              );
            }
            window.close();
          </script>
        </body>
        </html>
        """;
    }
}