using RecordCabinet.Server.Data;
using RecordCabinet.Server.DTOs;
using RecordCabinet.Server.Models;
using RecordCabinet.Server.Services;

namespace RecordCabinet.Server.Tests;

public class ListeningTests : IDisposable
{
    private static readonly DateOnly Wednesday = new(2026, 12, 30);
    private readonly TestDatabase _database = new();

    public ListeningTests()
    {
        _database.AddUser("me");
        _database.AddUser("other");
    }

    public void Dispose() => _database.Dispose();

    private async Task<T> Run<T>(Func<ListeningService, Task<T>> action)
    {
        await using var db = _database.CreateContext();
        return await action(new ListeningService(db, new RecordService(db)));
    }

    private async Task<T> Records<T>(Func<RecordService, Task<T>> action)
    {
        await using var db = _database.CreateContext();
        return await action(new RecordService(db));
    }

    private Task<LogListenResultDto?> Log(
        string title, DateOnly on, ListenOutcome outcome = ListenOutcome.Keep, int? rating = null, string? notes = null) =>
        Run(s => s.LogAsync("me", new LogListenDto(
            on, null, new ListenAlbumDto(null, null, "Artist", title, 1990, null), rating, notes, outcome)));

    private async Task<int> Add(RecordStatus status, string title = "Title", string? notes = null) =>
        (await Records(s => s.CreateAsync("me",
            new CreateRecordDto(null, null, "Artist", title, null, "LP", null, status, null, notes)))).Id;

    [Fact]
    public async Task Goal_is_met_by_different_albums_in_a_monday_to_sunday_week()
    {
        await Log("A", new DateOnly(2026, 12, 27)); // The Sunday before
        await Log("A", new DateOnly(2026, 12, 28));
        await Log("A", Wednesday);
        var state = await Run(s => s.GetAsync("me", Wednesday));
        Assert.Equal((2, 1, 0), (state.WeeklyGoal, state.ThisWeek, state.Streak));

        state = (await Log("B", new DateOnly(2027, 1, 3)))!.Listening; // The Sunday after
        Assert.Equal((2, 1, 1), (state.ThisWeek, state.Streak, state.BestStreak));
        Assert.Equal(2, state.TotalAlbums);
        Assert.Equal([1, 2], state.Weeks.TakeLast(2).Select(w => w.Albums));
    }

    [Fact]
    public async Task Streak_survives_an_unfinished_week_but_not_a_missed_one()
    {
        foreach (var weeksAgo in new[] { 5, 4, 3, 1 })
        {
            await Log($"A{weeksAgo}", Wednesday.AddDays(-7 * weeksAgo));
            await Log($"B{weeksAgo}", Wednesday.AddDays(-7 * weeksAgo));
        }

        var state = await Run(s => s.GetAsync("me", Wednesday));
        Assert.Equal((0, 1, 3), (state.ThisWeek, state.Streak, state.BestStreak));

        state = await Run(s => s.GetAsync("me", Wednesday.AddDays(7)));
        Assert.Equal((0, 3), (state.Streak, state.BestStreak));
    }

    [Fact]
    public async Task Changing_the_goal_affects_this_week_and_never_earlier_ones()
    {
        await Run(s => s.SetGoalAsync("me", new UpdateListenGoalDto(Wednesday.AddDays(-7), 1)));
        await Log("A", Wednesday.AddDays(-7));
        await Log("B", Wednesday);

        var state = await Run(s => s.SetGoalAsync("me", new UpdateListenGoalDto(Wednesday, 3)));
        Assert.Equal((3, 1, 1), (state.WeeklyGoal, state.ThisWeek, state.Streak));

        await Run(s => s.SetGoalAsync("me", new UpdateListenGoalDto(Wednesday, 1)));
        state = await Run(s => s.GetAsync("me", Wednesday.AddDays(7)));
        Assert.Equal(2, state.Streak);
    }

    private Task<LogListenResultDto?> LogOn(DateOnly on, string title, bool heardBefore = false) =>
        Run(s => s.LogAsync("me", new LogListenDto(
            Wednesday, null, new ListenAlbumDto(null, null, "Artist", title, 1990, null), null, null,
            ListenOutcome.Keep, on, heardBefore)));

    [Fact]
    public async Task Albums_heard_before_are_logged_but_do_not_count_towards_the_goal()
    {
        await LogOn(Wednesday, "Old", heardBefore: true);
        var state = (await LogOn(Wednesday, "New"))!.Listening;

        Assert.Equal((1, 1), (state.ThisWeek, state.Weeks[^1].Albums));
        Assert.Equal([("New", false), ("Old", true)], state.Recent.Select(l => (l.Title, l.HeardBefore)));
    }

    [Fact]
    public async Task Past_days_can_be_filled_in_without_changing_that_weeks_goal()
    {
        await Run(s => s.SetGoalAsync("me", new UpdateListenGoalDto(Wednesday.AddDays(-7), 1)));
        await Log("A", Wednesday.AddDays(-7));
        await Run(s => s.SetGoalAsync("me", new UpdateListenGoalDto(Wednesday, 5)));

        var state = (await LogOn(Wednesday.AddDays(-8), "B"))!.Listening;
        Assert.Equal((0, 1), (state.ThisWeek, state.Streak));
        await Assert.ThrowsAsync<ArgumentException>(() => LogOn(Wednesday.AddDays(1), "C"));
    }

