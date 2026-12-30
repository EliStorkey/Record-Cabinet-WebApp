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

    private static bool IsDiscogsFailure(Exception ex, CancellationToken ct) =>
        ex is HttpRequestException or JsonException ||
        (ex is OperationCanceledException && !ct.IsCancellationRequested); // HttpClient timeout

    /// <param name="field">The Discogs search field: "q" for everything, or "barcode".</param>
    private async Task<List<CatalogSearchResultDto>> SearchDiscogsAsync(
        string field,
        string query,
        CancellationToken ct)
    {
        var cacheKey = $"discogs:{field}:{query.ToLowerInvariant()}";
        if (cache.TryGetValue(cacheKey, out List<CatalogSearchResultDto>? cached) && cached is not null)
            return cached;

        var client = httpClientFactory.CreateClient("Discogs");
        var token = configuration["Discogs:Token"];
        if (!string.IsNullOrWhiteSpace(token))
        {
            client.DefaultRequestHeaders.Authorization =
                new AuthenticationHeaderValue("Discogs", $"token={token.Trim()}");
        }

        var url = $"database/search?{field}={Uri.EscapeDataString(query)}&per_page={(field == "barcode" ? 100 : 12)}";
        using var response = await client.GetAsync(url, ct);

        if (!response.IsSuccessStatusCode)
        {
            throw new HttpRequestException(
                $"Discogs returned {(int)response.StatusCode} ({response.ReasonPhrase}).",
                inner: null,
                response.StatusCode);
        }

        await using var stream = await response.Content.ReadAsStreamAsync(ct);
        using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct);

        if (!doc.RootElement.TryGetProperty("results", out var resultsElement) ||
            resultsElement.ValueKind != JsonValueKind.Array)
        {
            return [];
        }

        var results = new List<CatalogSearchResultDto>();
        foreach (var item in resultsElement.EnumerateArray())
        {
            var resultType = item.TryGetProperty("type", out var typeProp)
                ? typeProp.GetString()
                : null;

            // Discogs also matches artist and label pages, which are not albums
            if (resultType is "artist" or "label")
                continue;

            // Only store DiscogsMasterId when the result is actually a master
            int? masterId = string.Equals(resultType, "master", StringComparison.OrdinalIgnoreCase) &&
                            item.TryGetProperty("id", out var idProp) &&
                            idProp.TryGetInt32(out var parsedId)
                ? parsedId
                : null;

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

            results.Add(new CatalogSearchResultDto(
                null,
                masterId,
                artistName,
                albumTitle,
                releaseYear,
                coverUrl,
                "Discogs"));
        }

        if (results.Count > 0)
            cache.Set(cacheKey, results, TimeSpan.FromMinutes(30));

        return results;
    }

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
        var cleanArtist = DiscogsArtistSuffixRegex().Replace(rawArtist, string.Empty).Trim();
        var albumTitle = rawTitle[(separatorIndex + 3)..].Trim();

        return (cleanArtist, albumTitle);
    }
}