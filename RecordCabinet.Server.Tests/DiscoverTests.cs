using System.Net;
using System.Text.Json;
using System.Web;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using RecordCabinet.Server.DTOs;
using RecordCabinet.Server.Models;
using RecordCabinet.Server.Services;

namespace RecordCabinet.Server.Tests;

public class DiscoverTests : IDisposable, ICriticScoreService
{
    private readonly TestDatabase _database = new();
    private bool _discogsDown;

    public DiscoverTests() => _database.AddUser("me");

    public void Dispose() => _database.Dispose();

    /// <summary>A Discogs where every artist has ten ambient albums, numbered from their name.</summary>
    private HttpResponseMessage Discogs(HttpRequestMessage request)
    {
        if (_discogsDown)
            return new HttpResponseMessage(HttpStatusCode.TooManyRequests);

        var query = HttpUtility.ParseQueryString(request.RequestUri!.Query);
        var artist = query["artist"] ?? "Popular";
        var master = query["type"] == "master";
        return FakeHttp.Ok(JsonSerializer.Serialize(new
        {
            results = Enumerable.Range(1, 10).Select(n => new
            {
                type = master ? "master" : "release",
                id = artist[^1] * 100 + n + (master ? 0 : 1_000_000),
                master_id = artist[^1] * 100 + n,
                title = $"{artist} - Album {n}",
                year = master ? "1994" : "2015",
                format = n == 5 && artist == "Popular" ? new[] { "Vinyl", "LP", "Compilation" }
                    : n == 6 && artist == "Popular" ? ["Vinyl", "EP", "Album"]
                    : ["Vinyl", "LP", "Album"],
                genre = new[] { "Electronic" },
                style = new[] { artist.StartsWith("Folk") ? "Folk" : "Ambient" },
                cover_image = "https://example.com/a.jpg"
            })
        }));
    }

    /// <summary>Critics disliked every Album 7 and liked every Album 8.</summary>
    public Task<Dictionary<string, CriticScoreDto>> ScoresAsync(
        IEnumerable<(string ArtistName, string Title)> albums, CancellationToken ct = default) =>
        Task.FromResult(albums
            .Where(a => a.Title is "Album 7" or "Album 8")
            .ToDictionary(a => AlbumKey.For(a.ArtistName, a.Title), a => new CriticScoreDto(a.Title == "Album 7" ? 40 : 90, null)));

    private async Task<T> Run<T>(Func<TasteService, DiscoverService, Task<T>> action)
    {
        await using var db = _database.CreateContext();
        var catalog = new CatalogService(
            db,
            new FakeHttp(Discogs),
            new MemoryCache(new MemoryCacheOptions()),
            new ConfigurationBuilder().Build(),
            NullLogger<CatalogService>.Instance);
        var taste = new TasteService(db, catalog);
        return await action(taste, new DiscoverService(db, catalog, taste, this));
    }

    private async Task Shelve(string user, string artist, int from, int count, RecordStatus status = RecordStatus.Owned, int? rating = null)
    {
        await using var db = _database.CreateContext();
        var records = new RecordService(db);
        for (var n = from; n < from + count; n++)
            await records.CreateAsync(user, new CreateRecordDto(
                null, artist[^1] * 100 + n, artist, $"Album {n}", 1994, "LP", null, status, null, null, rating));
    }

    private void Befriend(string other)
    {
        using var db = _database.CreateContext();
        db.Friendships.Add(new Friendship { RequesterId = other, AddresseeId = "me", Status = FriendshipStatus.Accepted });
        db.SaveChanges();
    }

    [Fact]
    public async Task Suggestions_leave_out_albums_already_listed_heard_or_skipped()
    {
        await Shelve("me", "Eno", 1, 6);
        await Shelve("me", "Eno", 7, 1, RecordStatus.Interested);
        await using (var db = _database.CreateContext())
            await new ListeningService(db, new RecordService(db)).LogAsync("me", new LogListenDto(
                new DateOnly(2026, 12, 30), null,
                new ListenAlbumDto(null, null, "Eno", "Album 8", null, null), null, null, ListenOutcome.Keep));
        await Run(async (_, d) => { await d.SkipAsync("me", 'o' * 100 + 9); await d.SkipAsync("me", 'o' * 100 + 9); return 0; });

        var suggestions = await Run((_, d) => d.SuggestAsync("me"));
        Assert.Equal("Album 10", Assert.Single(suggestions, s => s.Album.ArtistName == "Eno").Album.Title);

        await Run(async (_, d) => { await d.UndoSkipAsync("me", 'o' * 100 + 9); return 0; });
        Assert.Equal(2, (await Run((_, d) => d.SuggestAsync("me"))).Count(s => s.Album.ArtistName == "Eno"));
    }

