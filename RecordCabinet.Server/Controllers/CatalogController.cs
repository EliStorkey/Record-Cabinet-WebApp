using Microsoft.AspNetCore.Mvc;
using RecordCabinet.Server.DTOs;
using Microsoft.AspNetCore.Authorization;
using RecordCabinet.Server.Services;

namespace RecordCabinet.Server.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class CatalogController(ICatalogService catalogService) : ControllerBase
{
    [HttpGet("search")]
    public async Task<ActionResult<List<CatalogSearchResultDto>>> Search(
        [FromQuery] string q,
        [FromQuery] bool external = false,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(q))
            return Ok(new List<CatalogSearchResultDto>());

        try
        {
            var results = await catalogService.SearchAsync(q, external, ct);
            return Ok(results);
        }
        catch (CatalogSearchUnavailableException ex)
        {
            return StatusCode(StatusCodes.Status502BadGateway, new { title = ex.Message });
        }
    }

    [HttpGet("barcode/{barcode:regex(^\\d{{8,14}}$)}")]
    public async Task<ActionResult<List<CatalogSearchResultDto>>> SearchBarcode(
        string barcode,
        CancellationToken ct = default)
    {
        try
        {
            return Ok(await catalogService.SearchBarcodeAsync(barcode, ct));
        }
        catch (CatalogSearchUnavailableException ex)
        {
            return StatusCode(StatusCodes.Status502BadGateway, new { title = ex.Message });
        }
    }
}