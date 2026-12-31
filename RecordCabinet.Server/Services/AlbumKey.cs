namespace RecordCabinet.Server.Services;

/// <summary>Compares albums by name, for when they have no Discogs number in common.</summary>
public static class AlbumKey
{
    public static string Clean(string name) => name.Trim().TrimEnd('*').ToLowerInvariant();

    public static string For(string artistName, string title) => $"{Clean(artistName)}|{Clean(title)}";
}
