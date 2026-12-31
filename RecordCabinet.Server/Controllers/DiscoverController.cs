using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RecordCabinet.Server.DTOs;
using RecordCabinet.Server.Services;

namespace RecordCabinet.Server.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class DiscoverController(IDiscoverService discoverService, ITasteService tasteService) : ControllerBase
{
    private string UserId => User.FindFirstValue(ClaimTypes.NameIdentifier)
        ?? throw new UnauthorizedAccessException("User is not authenticated.");

    [HttpGet]
    public async Task<ActionResult<List<SuggestionDto>>> Suggest(CancellationToken ct = default)
    {
        try
        {
            return Ok(await discoverService.SuggestAsync(UserId, ct));
        }
        catch (CatalogSearchUnavailableException ex)
        {
            return StatusCode(StatusCodes.Status502BadGateway, new { title = ex.Message });
        }
    }

    [HttpGet("taste")]
    public async Task<ActionResult<TasteDto>> Taste(CancellationToken ct = default) =>
        Ok(await tasteService.GetProfileAsync(UserId, ct));

    [HttpPut("skips/{discogsMasterId:int}")]
    public async Task<IActionResult> Skip(int discogsMasterId)
    {
        await discoverService.SkipAsync(UserId, discogsMasterId);
        return NoContent();
    }

    [HttpDelete("skips/{discogsMasterId:int}")]
    public async Task<IActionResult> UndoSkip(int discogsMasterId)
    {
        await discoverService.UndoSkipAsync(UserId, discogsMasterId);
        return NoContent();
    }
}
