using System.Net;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using RecordCabinet.Server.Data;
using RecordCabinet.Server.Models;

namespace RecordCabinet.Server.Tests;

/// <summary>A throwaway in-memory database; each instance is isolated.</summary>
public sealed class TestDatabase : IDisposable
{
    private readonly SqliteConnection _connection = new("DataSource=:memory:");

    public TestDatabase()
    {
        _connection.Open();
        using var db = CreateContext();
        db.Database.EnsureCreated();
    }

    public AppDbContext CreateContext() =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseSqlite(_connection).Options);

    public void AddUser(string id, ShelfPrivacy privacy = ShelfPrivacy.FriendsOnly, string? token = null)
    {
        using var db = CreateContext();
        db.Users.Add(new ApplicationUser
        {
            Id = id,
            UserName = id,
            ShelfPrivacy = privacy,
            DiscogsUserName = token is null ? null : id,
            DiscogsAccessToken = token,
            DiscogsAccessTokenSecret = token is null ? null : token + "-secret"
        });
        db.SaveChanges();
    }

    public void Dispose() => _connection.Dispose();
}

public sealed class FakeHttp(Func<HttpRequestMessage, HttpResponseMessage> respond)
    : HttpMessageHandler, IHttpClientFactory
{
    public List<string> AuthorizationHeaders { get; } = [];

    public HttpClient CreateClient(string name = "") =>
        new(this, disposeHandler: false) { BaseAddress = new Uri("https://api.discogs.com/") };

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
    {
        AuthorizationHeaders.Add(request.Headers.Authorization?.ToString() ?? "");
        return Task.FromResult(respond(request));
    }

    public static HttpResponseMessage Ok(string body) =>
        new(HttpStatusCode.OK) { Content = new StringContent(body) };
}
