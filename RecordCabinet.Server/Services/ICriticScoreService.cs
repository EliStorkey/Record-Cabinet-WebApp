using RecordCabinet.Server.DTOs;

namespace RecordCabinet.Server.Services;

public interface ICriticScoreService
{
    /// <summary>
    /// Critics' scores for as many of the albums as have them, by their AlbumKey. Empty when Wikipedia
    /// can't be reached, as scores are only ever an extra.
    /// </summary>
    Task<Dictionary<string, CriticScoreDto>> ScoresAsync(
        IEnumerable<(string ArtistName, string Title)> albums,
        CancellationToken ct = default);
}
