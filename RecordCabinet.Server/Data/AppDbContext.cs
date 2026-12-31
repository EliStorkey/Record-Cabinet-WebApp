using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using RecordCabinet.Server.Models;

namespace RecordCabinet.Server.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options)
    : IdentityDbContext<ApplicationUser>(options)
{
    public DbSet<Artist> Artists => Set<Artist>();
    public DbSet<CatalogAlbum> CatalogAlbums => Set<CatalogAlbum>();
    public DbSet<UserRecord> UserRecords => Set<UserRecord>();
    public DbSet<Listen> Listens => Set<Listen>();
    public DbSet<AlbumSkip> AlbumSkips => Set<AlbumSkip>();
    public DbSet<Friendship> Friendships => Set<Friendship>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<ApplicationUser>()
            .Property(u => u.WeeklyListenGoal)
            .HasDefaultValue(2);

        modelBuilder.Entity<Listen>(entity =>
        {
            entity.HasIndex(l => new { l.UserId, l.ListenedOn });

            entity.HasOne(l => l.User)
                  .WithMany()
                  .HasForeignKey(l => l.UserId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(l => l.CatalogAlbum)
                  .WithMany()
                  .HasForeignKey(l => l.CatalogAlbumId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<AlbumSkip>(entity =>
        {
            entity.HasKey(s => new { s.UserId, s.DiscogsMasterId });

            entity.HasOne<ApplicationUser>()
                  .WithMany()
                  .HasForeignKey(s => s.UserId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Artist>(entity =>
        {
            entity.HasIndex(a => a.Name).IsUnique();
        });

        modelBuilder.Entity<CatalogAlbum>(entity =>
        {
            entity.HasIndex(a => a.DiscogsMasterId)
                  .IsUnique()
                  .HasFilter("[DiscogsMasterId] IS NOT NULL");

            entity.HasIndex(a => new { a.ArtistId, a.Title });

            entity.HasOne(a => a.Artist)
                  .WithMany(ar => ar.CatalogAlbums)
                  .HasForeignKey(a => a.ArtistId)
                  .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<UserRecord>(entity =>
        {
            entity.HasIndex(r => new { r.UserId, r.Status });

            entity.OwnsOne(r => r.Look, look =>
            {
                look.Property(l => l.Pattern).HasConversion<string>().HasMaxLength(20);
                look.Property(l => l.Shape).HasConversion<string>().HasMaxLength(20);
            });

            entity.HasOne(r => r.User)
                  .WithMany(u => u.UserRecords)
                  .HasForeignKey(r => r.UserId)
                  .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(r => r.CatalogAlbum)
                  .WithMany(a => a.UserRecords)
                  .HasForeignKey(r => r.CatalogAlbumId)
                  .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Friendship>(entity =>
        {
            entity.HasKey(f => new { f.RequesterId, f.AddresseeId });

            entity.HasOne(f => f.Requester)
                  .WithMany(u => u.SentFriendRequests)
                  .HasForeignKey(f => f.RequesterId)
                  .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(f => f.Addressee)
                  .WithMany(u => u.ReceivedFriendRequests)
                  .HasForeignKey(f => f.AddresseeId)
                  .OnDelete(DeleteBehavior.Restrict);
        });
    }
}