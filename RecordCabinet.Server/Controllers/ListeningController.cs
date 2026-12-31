using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RecordCabinet.Server.DTOs;
using RecordCabinet.Server.Services;

namespace RecordCabinet.Server.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class ListeningController(IListeningService listeningService) : ControllerBase
{
    private const int MostDays = 31;

    private string UserId => User.FindFirstValue(ClaimTypes.NameIdentifier)
        ?? throw new UnauthorizedAccessException("User is not authenticated.");

    [HttpGet]
    public async Task<ActionResult<ListeningDto>> Get([FromQuery] DateOnly today) =>
        IsToday(today) ? Ok(await listeningService.GetAsync(UserId, today)) : WrongDate();

    /// <summary>What was heard between two dates, for the calendar.</summary>
    [HttpGet("log")]
    public async Task<ActionResult<List<ListenDto>>> Between([FromQuery] DateOnly from, [FromQuery] DateOnly to) =>
        to.DayNumber - from.DayNumber is >= 0 and <= MostDays
            ? Ok(await listeningService.LogBetweenAsync(UserId, from, to))
            : BadRequest(new { title = "Choose up to a month at a time." });

    [HttpPost]
    public async Task<ActionResult<LogListenResultDto>> Log([FromBody] LogListenDto dto)
    {
        if (!IsToday(dto.Today))
            return WrongDate();

        try
        {
            var result = await listeningService.LogAsync(UserId, dto);
            return result is null ? NotFound() : Ok(result);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { title = ex.Message });
        }
    }

    [HttpPut("goal")]
    public async Task<ActionResult<ListeningDto>> SetGoal([FromBody] UpdateListenGoalDto dto) =>
        IsToday(dto.Today) ? Ok(await listeningService.SetGoalAsync(UserId, dto)) : WrongDate();

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id) =>
        await listeningService.DeleteAsync(UserId, id) ? NoContent() : NotFound();

    // Time zones put the user's date at most a day from the server's
    private static bool IsToday(DateOnly date) =>
        Math.Abs(date.DayNumber - DateOnly.FromDateTime(DateTime.UtcNow).DayNumber) <= 1;

    private BadRequestObjectResult WrongDate() =>
        BadRequest(new { title = "Check that the date on your device is right." });
}
