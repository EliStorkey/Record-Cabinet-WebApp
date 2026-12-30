using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using RecordCabinet.Server.Services;

namespace RecordCabinet.Server.Tests;

/// <summary>Connecting Discogs from the app, over HTTP, with Discogs itself faked.</summary>
public class MobileDiscogsTests : IDisposable
{
    private const string Verified = "oauth_token=request&oauth_verifier=verifier";

    private readonly TestDatabase _database = new();
    private readonly List<WebApplicationFactory<Program>> _apps = [];
    private readonly HttpClient _client;

    public MobileDiscogsTests() => _client = CreateClient("Development");

    public void Dispose()
    {
        _apps.ForEach(app => app.Dispose());
        _database.Dispose();
    }

    private HttpClient CreateClient(string environment)
    {
        var discogs = new FakeHttp(request => FakeHttp.Ok(request.RequestUri!.AbsolutePath switch
        {
            "/oauth/request_token" => "oauth_token=request&oauth_token_secret=request-secret",
            "/oauth/access_token" => "oauth_token=access&oauth_token_secret=access-secret",
            _ => """{ "username": "eli-discogs" }"""
        }));
        var app = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment(environment);
            builder.UseSetting("Discogs:ConsumerKey", "key");
            builder.UseSetting("Discogs:ConsumerSecret", "secret");
            builder.ConfigureTestServices(services =>
            {
                services.AddScoped(_ => _database.CreateContext());
                services.AddHttpClient<IDiscogsOAuthService, DiscogsOAuthService>()
                    .ConfigurePrimaryHttpMessageHandler(() => discogs);
            });
        });
        _apps.Add(app);
        return app.CreateClient();
    }

    private static async Task SignInAsync(HttpClient client, string name)
    {
        client.DefaultRequestHeaders.Authorization = null;
        var response = await client.PostAsJsonAsync("/api/auth/token/register",
            new { userName = name, email = $"{name}@example.com", password = "password1" });
        var json = await response.Content.ReadFromJsonAsync<JsonElement>();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", json.GetProperty("accessToken").GetString());
    }

    private static Task<HttpResponseMessage> StartAsync(HttpClient client, string returnUrl = "recordcabinet://discogs") =>
        client.PostAsJsonAsync("/api/discogs/mobile/start", new { returnUrl });

    private Task<HttpResponseMessage> CompleteAsync() =>
        _client.PostAsJsonAsync("/api/discogs/mobile/complete",
            new { oauthToken = "request", oauthVerifier = "verifier" });

    private async Task<bool> IsConnectedAsync()
    {
        var status = await _client.GetFromJsonAsync<JsonElement>("/api/discogs/status");
        return status.GetProperty("connected").GetBoolean();
    }

    [Fact]
    public async Task Connects_the_signed_in_user()
    {
        await SignInAsync(_client, "eli");
        var start = await (await StartAsync(_client)).Content.ReadFromJsonAsync<JsonElement>();
        Assert.StartsWith("https://www.discogs.com/oauth/authorize?oauth_token=request",
            start.GetProperty("authorizeUrl").GetString());

        var page = await _client.GetStringAsync($"/api/discogs/mobile/callback?{Verified}");
        Assert.Contains("recordcabinet://discogs?oauth_token=request&amp;oauth_verifier=verifier", page);
        Assert.False(await IsConnectedAsync());

        Assert.Equal(HttpStatusCode.OK, (await CompleteAsync()).StatusCode);
        Assert.True(await IsConnectedAsync());
        Assert.Equal(HttpStatusCode.BadGateway, (await CompleteAsync()).StatusCode);
    }

    [Fact]
    public async Task Another_user_cannot_complete_the_sign_in()
    {
        await SignInAsync(_client, "eli");
        await StartAsync(_client);
        await SignInAsync(_client, "mallory");

        Assert.Equal(HttpStatusCode.BadGateway, (await CompleteAsync()).StatusCode);
        Assert.False(await IsConnectedAsync());
    }

    [Fact]
    public async Task The_website_callback_cannot_complete_a_mobile_sign_in()
    {
        await SignInAsync(_client, "eli");
        await StartAsync(_client);
        await _client.GetAsync($"/api/discogs/callback?{Verified}");
        Assert.False(await IsConnectedAsync());
    }

    [Fact]
    public async Task Declining_returns_to_the_app_without_a_code()
    {
        await SignInAsync(_client, "eli");
        await StartAsync(_client);
        var page = await _client.GetStringAsync("/api/discogs/mobile/callback?denied=request");
        Assert.Contains("href=\"recordcabinet://discogs\"", page);
    }

    [Theory]
    [InlineData("Development", "exp://127.0.0.1:8081/--/discogs", true)]
    [InlineData("Production", "exp://127.0.0.1:8081/--/discogs", false)]
    [InlineData("Production", "recordcabinet://discogs", true)]
    [InlineData("Development", "https://evil.example.com", false)]
    [InlineData("Development", "javascript:alert(1)", false)]
    [InlineData("Development", "/discogs", false)]
    public async Task Only_app_addresses_can_receive_the_code(string environment, string url, bool allowed)
    {
        var client = CreateClient(environment);
        await SignInAsync(client, "eli");
        var expected = allowed ? HttpStatusCode.OK : HttpStatusCode.BadRequest;
        Assert.Equal(expected, (await StartAsync(client, url)).StatusCode);
    }
}
