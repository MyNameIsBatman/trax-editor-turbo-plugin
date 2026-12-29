using System;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Trax.Database.Migrations;

/// <inheritdoc />
public partial class _20261229141659_Init : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AlterDatabase()
            .Annotation("MySql:CharSet", "utf8mb4");

        migrationBuilder.CreateTable(
            name: "trax_burns",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("MySql:ValueGenerationStrategy", MySqlValueGenerationStrategy.IdentityColumn),
                PlayerId = table.Column<int>(type: "int", nullable: false),
                ProjectId = table.Column<int>(type: "int", nullable: false),
                SongId = table.Column<int>(type: "int", nullable: false),
                Name = table.Column<string>(type: "varchar(100)", maxLength: 100, nullable: false)
                    .Annotation("MySql:CharSet", "utf8mb4"),
                Track = table.Column<string>(type: "longtext", maxLength: 512, nullable: false)
                    .Annotation("MySql:CharSet", "utf8mb4"),
                BurnedAt = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                SilencedBy = table.Column<int>(type: "int", nullable: true),
                SilencedAt = table.Column<DateTime>(type: "datetime(6)", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_trax_burns", x => x.Id);
            })
            .Annotation("MySql:CharSet", "utf8mb4");

        migrationBuilder.CreateTable(
            name: "trax_projects",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("MySql:ValueGenerationStrategy", MySqlValueGenerationStrategy.IdentityColumn),
                PlayerId = table.Column<int>(type: "int", nullable: false),
                Name = table.Column<string>(type: "varchar(100)", maxLength: 100, nullable: false)
                    .Annotation("MySql:CharSet", "utf8mb4"),
                Slots = table.Column<string>(type: "varchar(255)", maxLength: 255, nullable: false)
                    .Annotation("MySql:CharSet", "utf8mb4"),
                Track = table.Column<string>(type: "longtext", maxLength: 512, nullable: false)
                    .Annotation("MySql:CharSet", "utf8mb4"),
                SongId = table.Column<int>(type: "int", nullable: true),
                Blocked = table.Column<bool>(type: "tinyint(1)", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_trax_projects", x => x.Id);
            })
            .Annotation("MySql:CharSet", "utf8mb4");

        migrationBuilder.CreateIndex(
            name: "IX_trax_burns_SongId",
            table: "trax_burns",
            column: "SongId");

        migrationBuilder.CreateIndex(
            name: "IX_trax_projects_PlayerId",
            table: "trax_projects",
            column: "PlayerId");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "trax_burns");

        migrationBuilder.DropTable(
            name: "trax_projects");
    }
}
