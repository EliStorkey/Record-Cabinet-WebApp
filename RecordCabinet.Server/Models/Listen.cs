using System.ComponentModel.DataAnnotations;

namespace RecordCabinet.Server.Models;

/// <summary>An album the user listened to. Kept even if the record later leaves the cabinet.</summary>
public class Listen
{
    public int Id { get; set; }

    [Required, MaxLength(450)]
    public string UserId { get; set; } = string.Empty;
    public ApplicationUser User { get; set; } = null!;

    public int CatalogAlbumId { get; set; }
    public CatalogAlbum CatalogAlbum { get; set; } = null!;

    /// <summary>The date where the user was.</summary>
    public DateOnly ListenedOn { get; set; }

    /// <summary>Not a new album, so it does not count towards the weekly goal.</summary>
    public bool HeardBefore { get; set; }

    /// <summary>The goal that week, so changing it later never rewrites an old streak.</summary>
    public int WeeklyGoal { get; set; }

    /// <summary>One to five stars.</summary>
    public int? Rating { get; set; }

    [MaxLength(1000)]
    public string? Notes { get; set; }
}