    [Fact]
    public async Task Suggestions_are_lps_like_an_owned_album_with_the_albums_own_year()
    {
        await Shelve("me", "Eno", 1, 1);
        await Shelve("me", "Folk Z", 1, 1, RecordStatus.Wantlist);
        var suggestions = await Run((_, d) => d.SuggestAsync("me"));

        var similar = suggestions.Where(s => s.Album.ArtistName == "Popular").ToList();
        Assert.NotEmpty(similar);
        Assert.All(similar, s => Assert.Equal(("Because you own Album 1", 1994), (s.Reason, s.Album.ReleaseYear)));
        Assert.DoesNotContain(similar, s => s.Album.Title is "Album 5" or "Album 6" or "Album 7");
        Assert.All(suggestions, s => Assert.Equal(s.Album.Title == "Album 8" ? 90 : null, s.Critics?.Score));
        Assert.DoesNotContain(suggestions, s => s.Album.ArtistName == "Folk Z");
    }

    [Fact]
    public async Task Empty_cabinet_still_gets_suggestions()
    {
        var suggestions = await Run((_, d) => d.SuggestAsync("me"));
        Assert.NotEmpty(suggestions);
        Assert.All(suggestions, s => Assert.StartsWith("Popular in", s.Reason));
    }

    [Fact]
    public async Task Discogs_failing_is_reported_and_leaves_genres_for_later()
    {
        await Shelve("me", "Eno", 1, 2);
        _discogsDown = true;

        await Assert.ThrowsAsync<CatalogSearchUnavailableException>(() => Run((_, d) => d.SuggestAsync("me")));
        Assert.Equal((0, 2), await Counts());
        _discogsDown = false;
        Assert.Equal((2, 0), await Counts());

        async Task<(int, int)> Counts()
        {
            var taste = await Run((t, _) => t.GetProfileAsync("me"));
            return (taste.Albums, taste.Pending);
        }
    }

    [Fact]
    public async Task Profile_weighs_styles_by_list_and_rating()
    {
        await Shelve("me", "Eno", 1, 2); // 2 x 3
        await Shelve("me", "Folk A", 1, 1, RecordStatus.Interested); // 1
        await Shelve("me", "Folk B", 1, 5, RecordStatus.Owned, 1); // Disliked

        var taste = await Run((t, _) => t.GetProfileAsync("me"));
        Assert.Equal(["Ambient", "Folk"], taste.Styles.Select(s => s.Name));
        Assert.Equal(6 / 7.0, taste.Styles[0].Share, 6);
        Assert.Equal(new TasteShareDto("Electronic", 1), Assert.Single(taste.Genres));
        Assert.Equal("1990s", Assert.Single(taste.Decades).Name);
    }

    [Fact]
    public async Task Only_visible_shelves_are_matched_and_interested_lists_stay_private()
    {
        _database.AddUser("public", ShelfPrivacy.Public);
        _database.AddUser("friend");
        _database.AddUser("folkie", ShelfPrivacy.Public);
        _database.AddUser("stranger");
        _database.AddUser("private", ShelfPrivacy.Private);
        Befriend("friend");
        Befriend("private");
        await Shelve("me", "Eno", 1, 5);
        foreach (var user in new[] { "public", "stranger", "private" })
            await Shelve(user, "Eno", 1, 5);
        await Shelve("friend", "Eno", 1, 6);
        await Shelve("friend", "Secret Z", 1, 5, RecordStatus.Interested);
        await Shelve("folkie", "Folk F", 1, 5);
        for (var i = 0; i < 4; i++)
            await Run((t, _) => t.GetProfileAsync("me"));

        var matches = (await Run((t, _) => t.GetProfileAsync("me"))).Matches;
        Assert.Equal(["folkie", "friend", "public"], matches.Select(m => m.UserName).Order());
        Assert.Equal((100, 5), matches.Where(m => m.UserName == "friend").Select(m => (m.Match, m.SharedAlbums)).Single());
        Assert.Equal(0, matches.Single(m => m.UserName == "folkie").Match);

        var suggestions = await Run((_, d) => d.SuggestAsync("me"));
        Assert.DoesNotContain(suggestions, s => s.Album.ArtistName is "Secret Z" or "Folk F");
        Assert.Contains(suggestions, s => s.Reason == "On friend's shelf, a 100% taste match");
    }

    [Fact]
    public async Task Friends_do_not_see_the_interested_list()
    {
        _database.AddUser("friend", ShelfPrivacy.Public);
        await Shelve("friend", "Eno", 1, 1);
        await Shelve("friend", "Secret Z", 1, 1, RecordStatus.Interested);

        await using var db = _database.CreateContext();
        var shelf = await new FriendService(db).GetFriendShelfAsync("me", "friend");
        Assert.Equal("Eno", Assert.Single(shelf.Records).ArtistName);
    }
}
