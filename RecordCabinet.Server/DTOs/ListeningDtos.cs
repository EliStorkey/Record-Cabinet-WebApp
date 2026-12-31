using System.ComponentModel.DataAnnotations;

namespace RecordCabinet.Server.DTOs;

public record ListeningDto(
    int WeeklyGoal,
    int ThisWeek,
    int Streak,
    int BestStreak,
    int TotalAlbums,
    List<ListeningWeekDto> Weeks,
    List<ListenDto> Recent
);

/// <param name="StartsOn">The Monday the week starts on.</param>
public record ListeningWeekDto(DateOnly StartsOn, int Albums, bool GoalMet);

public record ListenDto(
    int Id,
    string ArtistName,
    string Title,
    string? CoverImageUrl,
    DateOnly ListenedOn,
    bool HeardBefore,
    int? Rating,
    string? Notes
);

public enum ListenOutcome
{
    /// <summary>Leave the album on whichever list it is on.</summary>
    Keep,
    Wantlist,

    /// <summary>Take it off the interested list.</summary>
    Remove
}

/// <param name="Today">The date where the user is.</param>
/// <param name="RecordId">A record in the cabinet. Otherwise Album is needed.</param>
/// <param name="ListenedOn">Today when left out.</param>
/// <param name="HeardBefore">True keeps it from counting towards the weekly goal.</param>
public record LogListenDto(
    DateOnly Today,
    int? RecordId,
    ListenAlbumDto? Album,
    [Range(1, 5)] int? Rating,
    [MaxLength(1000)] string? Notes,
    [EnumDataType(typeof(ListenOutcome))] ListenOutcome Outcome,
    DateOnly? ListenedOn = null,
    bool HeardBefore = false
);

public record ListenAlbumDto(
    int? CatalogAlbumId,
    int? DiscogsMasterId,
    [Required, MaxLength(200)] string ArtistName,
    [Required, MaxLength(250)] string Title,
    [Range(1900, 2100)] int? ReleaseYear,
    [MaxLength(500)] string? CoverImageUrl
);

/// <param name="Record">The record as it is now, or null if it is not in the cabinet.</param>
public record LogListenResultDto(ListeningDto Listening, RecordResponseDto? Record);

public record UpdateListenGoalDto(DateOnly Today, [Range(1, 7)] int WeeklyGoal);
