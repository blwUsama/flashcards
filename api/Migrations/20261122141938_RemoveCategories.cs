using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Flashcards.Api.Migrations
{
    /// <inheritdoc />
    public partial class RemoveCategories : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Last copy before categories go: anything made with categories since AddTags gets tags too
            // (only what's missing), and games played on a category keep its name as their tag filter.
            migrationBuilder.Sql("""
                INSERT INTO Tags (Name)
                SELECT c.Name FROM Categories c
                WHERE c.Id = (SELECT MIN(c2.Id) FROM Categories c2 WHERE c2.Name = c.Name COLLATE NOCASE)
                  AND NOT EXISTS (SELECT 1 FROM Tags t WHERE t.Name = c.Name COLLATE NOCASE);

                INSERT OR IGNORE INTO TagParents (TagId, ParentId)
                SELECT t.Id, p.Id
                FROM Categories c
                JOIN Categories pc ON pc.Id = c.ParentId
                JOIN Tags t ON t.Name = c.Name COLLATE NOCASE
                JOIN Tags p ON p.Name = pc.Name COLLATE NOCASE
                WHERE t.Id <> p.Id;

                INSERT OR IGNORE INTO CardTags (CardId, TagId, Position)
                SELECT cd.Id, t.Id, 0
                FROM Cards cd
                JOIN Categories c ON c.Id = cd.CategoryId
                JOIN Tags t ON t.Name = c.Name COLLATE NOCASE
                WHERE NOT EXISTS (SELECT 1 FROM CardTags ct WHERE ct.CardId = cd.Id);

                UPDATE Games SET Tags = json_array((SELECT c.Name FROM Categories c WHERE c.Id = Games.CategoryId))
                WHERE CategoryId IS NOT NULL AND Tags = '[]';

                -- Copied; clear every reference (also parent links) so Categories can be dropped (EF rebuilds Cards and
                -- Games without the column only at the end, after the DROP TABLE).
                UPDATE Cards SET CategoryId = NULL;
                UPDATE Games SET CategoryId = NULL;
                UPDATE Categories SET ParentId = NULL;
                """);

            migrationBuilder.DropForeignKey(
                name: "FK_Cards_Categories_CategoryId",
                table: "Cards");

            migrationBuilder.DropForeignKey(
                name: "FK_Games_Categories_CategoryId",
                table: "Games");

            migrationBuilder.DropIndex(
                name: "IX_Games_CategoryId",
                table: "Games");

            migrationBuilder.DropIndex(
                name: "IX_Cards_CategoryId",
                table: "Cards");

            migrationBuilder.DropColumn(
                name: "CategoryId",
                table: "Games");

            migrationBuilder.DropColumn(
                name: "CategoryId",
                table: "Cards");

            migrationBuilder.DropTable(
                name: "Categories");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "CategoryId",
                table: "Games",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "CategoryId",
                table: "Cards",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "Categories",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    ParentId = table.Column<int>(type: "INTEGER", nullable: true),
                    Name = table.Column<string>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Categories", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Categories_Categories_ParentId",
                        column: x => x.ParentId,
                        principalTable: "Categories",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Games_CategoryId",
                table: "Games",
                column: "CategoryId");

            migrationBuilder.CreateIndex(
                name: "IX_Cards_CategoryId",
                table: "Cards",
                column: "CategoryId");

            migrationBuilder.CreateIndex(
                name: "IX_Categories_ParentId_Name",
                table: "Categories",
                columns: new[] { "ParentId", "Name" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_Cards_Categories_CategoryId",
                table: "Cards",
                column: "CategoryId",
                principalTable: "Categories",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Games_Categories_CategoryId",
                table: "Games",
                column: "CategoryId",
                principalTable: "Categories",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }
    }
}
