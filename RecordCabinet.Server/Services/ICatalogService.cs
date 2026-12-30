using RecordCabinet.Server.DTOs;

namespace RecordCabinet.Server.Services;

public interface ICatalogService
{
    Task<List<CatalogSearchResultDto>> SearchAsync(
        string query,
        bool includeExternal = false,
        CancellationToken ct = default);

    /// <summary>Finds the albums sold under a barcode, one entry per album.</summary>
    Task<List<CatalogSearchResultDto>> SearchBarcodeAsync(string barcode, CancellationToken ct = default);
}