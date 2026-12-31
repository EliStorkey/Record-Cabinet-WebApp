using Microsoft.EntityFrameworkCore;
using RecordCabinet.Server.Data;
using RecordCabinet.Server.DTOs;
using RecordCabinet.Server.Models;

namespace RecordCabinet.Server.Services;

public class TasteService(AppDbContext db, ICatalogService catalog) : ITasteService
{
    // Discogs allows 60 requests a minute across everyone
    private const int LookupsPerCall = 10;
    private const int MostPeopleCompared = 200;
    private const int MostMatches = 10;
    // Fewer than this says too little to compare
    private const int FewestAlbumsToMatch = 5;

    public async Task<TasteDto> GetProfileAsync(string userId, CancellationToken ct = default)
    {
        await LookUpGenresAsync(userId, ct);

        var taste = await LoadAsync(userId, ct);
        var known = taste.Albums.Where(a => a.Genres is { Count: > 0 }).ToList();
        return new TasteDto(
            known.Count,
            taste.Albums.Count(a => a.Genres is null),
            Shares(known, a => a.Genres!),
            taste.Styles.Take(12).ToList(),
            Shares(known.Where(a => a.ReleaseYear is not null), a => [$"{a.ReleaseYear / 10 * 10}s"])
                .OrderBy(d => d.Name)
                .ToList(),
            taste.Matches.Select(m => m.Summary).ToList());
    }

    public async Task<Taste> LoadAsync(string userId, CancellationToken ct = default)
    {
        var people = await VisiblePeople(userId)
            .Select(u => new { u.Id, u.UserName, u.DisplayName })
            .Take(MostPeopleCompared)
            .ToListAsync(ct);
        var ids = people.Select(p => p.Id).ToList();

        var rows = await db.UserRecords
            .AsNoTracking()
            // Other people's interested lists are private
            .Where(r => r.UserId == userId || (ids.Contains(r.UserId) && r.Status != RecordStatus.Interested))
            .Select(r => new
            {
                r.UserId,
                Album = new TasteAlbum(
                    r.CatalogAlbumId,
                    r.CatalogAlbum.DiscogsMasterId,
                    r.CatalogAlbum.Artist.Name,
                    r.CatalogAlbum.Title,
                    r.CatalogAlbum.ReleaseYear,
                    r.CatalogAlbum.DefaultCoverUrl,
                    r.CatalogAlbum.Genres,
                    r.CatalogAlbum.Styles,
                    r.Format,
                    r.Status,
                    // Nor are their ratings shown anywhere
                    r.UserId == userId ? r.Rating : null)
            })
            .ToListAsync(ct);

        // Several pressings of one album count once
        var shelves = rows
            .GroupBy(r => r.UserId)
            .ToDictionary(
                g => g.Key,
                g => g.Select(r => r.Album)
                    .GroupBy(a => a.AlbumId)
                    .Select(same => same.MaxBy(a => a.Weight)!)
                    .ToList());

        var mine = shelves.GetValueOrDefault(userId, []);
        // Albums heard and liked count too, even when they never joined a list
        var listed = mine.Select(a => a.AlbumId).ToHashSet();
        var liked = await db.Listens
            .AsNoTracking()
            .Where(l => l.UserId == userId && l.Rating >= 4)
            .Select(l => new TasteAlbum(
                l.CatalogAlbumId,
                l.CatalogAlbum.DiscogsMasterId,
                l.CatalogAlbum.Artist.Name,
                l.CatalogAlbum.Title,
                l.CatalogAlbum.ReleaseYear,
                l.CatalogAlbum.DefaultCoverUrl,
                l.CatalogAlbum.Genres,
                l.CatalogAlbum.Styles,
                "LP",
                RecordStatus.Interested,
                l.Rating))
            .ToListAsync(ct);
        mine.AddRange(liked.DistinctBy(a => a.AlbumId).Where(a => !listed.Contains(a.AlbumId)));

        var myStyles = StyleShares(mine);
        var matches = people
            .Where(p => shelves.ContainsKey(p.Id))
            .Select(p => Compare(p.UserName!, p.DisplayName ?? p.UserName!, mine, myStyles, shelves[p.Id]))
            .OfType<TasteMatch>()
            .OrderByDescending(m => m.Summary.Match)
            .Take(MostMatches)
            .ToList();

        return new Taste(mine, myStyles, matches);
    }

    /// <summary>Friends who share their shelf, and everyone whose shelf is public.</summary>
    private IQueryable<ApplicationUser> VisiblePeople(string userId) =>
        // AsNoTracking here would also apply to queries this is used inside, which then could not be saved
        db.Users
            .Where(u => u.Id != userId && u.UserName != null)
            .Select(u => new
            {
                User = u,
                Friend = db.Friendships.Any(f =>
                    f.Status == FriendshipStatus.Accepted &&
                    ((f.RequesterId == userId && f.AddresseeId == u.Id) ||
                     (f.RequesterId == u.Id && f.AddresseeId == userId)))
            })
            .Where(p => p.User.ShelfPrivacy == ShelfPrivacy.Public ||
                        (p.User.ShelfPrivacy == ShelfPrivacy.FriendsOnly && p.Friend))
            .OrderByDescending(p => p.Friend)
            .ThenBy(p => p.User.Id)
            .Select(p => p.User);

