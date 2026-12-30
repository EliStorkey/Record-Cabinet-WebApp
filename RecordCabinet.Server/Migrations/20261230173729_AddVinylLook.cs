using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RecordCabinet.Server.Migrations
{
    /// <inheritdoc />
    public partial class AddVinylLook : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Look_Accent",
                table: "UserRecords",
                type: "nvarchar(7)",
                maxLength: 7,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Look_Color",
                table: "UserRecords",
                type: "nvarchar(7)",
                maxLength: 7,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Look_LabelColor",
                table: "UserRecords",
                type: "nvarchar(7)",
                maxLength: 7,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Look_Pattern",
                table: "UserRecords",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Look_Accent",
                table: "UserRecords");

            migrationBuilder.DropColumn(
                name: "Look_Color",
                table: "UserRecords");

            migrationBuilder.DropColumn(
                name: "Look_LabelColor",
                table: "UserRecords");

            migrationBuilder.DropColumn(
                name: "Look_Pattern",
                table: "UserRecords");
        }
    }
}
