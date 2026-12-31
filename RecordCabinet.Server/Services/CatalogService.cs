using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using RecordCabinet.Server.Data;
using RecordCabinet.Server.DTOs;

namespace RecordCabinet.Server.Services;

public partial class CatalogService(
    AppDbContext db,
    IHttpClientFactory httpClientFactory,
    IMemoryCache cache,
    IConfiguration configuration,
    ILogger<CatalogService> logger) : ICatalogService
{
    [GeneratedRegex(@"\s+\(\d+\)$")]
    private static partial Regex DiscogsArtistSuffixRegex();

    public async Task<List<CatalogSearchResultDto>> SearchAsync(
        string query,
        bool includeExternal = false,
        CancellationToken ct = default)
    {
        var trimmed = query.Trim();
        if (string.IsNullOrWhiteSpace(trimmed))
            return [];

        // 1. Search local shared catalog first
        var localMatches = await db.CatalogAlbums
            .AsNoTracking()
            .Include(a => a.Artist)
            .Where(a => a.Title.Contains(trimmed) || a.Artist.Name.Contains(trimmed))
            .OrderBy(a => a.Artist.Name)
            .ThenBy(a => a.Title)
            .Take(15)
            .Select(a => new CatalogSearchResultDto(
                a.Id,
                a.DiscogsMasterId,
                a.Artist.Name,
                a.Title,
                a.ReleaseYear,
                a.DefaultCoverUrl,
                "Catalog"))
            .ToListAsync(ct);

        if (!includeExternal && localMatches.Count >= 5)
            return localMatches;

        // 2. Fallback to default Discogs search (all releases & masters)
        List<CatalogSearchResultDto> externalMatches;
        try
        {
            externalMatches = await SearchDiscogsAsync("q", trimmed, ct);
        }
        catch (Exception ex) when (IsDiscogsFailure(ex, ct))
        {
            logger.LogWarning(ex, "Discogs search failed. If this persists, check the Discogs:Token setting.");

            // Local results are still useful unless the user asked for Discogs specifically
            if (!includeExternal)
                return localMatches;

            throw new CatalogSearchUnavailableException(ex);
        }

        var existingMasterIds = localMatches
            .Where(m => m.DiscogsMasterId.HasValue)
            .Select(m => m.DiscogsMasterId!.Value)
            .ToHashSet();

        var merged = new List<CatalogSearchResultDto>(localMatches);
        foreach (var ext in externalMatches)
        {
            if (ext.DiscogsMasterId.HasValue && existingMasterIds.Contains(ext.DiscogsMasterId.Value))
                continue;

            merged.Add(ext);
        }

        return merged;
    }

    public async Task<List<CatalogSearchResultDto>> SearchBarcodeAsync(string barcode, CancellationToken ct = default)
    {
        // Scanners report a 12-digit UPC as 13 digits with a leading zero; Discogs may list either
        var shortForm = barcode.Length == 13 && barcode[0] == '0' ? barcode[1..] : barcode;

        try
        {
            var matches = await SearchDiscogsAsync("barcode", shortForm, ct);
            if (matches.Count == 0 && shortForm != barcode)
                matches = await SearchDiscogsAsync("barcode", barcode, ct);

            // Many pressings share a barcode; the earliest is closest to when the album came out
            return matches
                .GroupBy(m => (m.ArtistName.ToLowerInvariant(), m.Title.ToLowerInvariant()))
                .Select(g => g.First() with { ReleaseYear = g.Min(m => m.ReleaseYear) })
                .ToList();
        }
        catch (Exception ex) when (IsDiscogsFailure(ex, ct))
        {
            logger.LogWarning(ex, "Discogs barcode search failed. If this persists, check the Discogs:Token setting.");
            throw new CatalogSearchUnavailableException(ex);
        }
    }

    public async Task<List<DiscogsAlbum>> AlbumsByArtistAsync(string artistName, CancellationToken ct = default)
    {
        var albums = await BrowseAsync($"type=master&artist={Uri.EscapeDataString(artistName)}&per_page=100", ct);

        // Discogs also returns artists with similar names
        return albums.Where(a => AlbumKey.Clean(a.Album.ArtistName) == AlbumKey.Clean(artistName)).ToList();
    }

    public async Task<List<DiscogsAlbum>> LpsByArtistAsync(string artistName, CancellationToken ct = default)
    {
        var albums = await BrowseLpsAsync($"artist={Uri.EscapeDataString(artistName)}", ct);
        return albums.Where(a => AlbumKey.Clean(a.Album.ArtistName) == AlbumKey.Clean(artistName)).ToList();
    }

    public Task<List<DiscogsAlbum>> LpsByStylesAsync(
        IReadOnlyCollection<string> styles, int page, CancellationToken ct = default) =>
        BrowseLpsAsync($"style={Uri.EscapeDataString(string.Join(',', styles))}&page={page}", ct);

    private async Task<List<DiscogsAlbum>> BrowseLpsAsync(string parameters, CancellationToken ct)
    {
        const string mostWanted = "sort=want&sort_order=desc&per_page=100";

        // Discogs files an album under its first format, often CD, so LPs are only found as pressings.
        // Those carry the year they were pressed; the album's own year comes from the second search.
        var pressings = BrowseAsync($"type=release&format=LP&{parameters}&{mostWanted}", ct);
        var masters = BrowseAsync($"type=master&{parameters}&{mostWanted}", ct);
        await Task.WhenAll(pressings, masters);

        var years = masters.Result
            .Where(m => m.Album.DiscogsMasterId is not null)
            .DistinctBy(m => m.Album.DiscogsMasterId)
            .ToDictionary(m => m.Album.DiscogsMasterId!.Value, m => m.Album.ReleaseYear);

        return pressings.Result
            .Where(p => p.Album.DiscogsMasterId is not null &&
                        p.Formats.Contains("LP") &&
                        p.Formats.Contains("Album") &&
                        !p.Formats.Contains("Compilation") &&
                        !p.Formats.Contains("Unofficial Release"))
            .GroupBy(p => p.Album.DiscogsMasterId!.Value)
            .Select(g => g.First() with
            {
                Album = g.First().Album with
                {
                    ReleaseYear = years.GetValueOrDefault(g.Key) ?? g.Min(p => p.Album.ReleaseYear)
                }
            })
            .ToList();
    }

    public async Task<DiscogsAlbum?> FindAlbumAsync(string artistName, string title, CancellationToken ct = default)
    {
        var albums = await BrowseAsync(
            $"artist={Uri.EscapeDataString(artistName)}&release_title={Uri.EscapeDataString(title)}&per_page=5", ct);
        return albums.FirstOrDefault(a => a.Genres.Count > 0);
    }

    private async Task<List<DiscogsAlbum>> BrowseAsync(string parameters, CancellationToken ct)
    {
        try
        {
            return await FetchDiscogsAsync(parameters, TimeSpan.FromHours(12), ct);
        }
        catch (Exception ex) when (IsDiscogsFailure(ex, ct))
        {
            logger.LogWarning(ex, "Browsing Discogs failed. If this persists, check the Discogs:Token setting.");
            throw new CatalogSearchUnavailableException(ex);
        }
    }

    private static bool IsDiscogsFailure(Exception ex, CancellationToken ct) =>
        ex is HttpRequestException or JsonException ||
        (ex is OperationCanceledException && !ct.IsCancellationRequested); // HttpClient timeout

    /// <param name="field">The Discogs search field: "q" for everything, or "barcode".</param>
    private async Task<List<CatalogSearchResultDto>> SearchDiscogsAsync(
        string field,
        string query,
        CancellationToken ct)
    {
        var albums = await FetchDiscogsAsync(
            $"{field}={Uri.EscapeDataString(query)}&per_page={(field == "barcode" ? 100 : 12)}",
            TimeSpan.FromMinutes(30),
            ct);
        // A pressing is saved by name, as it may differ from the album in title, year or cover
        return albums
            .Select(a => a.ReleaseId is null ? a.Album : a.Album with { DiscogsMasterId = null })
            .ToList();
    }

    private async Task<List<DiscogsAlbum>> FetchDiscogsAsync(string parameters, TimeSpan keepFor, CancellationToken ct)
    {
        var cacheKey = $"discogs:{parameters.ToLowerInvariant()}";
        if (cache.TryGetValue(cacheKey, out List<DiscogsAlbum>? cached) && cached is not null)
            return cached;

        using var doc = await GetJsonAsync(CreateClient(), $"database/search?{parameters}", ct);

        if (!doc.RootElement.TryGetProperty("results", out var resultsElement) ||
            resultsElement.ValueKind != JsonValueKind.Array)
        {
            return [];
        }

        var results = new List<DiscogsAlbum>();
        foreach (var item in resultsElement.EnumerateArray())
        {
            var resultType = item.TryGetProperty("type", out var typeProp)
                ? typeProp.GetString()
                : null;

            // Discogs also matches artist and label pages, which are not albums
            if (resultType is "artist" or "label")
                continue;

            // A release belongs to a master, which stands for the album in all its pressings
            var isMaster = string.Equals(resultType, "master", StringComparison.OrdinalIgnoreCase);
            var masterId = ReadId(item, isMaster ? "id" : "master_id");

            var rawTitle = item.TryGetProperty("title", out var titleProp)
                ? titleProp.GetString() ?? string.Empty
                : string.Empty;

            var (artistName, albumTitle) = ParseDiscogsTitle(rawTitle);
            if (string.IsNullOrWhiteSpace(albumTitle))
                continue;

            int? releaseYear = null;
            if (item.TryGetProperty("year", out var yearProp))
            {
                if (yearProp.ValueKind == JsonValueKind.Number && yearProp.TryGetInt32(out var yNum))
                    releaseYear = yNum;
                else if (yearProp.ValueKind == JsonValueKind.String &&
                         int.TryParse(yearProp.GetString(), out var yStr))
                    releaseYear = yStr;
            }

            var coverUrl = ExtractCoverUrl(item);

            results.Add(new DiscogsAlbum(
                new CatalogSearchResultDto(
                    null,
                    masterId,
                    artistName,
                    albumTitle,
                    releaseYear,
                    coverUrl,
                    "Discogs"),
                ReadNames(item, "genre"),
                ReadNames(item, "style"),
                isMaster ? null : ReadId(item, "id"),
                ReadNames(item, "format")));
        }

        if (results.Count > 0)
            cache.Set(cacheKey, results, keepFor);

        return results;
    }

    private HttpClient CreateClient()
    {
        var client = httpClientFactory.CreateClient("Discogs");
        var token = configuration["Discogs:Token"];
        if (!string.IsNullOrWhiteSpace(token))
        {
            client.DefaultRequestHeaders.Authorization =
                new AuthenticationHeaderValue("Discogs", $"token={token.Trim()}");
        }

        return client;
    }

    private static async Task<JsonDocument> GetJsonAsync(HttpClient client, string url, CancellationToken ct)
    {
        using var response = await client.GetAsync(url, ct);
        if (!response.IsSuccessStatusCode)
        {
            throw new HttpRequestException(
                $"Discogs returned {(int)response.StatusCode} ({response.ReasonPhrase}).",
                inner: null,
                response.StatusCode);
        }

        await using var stream = await response.Content.ReadAsStreamAsync(ct);
        return await JsonDocument.ParseAsync(stream, cancellationToken: ct);
    }

    private static int? ReadId(JsonElement item, string field) =>
        item.TryGetProperty(field, out var prop) &&
        prop.ValueKind == JsonValueKind.Number &&
        prop.TryGetInt32(out var id) &&
        id > 0
            ? id
            : null;

    private static List<string> ReadNames(JsonElement item, string field) =>
        item.TryGetProperty(field, out var names) && names.ValueKind == JsonValueKind.Array
            ? names.EnumerateArray().Select(n => n.GetString()).OfType<string>().Distinct().ToList()
            : [];

    private static string? ExtractCoverUrl(JsonElement item)
    {
        foreach (var field in new[] { "cover_image", "thumb" })
        {
            if (item.TryGetProperty(field, out var prop))
            {
                var url = prop.GetString();
                if (!string.IsNullOrWhiteSpace(url) &&
                    !url.EndsWith("spacer.gif", StringComparison.OrdinalIgnoreCase))
                {
                    return url;
                }
            }
        }

        return null;
    }

    private static (string ArtistName, string AlbumTitle) ParseDiscogsTitle(string rawTitle)
    {
        var separatorIndex = rawTitle.IndexOf(" - ", StringComparison.Ordinal);
        if (separatorIndex <= 0)
            return ("Unknown Artist", rawTitle.Trim());

        var rawArtist = rawTitle[..separatorIndex].Trim();
        var cleanArtist = DiscogsArtistSuffixRegex().Replace(rawArtist, string.Empty)
            .Trim()
            .TrimEnd('*'); // Discogs marks an artist credited under another name
        var albumTitle = rawTitle[(separatorIndex + 3)..].Trim();

        return (cleanArtist, albumTitle);
    }
}