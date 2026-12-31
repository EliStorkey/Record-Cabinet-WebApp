namespace RecordCabinet.Server.DTOs;

/// <param name="Albums">How many albums the profile is based on.</param>
/// <param name="Pending">Albums whose genres have not been looked up yet. Ask again to continue.</param>
public record TasteDto(
    int Albums,
    int Pending,
    List<TasteShareDto> Genres,
    List<TasteShareDto> Styles,
    List<TasteShareDto> Decades,
    List<TasteMatchDto> Matches
);

/// <param name="Share">From 0 to 1.</param>
public record TasteShareDto(string Name, double Share);

/// <param name="Match">From 0 to 100.</param>
public record TasteMatchDto(
    string UserName,
    string DisplayName,
    int Match,
    int SharedAlbums,
    List<string> SharedStyles
);

/// <param name="Reason">Why it was suggested, such as "Because you own Geogaddi".</param>
public record SuggestionDto(CatalogSearchResultDto Album, List<string> Styles, string Reason, CriticScoreDto? Critics);

/// <param name="Score">Out of 100.</param>
/// <param name="Reviews">How many reviews it is the average of, or null for Metacritic's own score.</param>
public record CriticScoreDto(int Score, int? Reviews);
