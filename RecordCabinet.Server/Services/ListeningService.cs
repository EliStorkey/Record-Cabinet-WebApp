using Microsoft.EntityFrameworkCore;
using RecordCabinet.Server.Data;
using RecordCabinet.Server.DTOs;
using RecordCabinet.Server.Models;

namespace RecordCabinet.Server.Services;

public class ListeningService(AppDbContext db, IRecordService records) : IListeningService
{
    private const int WeeksShown = 8;
    private const int RecentShown = 50;

    public async Task<ListeningDto> GetAsync(string userId, DateOnly today)
    {
        var goal = await db.Users.Where(u => u.Id == userId).Select(u => u.WeeklyListenGoal).SingleAsync();
        var listens = await db.Listens
            .AsNoTracking()
            .Where(l => l.UserId == userId)
            .Select(l => new { l.ListenedOn, l.CatalogAlbumId, l.WeeklyGoal, l.HeardBefore })
            .ToListAsync();

        var thisWeek = WeekOf(today);
        // Hearing the same album again that week does not count twice
        var weeks = listens
            .Where(l => !l.HeardBefore)
            .GroupBy(l => WeekOf(l.ListenedOn))
            .ToDictionary(
                g => g.Key,
                g => (Albums: g.Select(l => l.CatalogAlbumId).Distinct().Count(), Goal: g.Max(l => l.WeeklyGoal)));

        int AlbumsIn(DateOnly week) => weeks.TryGetValue(week, out var found) ? found.Albums : 0;
        bool Met(DateOnly week) => week == thisWeek
            ? AlbumsIn(week) >= goal
            : weeks.TryGetValue(week, out var found) && found.Albums >= found.Goal;

        // An unfinished week does not break the streak until it is over
        var streak = Met(thisWeek) ? 1 : 0;
        for (var week = thisWeek.AddDays(-7); Met(week); week = week.AddDays(-7))
            streak++;

        var best = streak;
        var run = 0;
        DateOnly? previous = null;
        foreach (var week in weeks.Keys.Where(Met).Order())
        {
            run = previous?.AddDays(7) == week ? run + 1 : 1;
            best = Math.Max(best, run);
            previous = week;
        }

        var recent = await Entries(db.Listens.Where(l => l.UserId == userId)).Take(RecentShown).ToListAsync();

        return new ListeningDto(
            goal,
            AlbumsIn(thisWeek),
            streak,
            best,
            listens.Select(l => l.CatalogAlbumId).Distinct().Count(),
            Enumerable.Range(1 - WeeksShown, WeeksShown)
                .Select(n => thisWeek.AddDays(n * 7))
                .Select(week => new ListeningWeekDto(week, AlbumsIn(week), Met(week)))
                .ToList(),
            recent);
    }

    public Task<List<ListenDto>> LogBetweenAsync(string userId, DateOnly from, DateOnly to) =>
        Entries(db.Listens.Where(l => l.UserId == userId && l.ListenedOn >= from && l.ListenedOn <= to)).ToListAsync();

    private static IQueryable<ListenDto> Entries(IQueryable<Listen> listens) => listens
        .AsNoTracking()
        .OrderByDescending(l => l.ListenedOn)
        .ThenByDescending(l => l.Id)
        .Select(l => new ListenDto(
            l.Id,
            l.CatalogAlbum.Artist.Name,
            l.CatalogAlbum.Title,
            l.CatalogAlbum.DefaultCoverUrl,
            l.ListenedOn,
            l.HeardBefore,
            l.Rating,
            l.Notes));

    public async Task<LogListenResultDto?> LogAsync(string userId, LogListenDto dto)
    {
        var listenedOn = dto.ListenedOn ?? dto.Today;
        if (listenedOn > dto.Today)
            throw new ArgumentException("Choose a day that isn't in the future.");

        var notes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim();
        var mine = db.UserRecords
            .Include(r => r.CatalogAlbum)
                .ThenInclude(a => a.Artist)
            .Where(r => r.UserId == userId);

        UserRecord? record;
        CatalogAlbum album;
        if (dto.RecordId is not null)
        {
            record = await mine.FirstOrDefaultAsync(r => r.Id == dto.RecordId);
            if (record is null)
                return null;
            album = record.CatalogAlbum;
        }
        else
        {
            var chosen = dto.Album ?? throw new ArgumentException("Choose the album you listened to.");
            album = await records.ResolveOrCreateCatalogAlbumAsync(
                chosen.CatalogAlbumId,
                chosen.DiscogsMasterId,
                chosen.ArtistName,
                chosen.Title,
                chosen.ReleaseYear,
                RecordService.ValidateHttpsUrl(chosen.CoverImageUrl));
            record = await mine
                .Where(r => r.CatalogAlbumId == album.Id)
                .OrderBy(r => r.Status)
                .FirstOrDefaultAsync();
        }

        if (record is null && dto.Outcome == ListenOutcome.Wantlist)
        {
            record = new UserRecord
            {
                UserId = userId,
                CatalogAlbum = album,
                Status = RecordStatus.Wantlist
            };
            db.UserRecords.Add(record);
        }

        if (record is not null)
        {
            // An owned record's notes are about the pressing. Others are only replaced when the user picked that record.
            if (record.Status != RecordStatus.Owned && (dto.RecordId is not null || record.Notes is null))
                record.Notes = notes ?? record.Notes;
            record.Rating = dto.Rating ?? record.Rating;

            if (record.Status == RecordStatus.Interested)
            {
                if (dto.Outcome == ListenOutcome.Wantlist)
                    record.Status = RecordStatus.Wantlist;
                else if (dto.Outcome == ListenOutcome.Remove)
                {
                    db.UserRecords.Remove(record);
                    record = null;
                }
            }
        }

        // Filling in an earlier week must not change what its goal was
        var week = WeekOf(listenedOn);
        var goal = await db.Listens
                .Where(l => l.UserId == userId && !l.HeardBefore && l.ListenedOn >= week && l.ListenedOn < week.AddDays(7))
                .MaxAsync(l => (int?)l.WeeklyGoal)
            ?? await db.Users.Where(u => u.Id == userId).Select(u => u.WeeklyListenGoal).SingleAsync();
        db.Listens.Add(new Listen
        {
            UserId = userId,
            CatalogAlbum = album,
            ListenedOn = listenedOn,
            HeardBefore = dto.HeardBefore,
            WeeklyGoal = goal,
            Rating = dto.Rating,
            Notes = notes
        });
        await db.SaveChangesAsync();

        return new LogListenResultDto(
            await GetAsync(userId, dto.Today),
            record is null ? null : RecordService.ToDto(record));
    }

    public async Task<ListeningDto> SetGoalAsync(string userId, UpdateListenGoalDto dto)
    {
        var user = await db.Users.SingleAsync(u => u.Id == userId);
        user.WeeklyListenGoal = dto.WeeklyGoal;

        var week = WeekOf(dto.Today);
        foreach (var listen in await db.Listens.Where(l => l.UserId == userId && l.ListenedOn >= week).ToListAsync())
            listen.WeeklyGoal = dto.WeeklyGoal;

        await db.SaveChangesAsync();
        return await GetAsync(userId, dto.Today);
    }

    public async Task<bool> DeleteAsync(string userId, int id) =>
        await db.Listens.Where(l => l.UserId == userId && l.Id == id).ExecuteDeleteAsync() > 0;

    /// <summary>The Monday of the week a date is in.</summary>
    private static DateOnly WeekOf(DateOnly date) => date.AddDays(-(((int)date.DayOfWeek + 6) % 7));
}
