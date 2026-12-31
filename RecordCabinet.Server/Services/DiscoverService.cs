using Microsoft.EntityFrameworkCore;
using RecordCabinet.Server.Data;
using RecordCabinet.Server.DTOs;
using RecordCabinet.Server.Models;

namespace RecordCabinet.Server.Services;

public class DiscoverService(
    AppDbContext db,
    ICatalogService catalog,
    ITasteService tasteService,
    ICriticScoreService critics) : IDiscoverService
{
    private const int OwnedAlbums = 3;
    private const int MostPerAlbum = 7;
    // More are found than shown, to have a choice of albums with critics' scores
    private const int FoundPerAlbum = 2 * MostPerAlbum;
    private const int MostPerArtist = 3;
    private const int MostFromPeople = 3;
    private const int StarterSearches = 3;
    // Albums critics liked less than this are left out. Those they never reviewed stay.
    private const int LowestScore = 60;

    // Somewhere to start for an empty cabinet
    private static readonly string[] StarterStyles =
        ["Alternative Rock", "Soul", "Ambient", "Indie Rock", "Jazz-Funk", "Synth-pop", "Conscious", "Folk Rock"];

    public async Task<List<SuggestionDto>> SuggestAsync(string userId, CancellationToken ct = default)
    {
        var taste = await tasteService.LoadAsync(userId, ct);
        var skipped = await db.AlbumSkips
            .Where(s => s.UserId == userId)
            .Select(s => s.DiscogsMasterId)
            .ToListAsync(ct);
        var heard = await db.Listens
            .Where(l => l.UserId == userId)
            .Select(l => new { l.CatalogAlbum.DiscogsMasterId, Artist = l.CatalogAlbum.Artist.Name, l.CatalogAlbum.Title })
            .ToListAsync(ct);

        var seenIds = skipped
            .Concat(taste.Albums.Select(a => a.DiscogsMasterId).OfType<int>())
            .Concat(heard.Select(h => h.DiscogsMasterId).OfType<int>())
            .ToHashSet();
        var seenNames = taste.Albums.Select(a => AlbumKey.For(a.ArtistName, a.Title))
            .Concat(heard.Select(h => AlbumKey.For(h.Artist, h.Title)))
            .ToHashSet();

        // Everything starts from records the user owns and likes
        var owned = taste.Albums
            .Where(a => a.Status == RecordStatus.Owned && a.ArtistName is not ("Various" or "Unknown Artist"))
            .Select(a => (Album: a, a.Weight))
            .ToList();
        var starts = PickWeighted(owned, OwnedAlbums);
        var stylesOf = await tasteService.StylesOfAsync(starts.Select(a => a.AlbumId).ToList(), ct);

        var searches = starts
            .Where(a => stylesOf[a.AlbumId].Count > 0)
            .Select(a => TryAsync(() => SimilarToAsync(a, stylesOf[a.AlbumId])))
            .ToList();
        if (starts.Count > 0)
        {
            var artist = PickWeighted(owned, 1)[0].ArtistName;
            searches.Add(TryAsync(async () =>
                PickWeighted(Fresh(await catalog.LpsByArtistAsync(artist, ct)).Select(a => (a, 1.0)), MostPerArtist)
                    .Select(a => Suggest(a, $"More from {artist}"))
                    .ToList()));
        }
        if (searches.Count < 2)
        {
            searches.AddRange(PickWeighted(StarterStyles.Select(s => (s, 1.0)), StarterSearches)
                .Select(style => TryAsync(async () =>
                    PickWeighted(Fresh(await catalog.LpsByStylesAsync([style], 1, ct)).Select(a => (a, 1.0)), MostPerAlbum)
                        .Select(a => Suggest(a, $"Popular in {style}"))
                        .ToList())));
        }
        var found = await Task.WhenAll(searches);

        var fromPeople = taste.Matches
            .Where(m => m.Summary.Match > 0)
            .SelectMany(m => m.Albums.Select(a => (Album: a, m.Summary)))
            .Where(x => x.Album.Format == "LP" && x.Album.DiscogsMasterId is int id && !seenIds.Contains(id) &&
                        !seenNames.Contains(AlbumKey.For(x.Album.ArtistName, x.Album.Title)))
            .Select(x => (Key: x, Weight: (double)x.Summary.Match))
            .ToList();
        var peoplesAlbums = PickWeighted(fromPeople, MostFromPeople).Select(x => new SuggestionDto(
            new CatalogSearchResultDto(
                x.Album.AlbumId,
                x.Album.DiscogsMasterId,
                x.Album.ArtistName,
                x.Album.Title,
                x.Album.ReleaseYear,
                x.Album.CoverUrl,
                "Catalog"),
            x.Album.Styles ?? [],
            $"On {x.Summary.DisplayName}'s shelf, a {x.Summary.Match}% taste match",
            null));

        var suggestions = peoplesAlbums
            .Concat(found.OfType<List<SuggestionDto>>().SelectMany(s => s))
            .DistinctBy(s => s.Album.DiscogsMasterId)
            .ToArray();

        // Some searches may fail while others work, but there must be something to show
        if (suggestions.Length == 0 && found.All(f => f is null))
            throw new CatalogSearchUnavailableException(new HttpRequestException("Every Discogs search failed."));

        var scores = await critics.ScoresAsync(suggestions.Select(s => (s.Album.ArtistName, s.Album.Title)), ct);
        suggestions = suggestions
            .Select(s => s with { Critics = scores.GetValueOrDefault(AlbumKey.For(s.Album.ArtistName, s.Album.Title)) })
            .Where(s => s.Critics is null || s.Critics.Score >= LowestScore)
            .GroupBy(s => s.Reason)
            .SelectMany(g => g.OrderBy(s => s.Critics is null).Take(MostPerAlbum))
            .ToArray();

        Random.Shared.Shuffle(suggestions);
        return [.. suggestions];

        // Albums that share the most styles with one the user owns, from around the same time
        async Task<List<SuggestionDto>> SimilarToAsync(TasteAlbum start, List<string> styles)
        {
            var pair = styles.OrderBy(_ => Random.Shared.Next()).Take(2).ToList();
            var close = Fresh(await catalog.LpsByStylesAsync(pair, 1, ct));
            if (close.Count < MostPerAlbum)
                close.AddRange(Fresh(await catalog.LpsByStylesAsync(pair.Count > 1 ? [pair[0]] : pair, pair.Count > 1 ? 1 : 2, ct)));

            return PickWeighted(
                    close
                        .DistinctBy(a => a.Album.DiscogsMasterId)
                        .Where(a => AlbumKey.Clean(a.Album.ArtistName) != AlbumKey.Clean(start.ArtistName))
                        .Select(a => (a, Math.Pow(Closeness(start.ReleaseYear, styles, a), 3))),
                    FoundPerAlbum)
                .Select(a => Suggest(a, $"Because you own {start.Title}"))
                .ToList();
        }

        List<DiscogsAlbum> Fresh(IEnumerable<DiscogsAlbum> albums) => albums
            .Where(a => a.Album.DiscogsMasterId is int id && !seenIds.Contains(id) &&
                        a.Album.DefaultCoverUrl is not null &&
                        AlbumKey.Clean(a.Album.ArtistName) != "various" &&
                        !seenNames.Contains(AlbumKey.For(a.Album.ArtistName, a.Album.Title)))
            .ToList();

        static SuggestionDto Suggest(DiscogsAlbum album, string reason) =>
            new(album.Album, album.Styles, reason, null);

        static async Task<List<SuggestionDto>?> TryAsync(Func<Task<List<SuggestionDto>>> search)
        {
            try
            {
                return await search();
            }
            catch (CatalogSearchUnavailableException)
            {
                return null;
            }
        }
    }

    /// <summary>From 0 to 1: how many styles they share, and much less for albums from another time.</summary>
    private static double Closeness(int? year, List<string> styles, DiscogsAlbum album)
    {
        var shared = styles.Intersect(album.Styles).Count() / (double)styles.Union(album.Styles).Count();
        var near = year is int from && album.Album.ReleaseYear is int to
            ? Math.Max(0, 1 - Math.Abs(from - to) / 25.0)
            : 0.5;
        return shared * (0.2 + 0.8 * near);
    }

    public async Task SkipAsync(string userId, int discogsMasterId)
    {
        if (await db.AlbumSkips.AnyAsync(s => s.UserId == userId && s.DiscogsMasterId == discogsMasterId))
            return;
        db.AlbumSkips.Add(new AlbumSkip { UserId = userId, DiscogsMasterId = discogsMasterId });
        await db.SaveChangesAsync();
    }

    public Task UndoSkipAsync(string userId, int discogsMasterId) =>
        db.AlbumSkips.Where(s => s.UserId == userId && s.DiscogsMasterId == discogsMasterId).ExecuteDeleteAsync();

    /// <summary>Picks at random, favouring heavier ones.</summary>
    private static List<T> PickWeighted<T>(IEnumerable<(T Item, double Weight)> choices, int count) =>
        choices
            .Where(c => c.Weight > 0)
            .OrderByDescending(c => Math.Pow(Random.Shared.NextDouble(), 1 / c.Weight))
            .Take(count)
            .Select(c => c.Item)
            .ToList();
}
