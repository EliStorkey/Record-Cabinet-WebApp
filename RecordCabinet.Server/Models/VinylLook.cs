using System.ComponentModel.DataAnnotations;

namespace RecordCabinet.Server.Models;

public enum VinylPattern
{
    Solid,
    Liquid,
    Splatter,
    Glitter,
    Swirl,
    Zoetrope
}

public enum VinylShape
{
    Round,
    Heart
}

/// <summary>How the owner has chosen to draw their record. Colours are "#rrggbb".</summary>
public class VinylLook
{
    public VinylPattern Pattern { get; set; }

    /// <summary>Null on looks saved before there was a choice of shape, which are round.</summary>
    public VinylShape? Shape { get; set; }

    [Required, MaxLength(7)]
    public string Color { get; set; } = string.Empty;

    /// <summary>The liquid, splatter, glitter or other second colour.</summary>
    [Required, MaxLength(7)]
    public string Accent { get; set; } = string.Empty;

    /// <summary>Null shows the cover art in the middle.</summary>
    [MaxLength(7)]
    public string? LabelColor { get; set; }
}
