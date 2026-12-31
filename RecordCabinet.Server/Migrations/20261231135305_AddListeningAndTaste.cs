using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RecordCabinet.Server.Migrations
{
    /// <inheritdoc />
    public partial class AddListeningAndTaste : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Rating",
                table: "UserRecords",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Genres",
                table: "CatalogAlbums",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Styles",
                table: "CatalogAlbums",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "WeeklyListenGoal",
                table: "AspNetUsers",
                type: "int",
                nullable: false,
                defaultValue: 2);

            migrationBuilder.CreateTable(
                name: "AlbumSkips",
                columns: table => new
                {
                    UserId = table.Column<string>(type: "nvarchar(450)", maxLength: 450, nullable: false),
                    DiscogsMasterId = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AlbumSkips", x => new { x.UserId, x.DiscogsMasterId });
                    table.ForeignKey(
                        name: "FK_AlbumSkips_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Listens",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<string>(type: "nvarchar(450)", maxLength: 450, nullable: false),
                    CatalogAlbumId = table.Column<int>(type: "int", nullable: false),
                    ListenedOn = table.Column<DateOnly>(type: "date", nullable: false),
                    WeeklyGoal = table.Column<int>(type: "int", nullable: false),
                    Rating = table.Column<int>(type: "int", nullable: true),
                    Notes = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Listens", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Listens_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_Listens_CatalogAlbums_CatalogAlbumId",
                        column: x => x.CatalogAlbumId,
                        principalTable: "CatalogAlbums",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Listens_CatalogAlbumId",
                table: "Listens",
                column: "CatalogAlbumId");

            migrationBuilder.CreateIndex(
                name: "IX_Listens_UserId_ListenedOn",
                table: "Listens",
                columns: new[] { "UserId", "ListenedOn" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AlbumSkips");

            migrationBuilder.DropTable(
                name: "Listens");

            migrationBuilder.DropColumn(
                name: "Rating",
                table: "UserRecords");

            migrationBuilder.DropColumn(
                name: "Genres",
                table: "CatalogAlbums");

            migrationBuilder.DropColumn(
                name: "Styles",
                table: "CatalogAlbums");

            migrationBuilder.DropColumn(
                name: "WeeklyListenGoal",
                table: "AspNetUsers");
        }
    }
}
