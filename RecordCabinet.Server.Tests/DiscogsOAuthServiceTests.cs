using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using RecordCabinet.Server.Data;
using RecordCabinet.Server.DTOs;
using RecordCabinet.Server.Services;

namespace RecordCabinet.Server.Tests;

public class DiscogsOAuthServiceTests : IDisposable
{
    private static readonly DiscogsImportRequestDto CollectionOnly = new(ImportWantlist: false);

    private readonly TestDatabase _database = new();
    private readonly DiscogsTokenProtector _protector = new(new EphemeralDataProtectionProvider());

    public void Dispose() => _database.Dispose();

    private DiscogsOAuthService CreateService(AppDbContext db, FakeHttp http) => new(
        http.CreateClient(),
        db,
        new MemoryCache(new MemoryCacheOptions()),
        new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Discogs:ConsumerKey"] = "key",
            ["Discogs:ConsumerSecret"] = "secret"
        }).Build(),
        _protector);

    private static FakeHttp CollectionWithFormats(string formatsJson) => new(_ => FakeHttp.Ok($$"""
        {
          "pagination": { "pages": 1 },
          "releases": [{ "basic_information": {
            "title": "Album", "year": 1999, "master_id": 5,
            "artists": [{ "name": "Artist (2)" }],
            "formats": {{formatsJson}}
          } }]
        }
        """));

    [Theory]
    [InlineData("""[{"name":"Vinyl","descriptions":["LP","Album"]}]""", "LP")]
    [InlineData("""[{"name":"Vinyl"}]""", "LP")]
    [InlineData("""[{"name":"Vinyl","descriptions":["7\"","45 RPM"]}]""", "7\"")]
    [InlineData("""[{"name":"Vinyl","descriptions":["10\"","EP"]}]""", "10\"")]
    [InlineData("""[{"name":"Vinyl","descriptions":["12\"","33 ⅓ RPM"]}]""", "12\"")]
    [InlineData("""[{"name":"CD","descriptions":["Album"]}]""", "CD")]
    [InlineData("""[{"name":"CD","descriptions":["EP"]}]""", "CD")]
    [InlineData("""[{"name":"CDr"}]""", "CD")]
    [InlineData("""[{"name":"Cassette","descriptions":["Album"]}]""", "Cassette")]
    [InlineData("""[{"name":"DVD"}]""", "Other")]
    [InlineData("[]", "Other")]
    [InlineData("""[{"name":"CD"},{"name":"Vinyl","descriptions":["LP"]}]""", "LP")]
    [InlineData("""[{"name":"Box Set"},{"name":"CD"}]""", "Box Set")]
    public async Task Import_maps_the_discogs_format(string formatsJson, string expected)
    {
        _database.AddUser("eli", token: "token");
        using var db = _database.CreateContext();

        await CreateService(db, CollectionWithFormats(formatsJson)).ImportLibraryAsync("eli", CollectionOnly);

        using var check = _database.CreateContext();
        Assert.Equal(expected, Assert.Single(check.UserRecords).Format);
    }

    [Fact]
    public async Task Importing_twice_skips_duplicates()
    {
        _database.AddUser("eli", token: "token");
        var http = CollectionWithFormats("""[{"name":"CD"}]""");

        using (var db = _database.CreateContext())
            await CreateService(db, http).ImportLibraryAsync("eli", CollectionOnly);

        using var second = _database.CreateContext();
        var result = await CreateService(second, http).ImportLibraryAsync("eli", CollectionOnly);

        Assert.Equal(0, result.ImportedOwned);
        Assert.Equal(1, result.SkippedDuplicates);
        Assert.Single(second.UserRecords);
    }

    [Fact]
    public async Task Connecting_stores_encrypted_tokens_that_import_can_use()
    {
        _database.AddUser("eli");
        var http = new FakeHttp(request => FakeHttp.Ok(request.RequestUri!.AbsolutePath switch
        {
            "/oauth/request_token" => "oauth_token=request&oauth_token_secret=request-secret",
            "/oauth/access_token" => "oauth_token=plain-token&oauth_token_secret=plain-secret",
            "/oauth/identity" => """{ "username": "eli-discogs" }""",
            _ => """{ "pagination": { "pages": 1 }, "releases": [] }"""
        }));

        using var db = _database.CreateContext();
        var service = CreateService(db, http);
        await service.StartAuthorizationAsync("eli", "https://localhost/callback");
        await service.CompleteAuthorizationAsync("request", "verifier");

        using (var check = _database.CreateContext())
        {
            var user = Assert.Single(check.Users);
            Assert.DoesNotContain("plain-token", user.DiscogsAccessToken);
            Assert.DoesNotContain("plain-secret", user.DiscogsAccessTokenSecret);
            Assert.Equal("plain-token", _protector.Unprotect(user.DiscogsAccessToken!));
            Assert.Equal("plain-secret", _protector.Unprotect(user.DiscogsAccessTokenSecret!));
        }

        await service.ImportLibraryAsync("eli", CollectionOnly);
        Assert.Contains("oauth_token=\"plain-token\"", http.AuthorizationHeaders[^1]);
        Assert.Contains("secret&plain-secret", http.AuthorizationHeaders[^1]);
    }

    [Fact]
    public async Task Import_encrypts_tokens_saved_before_encryption_existed()
    {
        _database.AddUser("eli", token: "legacy");
        var http = CollectionWithFormats("[]");
        using var db = _database.CreateContext();

        await CreateService(db, http).ImportLibraryAsync("eli", CollectionOnly);

        Assert.Contains("oauth_token=\"legacy\"", http.AuthorizationHeaders[0]);
        using var check = _database.CreateContext();
        var user = Assert.Single(check.Users);
        Assert.True(DiscogsTokenProtector.IsProtected(user.DiscogsAccessToken!));
        Assert.True(DiscogsTokenProtector.IsProtected(user.DiscogsAccessTokenSecret!));
    }

    [Fact]
    public void Tokens_encrypted_with_a_lost_key_ask_the_user_to_reconnect()
    {
        var stored = new DiscogsTokenProtector(new EphemeralDataProtectionProvider()).Protect("token");

        var ex = Assert.Throws<InvalidOperationException>(() => _protector.Unprotect(stored));
        Assert.Contains("connect again", ex.Message);
    }
}
