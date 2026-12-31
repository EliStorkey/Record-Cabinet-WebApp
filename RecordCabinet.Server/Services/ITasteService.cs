using RecordCabinet.Server.DTOs;
using RecordCabinet.Server.Models;

namespace RecordCabinet.Server.Services;

public interface ITasteService
{
    /// <summary>
    /// The user's profile. Each call first looks up the genres of a few more albums, so it is quick
    /// and stays within Discogs' limits.
    /// </summary>
    Task<TasteDto> GetProfileAsync(string userId, CancellationToken ct = default);

    /// <summary>The same from what is already known, with the closest shelves' albums.</summary>
    Task<Taste> LoadAsync(string userId, CancellationToken ct = default);

    /// <summary>The styles of these albums, looking up any that are not known yet.</summary>
    Task<Dictionary<int, List<string>>> StylesOfAsync(IReadOnlyCollection<int> albumIds, CancellationToken ct = default);
}

public record TasteAlbum(
    int AlbumId,
    int? DiscogsMasterId,
    string ArtistName,
    string Title,
    int? ReleaseYear,
    string? CoverUrl,
    List<string>? Genres,
    List<string>? Styles,
    string Format,
    RecordStatus Status,
    int? Rating)
{
    /// <summary>How much the album says about someone's taste.</summary>
    public double Weight => (Status switch
    {
        RecordStatus.Owned => 3,
        RecordStatus.Wantlist => 2,
        _ => 1
    }) * (Rating switch { 5 => 2, 4 => 1.5, 2 => 0.5, 1 => 0, _ => 1 });
}

public record TasteMatch(TasteMatchDto Summary, List<TasteAlbum> Albums);

public record Taste(List<TasteAlbum> Albums, List<TasteShareDto> Styles, List<TasteMatch> Matches);