    private static TasteMatch? Compare(
        string userName,
        string displayName,
        List<TasteAlbum> mine,
        List<TasteShareDto> myStyles,
        List<TasteAlbum> theirs)
    {
        if (mine.Count(HasStyles) < FewestAlbumsToMatch || theirs.Count(HasStyles) < FewestAlbumsToMatch)
            return null;

        var me = myStyles.ToDictionary(s => s.Name, s => s.Share);
        var them = StyleShares(theirs).ToDictionary(s => s.Name, s => s.Share);
        var shared = me.Keys.Where(them.ContainsKey).ToList();
        static double Length(IEnumerable<double> shares) => Math.Sqrt(shares.Sum(s => s * s));
        var match = shared.Sum(s => me[s] * them[s]) / (Length(me.Values) * Length(them.Values));

        var myAlbums = mine.Select(a => a.AlbumId).ToHashSet();
        return new TasteMatch(
            new TasteMatchDto(
                userName,
                displayName,
                (int)Math.Round(match * 100),
                theirs.Count(a => myAlbums.Contains(a.AlbumId)),
                shared.OrderByDescending(s => me[s] * them[s]).Take(3).ToList()),
            theirs);
    }

    private static bool HasStyles(TasteAlbum album) => album.Styles is { Count: > 0 };

    private static List<TasteShareDto> StyleShares(IEnumerable<TasteAlbum> albums) =>
        Shares(albums.Where(HasStyles), a => a.Styles!);

    /// <summary>Splits each album's weight between its names, largest share first.</summary>
    private static List<TasteShareDto> Shares(
        IEnumerable<TasteAlbum> albums,
        Func<TasteAlbum, IReadOnlyCollection<string>> names)
    {
        var weights = albums
            .Where(a => a.Weight > 0)
            .SelectMany(a => names(a).Select(name => (Name: name, Weight: a.Weight / names(a).Count)))
            .GroupBy(x => x.Name)
            .Select(g => (Name: g.Key, Weight: g.Sum(x => x.Weight)))
            .ToList();
        var total = weights.Sum(w => w.Weight);

        return weights
            .OrderByDescending(w => w.Weight)
            .ThenBy(w => w.Name)
            .Select(w => new TasteShareDto(w.Name, w.Weight / total))
            .ToList();
    }

    public async Task<Dictionary<int, List<string>>> StylesOfAsync(
        IReadOnlyCollection<int> albumIds,
        CancellationToken ct = default)
    {
        var albums = await db.CatalogAlbums
            .Include(a => a.Artist)
            .Where(a => albumIds.Contains(a.Id))
            .ToListAsync(ct);
        await LookUpAsync(albums.Where(a => a.Genres is null), ct);
        return albums.ToDictionary(a => a.Id, a => a.Styles ?? []);
    }

    private async Task LookUpGenresAsync(string userId, CancellationToken ct)
    {
        var people = VisiblePeople(userId).Select(u => u.Id);
        var waiting = db.CatalogAlbums.Include(a => a.Artist).Where(a => a.Genres == null);

        var albums = await waiting
            .Where(a => a.UserRecords.Any(r => r.UserId == userId) ||
                        db.Listens.Any(l => l.UserId == userId && l.CatalogAlbumId == a.Id))
            .OrderBy(a => a.ArtistId)
            .Take(100)
            .ToListAsync(ct);
        if (albums.Count == 0)
        {
            albums = await waiting
                .Where(a => a.UserRecords.Any(r => people.Contains(r.UserId)))
                .OrderBy(a => a.ArtistId)
                .Take(100)
                .ToListAsync(ct);
        }

        await LookUpAsync(albums, ct);
    }

    private async Task LookUpAsync(IEnumerable<CatalogAlbum> albums, CancellationToken ct)
    {
        var lookups = 0;
        try
        {
            // One request covers everything by an artist
            foreach (var byArtist in albums.GroupBy(a => a.ArtistId))
            {
                if (lookups++ >= LookupsPerCall)
                    break;

                var artistName = byArtist.First().Artist.Name;
                var found = await catalog.AlbumsByArtistAsync(artistName, ct);
                foreach (var album in byArtist)
                {
                    var match = found.FirstOrDefault(f => f.Album.DiscogsMasterId == album.DiscogsMasterId) ??
                                found.FirstOrDefault(f => AlbumKey.Clean(f.Album.Title) == AlbumKey.Clean(album.Title));
                    if (match is null)
                    {
                        if (lookups++ >= LookupsPerCall)
                            break;
                        match = await catalog.FindAlbumAsync(artistName, album.Title, ct);
                    }

                    album.Genres = match?.Genres ?? [];
                    album.Styles = match?.Styles ?? [];
                }
            }
        }
        catch (CatalogSearchUnavailableException)
        {
            // Whatever is left is tried again next time
        }

        await db.SaveChangesAsync(ct);
    }
}
