using RecordCabinet.Server.DTOs;

namespace RecordCabinet.Server.Services;

/// <summary>An album on Discogs with what kind of music it is.</summary>
/// <param name="ReleaseId">The pressing it was found as, or null when the result covers them all.</param>
/// <param name="Formats">Such as "Vinyl", "LP" and "Album".</param>
public record DiscogsAlbum(
    CatalogSearchResultDto Album,
    List<string> Genres,
    List<string> Styles,
    int? ReleaseId,
    List<string> Formats);

public interface ICatalogService
{
    Task<List<CatalogSearchResultDto>> SearchAsync(
        string query,
        bool includeExternal = false,
        CancellationToken ct = default);

    /// <summary>Finds the albums sold under a barcode, one entry per album.</summary>
    Task<List<CatalogSearchResultDto>> SearchBarcodeAsync(string barcode, CancellationToken ct = default);

    /// <summary>The albums Discogs lists under exactly this artist.</summary>
    Task<List<DiscogsAlbum>> AlbumsByArtistAsync(string artistName, CancellationToken ct = default);

    /// <summary>Studio and live albums on LP by exactly this artist, once each.</summary>
    Task<List<DiscogsAlbum>> LpsByArtistAsync(string artistName, CancellationToken ct = default);

    /// <summary>A page of the most wanted albums on LP that have all of these styles, once each.</summary>
    Task<List<DiscogsAlbum>> LpsByStylesAsync(
        IReadOnlyCollection<string> styles, int page, CancellationToken ct = default);

    /// <summary>Any release of one album, for those AlbumsByArtistAsync does not list.</summary>
    Task<DiscogsAlbum?> FindAlbumAsync(string artistName, string title, CancellationToken ct = default);
}