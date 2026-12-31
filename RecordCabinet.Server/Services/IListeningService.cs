using RecordCabinet.Server.DTOs;

namespace RecordCabinet.Server.Services;

public interface IListeningService
{
    Task<ListeningDto> GetAsync(string userId, DateOnly today);

    /// <summary>Everything heard between two dates, both included, latest first.</summary>
    Task<List<ListenDto>> LogBetweenAsync(string userId, DateOnly from, DateOnly to);

    /// <returns>Null when the record is not in the user's cabinet.</returns>
    Task<LogListenResultDto?> LogAsync(string userId, LogListenDto dto);

    Task<ListeningDto> SetGoalAsync(string userId, UpdateListenGoalDto dto);
    Task<bool> DeleteAsync(string userId, int id);
}
