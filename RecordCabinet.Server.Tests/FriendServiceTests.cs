using RecordCabinet.Server.Models;
using RecordCabinet.Server.Services;

namespace RecordCabinet.Server.Tests;

public class FriendServiceTests : IDisposable
{
    private readonly TestDatabase _database = new();

    public void Dispose() => _database.Dispose();

    [Theory]
    [InlineData(ShelfPrivacy.Public, null, true)]
    [InlineData(ShelfPrivacy.Public, FriendshipStatus.Pending, true)]
    [InlineData(ShelfPrivacy.Public, FriendshipStatus.Accepted, true)]
    [InlineData(ShelfPrivacy.FriendsOnly, null, false)]
    [InlineData(ShelfPrivacy.FriendsOnly, FriendshipStatus.Pending, false)]
    [InlineData(ShelfPrivacy.FriendsOnly, FriendshipStatus.Accepted, true)]
    [InlineData(ShelfPrivacy.Private, null, false)]
    [InlineData(ShelfPrivacy.Private, FriendshipStatus.Accepted, false)]
    public async Task Search_offers_a_shelf_exactly_when_it_can_be_opened(
        ShelfPrivacy privacy, FriendshipStatus? friendship, bool canView)
    {
        _database.AddUser("viewer");
        _database.AddUser("owner", privacy);
        using var db = _database.CreateContext();
        if (friendship is not null)
        {
            db.Friendships.Add(new Friendship
            {
                RequesterId = "viewer",
                AddresseeId = "owner",
                Status = friendship.Value
            });
            await db.SaveChangesAsync();
        }

        var service = new FriendService(db);
        var result = Assert.Single(await service.SearchUsersAsync("viewer", "owner"));
        Assert.Equal(canView, result.CanViewShelf);

        if (canView)
            Assert.Equal("owner", (await service.GetFriendShelfAsync("viewer", "owner")).UserName);
        else
            await Assert.ThrowsAsync<UnauthorizedAccessException>(
                () => service.GetFriendShelfAsync("viewer", "owner"));
    }
}
