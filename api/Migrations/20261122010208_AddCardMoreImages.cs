using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Flashcards.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddCardMoreImages : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "MoreImagePaths",
                table: "Cards",
                type: "TEXT",
                nullable: false,
                defaultValue: "[]");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "MoreImagePaths",
                table: "Cards");
        }
    }
}
