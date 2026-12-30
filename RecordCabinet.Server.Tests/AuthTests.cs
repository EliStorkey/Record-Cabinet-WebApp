using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using RecordCabinet.Server.Models;

namespace RecordCabinet.Server.Tests;

/// <summary>Runs the whole app over HTTP, against an in-memory database.</summary>
public class AuthTests : IDisposable
{
    private const string Password = "password1";

    private readonly TestDatabase _database = new();
    private readonly WebApplicationFactory<Program> _app;
    private readonly HttpClient _client;

    public AuthTests()
    {
        _app = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Development");
            builder.ConfigureTestServices(services => services.AddScoped(_ => _database.CreateContext()));
        });
        _client = _app.CreateClient();
    }

    public void Dispose()
    {
        _app.Dispose();
        _database.Dispose();
    }

    private static object NewUser(string name) =>
        new { userName = name, email = $"{name}@example.com", password = Password };

    private async Task<(string Access, string Refresh)> RegisterAsync(string name = "eli")
    {
        var response = await _client.PostAsJsonAsync("/api/auth/token/register", NewUser(name));
        Assert.False(response.Headers.Contains("Set-Cookie"));
        return await ReadTokensAsync(response);
    }

    private static async Task<(string Access, string Refresh)> ReadTokensAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var json = await response.Content.ReadFromJsonAsync<JsonElement>();
        return (json.GetProperty("accessToken").GetString()!, json.GetProperty("refreshToken").GetString()!);
    }

    private async Task<HttpResponseMessage> GetAsync(string url, string? token)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        if (token is not null)
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return await _client.SendAsync(request);
    }

    private Task<HttpResponseMessage> RefreshAsync(string token) =>
        _client.PostAsJsonAsync("/api/auth/token/refresh", new { refreshToken = token });

    [Fact]
    public async Task Tokens_open_protected_endpoints_as_the_right_user()
    {
        await RegisterAsync("other");
        await RegisterAsync("eli");
        var login = await _client.PostAsJsonAsync("/api/auth/token",
            new { userNameOrEmail = "eli@example.com", password = Password });
        var (access, _) = await ReadTokensAsync(login);

        var me = await (await GetAsync("/api/auth/me", access)).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("eli", me.GetProperty("userName").GetString());
        Assert.Equal(HttpStatusCode.OK, (await GetAsync("/api/records", access)).StatusCode);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("not-a-token")]
    public async Task Missing_or_invalid_tokens_are_rejected(string? token)
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await GetAsync("/api/auth/me", token)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await GetAsync("/api/records", token)).StatusCode);
    }

    [Fact]
    public async Task Refreshing_issues_working_tokens()
    {
        var (_, refresh) = await RegisterAsync();
        var (access, _) = await ReadTokensAsync(await RefreshAsync(refresh));
        Assert.Equal(HttpStatusCode.OK, (await GetAsync("/api/auth/me", access)).StatusCode);
    }

    [Fact]
    public async Task Access_and_refresh_tokens_are_not_interchangeable()
    {
        var (access, refresh) = await RegisterAsync();
        Assert.Equal(HttpStatusCode.Unauthorized, (await RefreshAsync(access)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await GetAsync("/api/auth/me", refresh)).StatusCode);
    }

    [Fact]
    public async Task Changing_the_password_revokes_refresh_tokens()
    {
        var (_, refresh) = await RegisterAsync();
        using (var scope = _app.Services.CreateScope())
        {
            var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
            var user = (await users.FindByNameAsync("eli"))!;
            Assert.True((await users.ChangePasswordAsync(user, Password, "password2")).Succeeded);
        }

        Assert.Equal(HttpStatusCode.Unauthorized, (await RefreshAsync(refresh)).StatusCode);
    }

    [Fact]
    public async Task Repeated_wrong_passwords_lock_the_account()
    {
        await RegisterAsync();
        for (var i = 0; i < 5; i++)
        {
            var wrong = await _client.PostAsJsonAsync("/api/auth/token",
                new { userNameOrEmail = "eli", password = "wrong-password" });
            Assert.Equal(HttpStatusCode.Unauthorized, wrong.StatusCode);
        }

        var right = await _client.PostAsJsonAsync("/api/auth/token",
            new { userNameOrEmail = "eli", password = Password });
        Assert.Equal(HttpStatusCode.Unauthorized, right.StatusCode);
        Assert.Contains("locked", await right.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task The_website_still_signs_in_and_out_with_cookies()
    {
        var register = await _client.PostAsJsonAsync("/api/auth/register", NewUser("eli"));
        Assert.Equal(HttpStatusCode.OK, register.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await GetAsync("/api/records", null)).StatusCode);

        await _client.PostAsync("/api/auth/logout", null);
        Assert.Equal(HttpStatusCode.Unauthorized, (await GetAsync("/api/records", null)).StatusCode);

        var login = await _client.PostAsJsonAsync("/api/auth/login",
            new { userNameOrEmail = "eli", password = Password });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await GetAsync("/api/auth/me", null)).StatusCode);
    }
}
