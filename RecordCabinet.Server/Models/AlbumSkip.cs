using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace RecordCabinet.Server.Models;

/// <summary>A suggestion the user turned down, so it is not offered again.</summary>
public class AlbumSkip
{
    [Required, MaxLength(450)]
    public string UserId { get; set; } = string.Empty;

    [DatabaseGenerated(DatabaseGeneratedOption.None)]
    public int DiscogsMasterId { get; set; }
}
