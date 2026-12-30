using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RecordCabinet.Server.Migrations
{
    /// <inheritdoc />
    public partial class AddVinylShape : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Look_Shape",
                table: "UserRecords",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Look_Shape",
                table: "UserRecords");
        }
    }
}
