using RecordCabinet.Server.DTOs;

namespace RecordCabinet.Server.Services;

public interface IDiscoverService
{
    /// <summary>Albums the user has not listed, heard or skipped, in a new order each time.</summary>
    Task<List<SuggestionDto>> SuggestAsync(string userId, CancellationToken ct = default);

    Task SkipAsync(string userId, int discogsMasterId);
    Task UndoSkipAsync(string userId, int discogsMasterId);
}
