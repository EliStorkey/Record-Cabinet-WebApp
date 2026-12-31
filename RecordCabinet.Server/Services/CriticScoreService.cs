using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Caching.Memory;
using RecordCabinet.Server.DTOs;

namespace RecordCabinet.Server.Services;

/// <summary>Reads the table of review scores that Wikipedia's album articles have.</summary>
public partial class CriticScoreService(
    IHttpClientFactory httpClientFactory,
    IMemoryCache cache,
    ILogger<CriticScoreService> logger) : ICriticScoreService
{
    // The most Wikipedia allows in one request
    private const int TitlesPerRequest = 50;
    // One critic alone is an opinion, not a score
    private const int FewestReviews = 2;

    private static readonly HashSet<string> SmallWords =
        ["a", "an", "and", "as", "at", "but", "by", "for", "from", "in", "nor", "of", "on", "or", "the", "to", "with"];

    private static readonly Dictionary<string, double> Grades = new()
    {
        ["A+"] = 100, ["A"] = 95, ["A-"] = 90,
        ["B+"] = 83, ["B"] = 75, ["B-"] = 67,
        ["C+"] = 58, ["C"] = 50, ["C-"] = 42,
        ["D+"] = 33, ["D"] = 25, ["D-"] = 17
    };

    [GeneratedRegex(@"<!--.*?-->|<ref[^>]*/>|<ref.*?</ref>", RegexOptions.Singleline | RegexOptions.IgnoreCase)]
    private static partial Regex CommentsAndReferences();

    [GeneratedRegex(@"\{\{\s*(?:Music|Album) (?:ratings|reviews)", RegexOptions.IgnoreCase)]
    private static partial Regex RatingsTable();

    [GeneratedRegex(@"\|\s*(?<name>MC|rev\d+\s*score)\s*=\s*(?<value>(?:\{\{[^{}]*\}\}|[^|{}\n])*)", RegexOptions.IgnoreCase)]
    private static partial Regex Score();

    [GeneratedRegex(@"\{\{\s*rating\s*\|\s*(?<got>[\d.]+)\s*\|\s*(?<of>\d+)|(?<got>\d+(?:\.\d+)?)\s*/\s*(?<of>\d+)", RegexOptions.IgnoreCase)]
    private static partial Regex OutOf();

    [GeneratedRegex(@"^[A-D][+-]?$")]
    private static partial Regex Grade();

    public async Task<Dictionary<string, CriticScoreDto>> ScoresAsync(
        IEnumerable<(string ArtistName, string Title)> albums,
        CancellationToken ct = default)
    {
        var scores = new Dictionary<string, CriticScoreDto>();
        var unknown = new List<(string Key, string ArtistName, List<string> Titles)>();
        foreach (var (artistName, title) in albums.DistinctBy(a => AlbumKey.For(a.ArtistName, a.Title)))
        {
            var key = AlbumKey.For(artistName, title);
            if (!cache.TryGetValue(CacheKey(key), out CriticScoreDto? known))
                unknown.Add((key, artistName, ArticleTitles(artistName, title)));
            else if (known is not null)
                scores[key] = known;
        }

        try
        {
            var articles = new Dictionary<string, string>();
            foreach (var titles in unknown.SelectMany(a => a.Titles).Distinct().Chunk(TitlesPerRequest))
                await ReadArticlesAsync(titles, articles, ct);

            foreach (var (key, artistName, titles) in unknown)
            {
                var article = titles
                    .Select(t => articles.GetValueOrDefault(t))
                    .FirstOrDefault(text => text is not null && IsAbout(text, artistName));
                var score = article is null ? null : ReadScore(article);
                cache.Set(CacheKey(key), score, TimeSpan.FromDays(7));
                if (score is not null)
                    scores[key] = score;
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException ||
                                   (ex is OperationCanceledException && !ct.IsCancellationRequested))
        {
            logger.LogWarning(ex, "Critics' scores could not be read from Wikipedia.");
        }

        return scores;
    }

    private static string CacheKey(string albumKey) => $"critics:{albumKey}";

    /// <summary>The names an album's article is likely to have, most specific first.</summary>
    private static List<string> ArticleTitles(string artistName, string title)
    {
        // Discogs capitalises every word, but article titles are case sensitive
        var words = title.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var name = string.Join(' ', words.Select((word, i) =>
            i > 0 && SmallWords.Contains(word.ToLowerInvariant()) ? word.ToLowerInvariant() : word));

        return new[] { $"{name} ({artistName} album)", $"{name} (album)", name, title }
            // These characters have a meaning in article titles
            .Where(t => t.IndexOfAny(['|', '#', '[', ']', '{', '}', '<', '>']) < 0)
            .Distinct()
            .ToList();
    }

    private async Task ReadArticlesAsync(string[] titles, Dictionary<string, string> articles, CancellationToken ct)
    {
        var client = httpClientFactory.CreateClient("Wikipedia");
        using var form = new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["action"] = "query",
            ["format"] = "json",
            ["formatversion"] = "2",
            ["redirects"] = "1",
            ["prop"] = "revisions",
            ["rvprop"] = "content",
            ["rvslots"] = "main",
            ["titles"] = string.Join('|', titles)
        });
        using var response = await client.PostAsync("w/api.php", form, ct);
        response.EnsureSuccessStatusCode();
        await using var stream = await response.Content.ReadAsStreamAsync(ct);
        using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct);
        if (!doc.RootElement.TryGetProperty("query", out var query))
            return;

        var pages = new Dictionary<string, string>();
        foreach (var page in query.GetProperty("pages").EnumerateArray())
        {
            if (page.TryGetProperty("revisions", out var revisions) &&
                revisions[0].GetProperty("slots").GetProperty("main").TryGetProperty("content", out var content))
            {
                pages[page.GetProperty("title").GetString()!] = content.GetString()!;
            }
        }

        // Follow each title to the page it ended up at
        var moved = new Dictionary<string, string>();
        foreach (var step in new[] { "normalized", "redirects" })
        {
            if (!query.TryGetProperty(step, out var moves))
                continue;
            foreach (var move in moves.EnumerateArray())
                moved[move.GetProperty("from").GetString()!] = move.GetProperty("to").GetString()!;
        }

        foreach (var title in titles)
        {
            var at = title;
            for (var i = 0; i < 3 && moved.TryGetValue(at, out var next); i++)
                at = next;
            if (pages.TryGetValue(at, out var text))
                articles[title] = text;
        }
    }

    private static bool IsAbout(string article, string artistName) =>
        article.Contains("Infobox album", StringComparison.OrdinalIgnoreCase) &&
        article.Contains(artistName, StringComparison.OrdinalIgnoreCase);

    private static CriticScoreDto? ReadScore(string article)
    {
        var text = CommentsAndReferences().Replace(article, "");
        var table = RatingsTable().Match(text);
        if (!table.Success)
            return null;

        // Up to the braces that close the table
        var end = table.Index;
        for (var depth = 0; end < text.Length - 1; end++)
        {
            if (text[end] == '{') depth++;
            else if (text[end] == '}' && --depth == 0) break;
        }

        var reviews = new List<double>();
        foreach (Match match in Score().Matches(text[table.Index..end]))
        {
            if (ToPercent(match.Groups["value"].Value) is not double percent)
                continue;
            // Metacritic is already an average of many
            if (match.Groups["name"].Value.Equals("MC", StringComparison.OrdinalIgnoreCase))
                return new CriticScoreDto((int)Math.Round(percent), null);
            reviews.Add(percent);
        }

        return reviews.Count < FewestReviews
            ? null
            : new CriticScoreDto((int)Math.Round(reviews.Average()), reviews.Count);
    }

    private static double? ToPercent(string value)
    {
        var outOf = OutOf().Match(value);
        if (outOf.Success &&
            double.TryParse(outOf.Groups["got"].Value, CultureInfo.InvariantCulture, out var got) &&
            double.TryParse(outOf.Groups["of"].Value, CultureInfo.InvariantCulture, out var of) &&
            of > 0 && got <= of)
        {
            return got / of * 100;
        }

        var grade = value.Replace('−', '-').Replace('–', '-').Trim(' ', '\'');
        return Grade().IsMatch(grade) && Grades.TryGetValue(grade, out var percent) ? percent : null;
    }
}
