using System.Net;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging.Abstractions;
using RecordCabinet.Server.DTOs;
using RecordCabinet.Server.Services;

namespace RecordCabinet.Server.Tests;

public class CriticScoreTests
{
    private const string Infobox = "{{Infobox album | artist = [[The Band]] }}\n";

    private readonly Dictionary<string, string> _articles = [];
    private object[] _redirects = [];
    private bool _down;
    private int _requests;

    private readonly CriticScoreService _service;

    public CriticScoreTests() => _service = new CriticScoreService(
        new FakeHttp(_ =>
        {
            _requests++;
            return _down
                ? new HttpResponseMessage(HttpStatusCode.TooManyRequests)
                : FakeHttp.Ok(JsonSerializer.Serialize(new
                {
                    query = new
                    {
                        redirects = _redirects,
                        pages = _articles.Select(a => new
                        {
                            title = a.Key,
                            revisions = new[] { new { slots = new { main = new { content = a.Value } } } }
                        })
                    }
                }));
        }),
        new MemoryCache(new MemoryCacheOptions()),
        NullLogger<CriticScoreService>.Instance);

    private async Task<CriticScoreDto?> Score(string title = "Songs") =>
        (await _service.ScoresAsync([("The Band", title)])).Values.SingleOrDefault();

    [Theory]
    [InlineData("| MC = 84/100<ref>{{cite web|url=x}}</ref>\n| rev1 = AllMusic\n| rev1score = {{Rating|1|5}}", 84, null)]
    [InlineData("| rev1score = {{Rating|4.5|5}}<ref name=\"a\"/>\n| rev2Score = {{rating|3|4}}\n| rev3score = 9.0/10", 85, 3)]
    [InlineData("| rev1score = A−\n| rev2score = B+<!-- was A -->\n| rev3score = (favourable)", 86, 2)]
    [InlineData("|rev1=X|rev1score=8/10|rev2=Y|rev2score=6/10", 70, 2)]
    public async Task Reads_scores_in_the_ways_they_are_written(string table, int score, int? reviews)
    {
        _articles["Songs"] = $"{Infobox}{{{{Music ratings\n{table}\n}}}}\n| rev9score = 1/10";
        Assert.Equal(new CriticScoreDto(score, reviews), await Score());
    }

    [Theory]
    [InlineData("{{Music ratings | rev1score = 9/10 }}")]
    [InlineData("{{Music ratings | rev1score = (positive) | rev2score = 11/10 }}")]
    [InlineData("No table")]
    public async Task Has_no_score_without_two_reviews(string text)
    {
        _articles["Songs"] = Infobox + text;
        Assert.Null(await Score());
    }

    [Fact]
    public async Task Ignores_articles_about_something_else()
    {
        const string ratings = "{{Music ratings | MC = 90/100 }}";
        _articles["Songs"] = "{{Infobox book}} The Band " + ratings;
        _articles["Songs (album)"] = "{{Infobox album | artist = Others }}" + ratings;
        Assert.Null(await Score());
    }

    [Fact]
    public async Task Finds_the_article_despite_capitals_and_redirects()
    {
        _redirects = [new { from = "Songs of the Sea", to = "Songs of the Sea (EP)" }];
        _articles["Songs of the Sea (EP)"] = Infobox + "{{Music ratings | MC = 90/100 }}";
        Assert.Equal(90, (await Score("Songs Of The Sea"))?.Score);
    }

    [Fact]
    public async Task Remembers_answers_but_not_failures()
    {
        _articles["Songs"] = Infobox + "{{Music ratings | MC = 90/100 }}";
        _down = true;
        Assert.Null(await Score());
        _down = false;
        Assert.NotNull(await Score());
        Assert.NotNull(await Score());
        Assert.Equal(2, _requests);
    }
}
