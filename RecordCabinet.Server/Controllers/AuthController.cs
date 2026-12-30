using Microsoft.AspNetCore.Authentication.BearerToken;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using RecordCabinet.Server.DTOs;
using RecordCabinet.Server.Models;

namespace RecordCabinet.Server.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController(
    UserManager<ApplicationUser> userManager,
    SignInManager<ApplicationUser> signInManager,
    IOptionsMonitor<BearerTokenOptions> bearerTokenOptions,
    TimeProvider timeProvider) : ControllerBase
{
    [HttpPost("register")]
    public async Task<ActionResult<UserProfileDto>> Register([FromBody] RegisterDto dto)
    {
        var (user, error) = await CreateUserAsync(dto);
        if (user is null)
            return BadRequest(new { title = error });

        await signInManager.SignInAsync(user, isPersistent: true);
        return Ok(ToProfileDto(user));
    }

    [HttpPost("login")]
    public async Task<ActionResult<UserProfileDto>> Login([FromBody] LoginDto dto)
    {
        var (user, error) = await CheckPasswordAsync(dto);
        if (user is null)
            return Unauthorized(new { title = error });

        await signInManager.SignInAsync(user, isPersistent: true);
        return Ok(ToProfileDto(user));
    }

    // Token endpoints for the mobile app. Each responds with an access token and a refresh token.

    [HttpPost("token/register")]
    public async Task<IActionResult> RegisterForToken([FromBody] RegisterDto dto)
    {
        var (user, error) = await CreateUserAsync(dto);
        return user is null ? BadRequest(new { title = error }) : await IssueTokensAsync(user);
    }

    [HttpPost("token")]
    public async Task<IActionResult> LoginForToken([FromBody] LoginDto dto)
    {
        var (user, error) = await CheckPasswordAsync(dto);
        return user is null ? Unauthorized(new { title = error }) : await IssueTokensAsync(user);
    }

    [HttpPost("token/refresh")]
    public async Task<IActionResult> RefreshToken([FromBody] RefreshTokenDto dto)
    {
        var ticket = bearerTokenOptions.Get(IdentityConstants.BearerScheme)
            .RefreshTokenProtector.Unprotect(dto.RefreshToken);

        // The security stamp check rejects tokens issued before a password change
        if (ticket?.Properties.ExpiresUtc is not { } expiresUtc ||
            timeProvider.GetUtcNow() >= expiresUtc ||
            await signInManager.ValidateSecurityStampAsync(ticket.Principal) is not { } user)
        {
            return Unauthorized(new { title = "Your session has expired. Please sign in again." });
        }

        return await IssueTokensAsync(user);
    }

    private async Task<IActionResult> IssueTokensAsync(ApplicationUser user) =>
        SignIn(await signInManager.CreateUserPrincipalAsync(user), IdentityConstants.BearerScheme);

    private async Task<(ApplicationUser? User, string? Error)> CreateUserAsync(RegisterDto dto)
    {
        var cleanUserName = dto.UserName.Trim();
        var cleanEmail = dto.Email.Trim();

        if (await userManager.FindByNameAsync(cleanUserName) is not null)
            return (null, "That username is already taken.");

        if (await userManager.FindByEmailAsync(cleanEmail) is not null)
            return (null, "An account with that email already exists.");

        var user = new ApplicationUser
        {
            UserName = cleanUserName,
            Email = cleanEmail,
            DisplayName = string.IsNullOrWhiteSpace(dto.DisplayName)
                ? cleanUserName
                : dto.DisplayName.Trim()
        };

        var result = await userManager.CreateAsync(user, dto.Password);
        return result.Succeeded
            ? (user, null)
            : (null, string.Join(" ", result.Errors.Select(e => e.Description)));
    }

    private async Task<(ApplicationUser? User, string? Error)> CheckPasswordAsync(LoginDto dto)
    {
        var identifier = dto.UserNameOrEmail.Trim();
        var user = identifier.Contains('@')
            ? await userManager.FindByEmailAsync(identifier)
            : await userManager.FindByNameAsync(identifier);

        if (user is null)
            return (null, "Invalid username/email or password.");

        var result = await signInManager.CheckPasswordSignInAsync(user, dto.Password, lockoutOnFailure: true);

        if (result.IsLockedOut)
            return (null, "Account temporarily locked due to failed login attempts.");

        return result.Succeeded ? (user, null) : (null, "Invalid username/email or password.");
    }

    [Authorize]
    [HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        await signInManager.SignOutAsync();
        return NoContent();
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<ActionResult<UserProfileDto>> GetCurrentUser()
    {
        var user = await userManager.GetUserAsync(User);
        if (user is null)
            return Unauthorized();

        return Ok(ToProfileDto(user));
    }

    [Authorize]
    [HttpPatch("privacy")]
    public async Task<ActionResult<UserProfileDto>> UpdatePrivacy([FromBody] UpdatePrivacyDto dto)
    {
        var user = await userManager.GetUserAsync(User);
        if (user is null)
            return Unauthorized();

        user.ShelfPrivacy = dto.ShelfPrivacy;
        await userManager.UpdateAsync(user);
        return Ok(ToProfileDto(user));
    }

    private static UserProfileDto ToProfileDto(ApplicationUser user) => new(
        user.Id,
        user.UserName ?? string.Empty,
        user.Email ?? string.Empty,
        user.DisplayName ?? user.UserName ?? string.Empty,
        user.ShelfPrivacy
    );
}