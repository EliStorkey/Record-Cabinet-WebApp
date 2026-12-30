namespace RecordCabinet.Server.Services;

/// <summary>Discogs could not be searched. The message is safe to show to users.</summary>
public class CatalogSearchUnavailableException(Exception innerException)
    : Exception("Discogs search is unavailable right now. Please try again shortly.", innerException);
