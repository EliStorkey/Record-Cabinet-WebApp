using System.Net;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using RecordCabinet.Server.Controllers;
using RecordCabinet.Server.Data;
using RecordCabinet.Server.DTOs;
using RecordCabinet.Server.Models;
using RecordCabinet.Server.Services;

namespace RecordCabinet.Server.Tests;

public class CatalogSearchTests : IDisposable
{
    private readonly TestDatabase _database = new();
    private readonly AppDbContext _db;

    public CatalogSearchTests()
    {
        _db = _database.CreateContext();
        _db.CatalogAlbums.Add(new CatalogAlbum { Title = "Airports", Artist = new Artist { Name = "Brian Eno" } });
        _db.SaveChanges();
    }

    public void Dispose()
    {
        _db.Dispose();
        _database.Dispose();
    }

    private CatalogController CreateController(Func<HttpRequestMessage, HttpResponseMessage> respond) =>
        new(new CatalogService(
            _db,
            new FakeHttp(respond),
            new MemoryCache(new MemoryCacheOptions()),
            new ConfigurationBuilder().Build(),
            NullLogger<CatalogService>.Instance));

    public static TheoryData<string> Failures => ["status", "network", "timeout", "bad-json"];

    private static HttpResponseMessage Fail(string failure) => failure switch
    {
        "status" => new HttpResponseMessage(HttpStatusCode.TooManyRequests),
        "network" => throw new HttpRequestException("no connection"),
        "timeout" => throw new TaskCanceledException("timed out"),
        _ => FakeHttp.Ok("<html>")
    };

    [Theory]
    [MemberData(nameof(Failures))]
    public async Task Automatic_search_falls_back_to_local_results(string failure)
    {
        var response = await CreateController(_ => Fail(failure)).Search("Eno");

        var ok = Assert.IsType<OkObjectResult>(response.Result);
        var results = Assert.IsType<List<CatalogSearchResultDto>>(ok.Value);
        Assert.Equal("Airports", Assert.Single(results).Title);
    }

    [Theory]
    [MemberData(nameof(Failures))]
    public async Task Explicit_discogs_search_reports_bad_gateway(string failure)
    {
        var response = await CreateController(_ => Fail(failure)).Search("Eno", external: true);

        var error = Assert.IsType<ObjectResult>(response.Result);
        Assert.Equal(502, error.StatusCode);
        Assert.Contains("Discogs search is unavailable", error.Value!.ToString());
    }

    [Fact]
    public async Task Artist_and_label_pages_are_not_offered_as_albums()
    {
        var response = await CreateController(_ => FakeHttp.Ok(
            """
            { "results": [
              { "type": "artist", "id": 1, "title": "Boards Of Canada" },
              { "type": "label", "id": 2, "title": "Not On Label (Boards Of Canada)" },
              { "type": "release", "id": 3, "title": "Boards Of Canada - Geogaddi" }
            ] }
            """)).Search("Boards", external: true);

        var ok = Assert.IsType<OkObjectResult>(response.Result);
        var results = Assert.IsType<List<CatalogSearchResultDto>>(ok.Value);
        Assert.Equal("Geogaddi", Assert.Single(results).Title);
    }

    [Fact]
    public async Task Successful_search_merges_local_and_discogs_results()
    {
        var response = await CreateController(_ => FakeHttp.Ok(
            """{ "results": [{ "type": "master", "id": 7, "title": "Brian Eno - Discreet Music", "year": "1975" }] }"""))
            .Search("Eno", external: true);

        var ok = Assert.IsType<OkObjectResult>(response.Result);
        var results = Assert.IsType<List<CatalogSearchResultDto>>(ok.Value);
        Assert.Equal(["Airports", "Discreet Music"], results.Select(r => r.Title));
    }
}
