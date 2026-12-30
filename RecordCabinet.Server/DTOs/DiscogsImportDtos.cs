using System.ComponentModel.DataAnnotations;

namespace RecordCabinet.Server.DTOs;

public record DiscogsConnectionStatusDto(
    bool Connected,
    string? DiscogsUserName
);

public record StartMobileDiscogsDto(
    [Required, MaxLength(300)] string ReturnUrl
);

public record DiscogsAuthorizeDto(string AuthorizeUrl);

public record CompleteMobileDiscogsDto(
    [Required] string OauthToken,
    [Required] string OauthVerifier
);

public record DiscogsImportRequestDto(
    bool ImportCollection = true,
    bool ImportWantlist = true
);

public record DiscogsImportResultDto(
    int ImportedOwned,
    int ImportedWantlist,
    int SkippedDuplicates,
    int NewCatalogAlbums
);