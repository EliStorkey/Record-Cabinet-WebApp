using System.ComponentModel.DataAnnotations;
using RecordCabinet.Server.Models;

namespace RecordCabinet.Server.DTOs;

public record RecordResponseDto(
    int Id,
    int CatalogAlbumId,
    int ArtistId,
    string ArtistName,
    string Title,
    int? ReleaseYear,
    string Format,
    string? Pressing,
    RecordStatus Status,
    string? CoverImageUrl,
    string? DefaultCoverUrl,
    string? Notes,
    DateTime DateAdded,
    VinylLookDto? Look,
    int? Rating
);

public record VinylLookDto(
    [EnumDataType(typeof(VinylPattern))] VinylPattern Pattern,
    [Required, RegularExpression(VinylLookDto.HexColor)] string Color,
    [Required, RegularExpression(VinylLookDto.HexColor)] string Accent,
    [RegularExpression(VinylLookDto.HexColor)] string? LabelColor,
    [EnumDataType(typeof(VinylShape))] VinylShape Shape = VinylShape.Round
)
{
    public const string HexColor = "^#[0-9a-fA-F]{6}$";
}

/// <summary>Saved on its own, so editing a record's details never changes its look.</summary>
public record UpdateLookDto(VinylLookDto? Look);

public record CreateRecordDto(
    int? CatalogAlbumId,
    int? DiscogsMasterId,
    [Required, MaxLength(200)] string ArtistName,
    [Required, MaxLength(250)] string Title,
    [Range(1900, 2100)] int? ReleaseYear,
    [Required, MaxLength(50)] string Format,
    [MaxLength(150)] string? Pressing,
    RecordStatus Status,
    [MaxLength(500)] string? CoverImageUrl,
    [MaxLength(1000)] string? Notes,
    [Range(1, 5)] int? Rating = null
);

/// <param name="Rating">Null leaves the rating as it is, and 0 removes it.</param>
public record UpdateRecordDto(
    [Required, MaxLength(200)] string ArtistName,
    [Required, MaxLength(250)] string Title,
    [Range(1900, 2100)] int? ReleaseYear,
    [Required, MaxLength(50)] string Format,
    [MaxLength(150)] string? Pressing,
    RecordStatus Status,
    [MaxLength(500)] string? CoverImageUrl,
    [MaxLength(1000)] string? Notes,
    [Range(0, 5)] int? Rating = null
);

public record AcquireRecordDto(
    [MaxLength(150)] string? Pressing,
    [MaxLength(1000)] string? Notes
);

public record CollectionStatsDto(
    int TotalOwned,
    int TotalWantlist,
    int TotalInterested,
    int TotalArtists,
    Dictionary<string, int> ByFormat
);

public record CatalogSearchResultDto(
    int? CatalogAlbumId,
    int? DiscogsMasterId,
    string ArtistName,
    string Title,
    int? ReleaseYear,
    string? DefaultCoverUrl,
    string Source
);