    [Fact]
    public async Task Calendar_has_only_my_listens_between_the_dates_latest_first()
    {
        foreach (var day in new[] { 0, 1, 2, 30, 31 })
            await LogOn(new DateOnly(2026, 11, 30).AddDays(day - (day == 31 ? 1 : 0)), $"Day {day}");

        var log = await Run(s => s.LogBetweenAsync("me", new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 30)));
        Assert.Equal(["Day 31", "Day 30", "Day 2", "Day 1"], log.Select(l => l.Title));
        Assert.Empty(await Run(s => s.LogBetweenAsync("other", new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 30))));
    }

    [Fact]
    public async Task Listening_notes_stay_off_an_owned_record()
    {
        var id = await Add(RecordStatus.Owned);
        var result = await Run(s => s.LogAsync("me",
            new LogListenDto(Wednesday, id, null, 4, "Rainy day", ListenOutcome.Keep, null, true)));

        Assert.Equal((null, 4), (result!.Record!.Notes, result.Record.Rating));
        Assert.Equal("Rainy day", Assert.Single(result.Listening.Recent).Notes);
    }

    [Fact]
    public async Task Interested_record_moves_to_the_wantlist_with_rating_and_notes()
    {
        var id = await Add(RecordStatus.Interested);
        var result = await Run(s => s.LogAsync("me",
            new LogListenDto(Wednesday, id, null, 5, " Lovely ", ListenOutcome.Wantlist)));

        Assert.Equal((RecordStatus.Wantlist, 5, "Lovely"), (result!.Record!.Status, result.Record.Rating, result.Record.Notes));
        var listen = Assert.Single(result.Listening.Recent);
        Assert.Equal(("Title", 5, "Lovely"), (listen.Title, listen.Rating, listen.Notes));
    }

    [Fact]
    public async Task Removing_an_interested_record_keeps_the_listen()
    {
        var id = await Add(RecordStatus.Interested);
        var result = await Run(s => s.LogAsync("me",
            new LogListenDto(Wednesday, id, null, 1, null, ListenOutcome.Remove)));

        Assert.Null(result!.Record);
        Assert.Empty(await Records(s => s.GetAllAsync("me")));
        Assert.Single((await Run(s => s.GetAsync("me", Wednesday))).Recent);
    }

    [Theory]
    [InlineData(ListenOutcome.Remove)]
    [InlineData(ListenOutcome.Wantlist)]
    public async Task Owned_record_is_never_moved_and_keeps_its_notes(ListenOutcome outcome)
    {
        var id = await Add(RecordStatus.Owned, notes: "First press");
        await Log("Title", Wednesday, outcome, 4, "New notes");

        var record = Assert.Single(await Records(s => s.GetAllAsync("me")));
        Assert.Equal((id, RecordStatus.Owned, "First press", 4), (record.Id, record.Status, record.Notes, record.Rating));
    }

    [Fact]
    public async Task Album_outside_the_cabinet_joins_the_wantlist_only_when_asked()
    {
        Assert.Null((await Log("A", Wednesday))!.Record);
        Assert.Equal(RecordStatus.Wantlist, (await Log("B", Wednesday, ListenOutcome.Wantlist))!.Record!.Status);
        Assert.Equal("B", Assert.Single(await Records(s => s.GetAllAsync("me"))).Title);
    }

    [Fact]
    public async Task Other_peoples_records_and_listens_are_out_of_reach()
    {
        var id = await Add(RecordStatus.Interested);
        var listen = (await Log("A", Wednesday))!.Listening.Recent[0].Id;

        Assert.Null(await Run(s => s.LogAsync("other",
            new LogListenDto(Wednesday, id, null, 1, null, ListenOutcome.Remove))));
        Assert.False(await Run(s => s.DeleteAsync("other", listen)));
        Assert.Empty((await Run(s => s.GetAsync("other", Wednesday))).Recent);
        Assert.True(await Run(s => s.DeleteAsync("me", listen)));
    }

    [Fact]
    public async Task Rating_survives_edits_that_do_not_mention_it()
    {
        var id = (await Records(s => s.CreateAsync("me", new CreateRecordDto(
            null, null, "Artist", "Title", null, "LP", null, RecordStatus.Wantlist, null, null, 4)))).Id;
        UpdateRecordDto Edit(int? rating) => new("Artist", "Title", null, "LP", null, RecordStatus.Wantlist, null, null, rating);

        Assert.Equal(4, (await Records(s => s.UpdateAsync("me", id, Edit(null))))!.Rating);
        Assert.Equal(2, (await Records(s => s.UpdateAsync("me", id, Edit(2))))!.Rating);
        Assert.Null((await Records(s => s.UpdateAsync("me", id, Edit(0))))!.Rating);
    }
}
