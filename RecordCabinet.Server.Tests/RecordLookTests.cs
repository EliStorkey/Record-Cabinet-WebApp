using Microsoft.EntityFrameworkCore;
using RecordCabinet.Server.DTOs;
using RecordCabinet.Server.Models;
using RecordCabinet.Server.Services;

namespace RecordCabinet.Server.Tests;

public class RecordLookTests : IDisposable
{
    private static readonly VinylLookDto Splatter = new(VinylPattern.Splatter, "#112233", "#FFaa00", null);
    private readonly TestDatabase _database = new();

    public RecordLookTests()
    {
        _database.AddUser("owner");
        _database.AddUser("other");
    }

    public void Dispose() => _database.Dispose();

    // A new context each time, so only what reached the database is seen
    private async Task<T> Run<T>(Func<RecordService, Task<T>> action)
    {
        await using var db = _database.CreateContext();
        return await action(new RecordService(db));
    }

    private async Task<int> AddRecord() => (await Run(s => s.CreateAsync("owner",
        new CreateRecordDto(null, null, "Artist", "Title", null, "LP", null, RecordStatus.Wantlist, null, null)))).Id;

    [Fact]
    public async Task Look_is_saved_replaced_and_removed()
    {
        var id = await AddRecord();
        Assert.Null((await Run(s => s.GetByIdAsync("owner", id)))!.Look);

        await Run(s => s.UpdateLookAsync("owner", id, Splatter));
        Assert.Equal(Splatter, Assert.Single(await Run(s => s.GetAllAsync("owner"))).Look);

        var liquid = new VinylLookDto(VinylPattern.Liquid, "#ffffff", "#0000ff", "#ff0000", VinylShape.Heart);
        await Run(s => s.UpdateLookAsync("owner", id, liquid));
        Assert.Equal(liquid, (await Run(s => s.GetByIdAsync("owner", id)))!.Look);

        await Run(s => s.UpdateLookAsync("owner", id, null));
        Assert.Null((await Run(s => s.GetByIdAsync("owner", id)))!.Look);
    }

    [Fact]
    public async Task Look_saved_before_shapes_existed_is_round()
    {
        var id = await AddRecord();
        await Run(s => s.UpdateLookAsync("owner", id, Splatter with { Shape = VinylShape.Heart }));
        await using (var db = _database.CreateContext())
            await db.Database.ExecuteSqlAsync($"UPDATE UserRecords SET Look_Shape = NULL");

        Assert.Equal(Splatter, (await Run(s => s.GetByIdAsync("owner", id)))!.Look);
    }

    [Fact]
    public async Task Editing_or_acquiring_the_record_keeps_its_look()
    {
        var id = await AddRecord();
        await Run(s => s.UpdateLookAsync("owner", id, Splatter));

        await Run(s => s.UpdateAsync("owner", id,
            new UpdateRecordDto("Artist", "New title", null, "EP", null, RecordStatus.Wantlist, null, "Notes")));
        await Run(s => s.MarkAsOwnedAsync("owner", id, new AcquireRecordDto(null, null)));

        Assert.Equal(Splatter, (await Run(s => s.GetByIdAsync("owner", id)))!.Look);
    }

    [Fact]
    public async Task Only_the_owner_can_change_the_look()
    {
        var id = await AddRecord();

        Assert.Null(await Run(s => s.UpdateLookAsync("other", id, Splatter)));
        Assert.Null((await Run(s => s.GetByIdAsync("owner", id)))!.Look);
    }
}
