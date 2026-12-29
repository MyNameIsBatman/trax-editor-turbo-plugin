using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;
using Turbo.Database.Context;

namespace Trax;

/// <summary>The plugin's tables, named with its manifest's TablePrefix.</summary>
public sealed class TraxDb : PluginDbContextBase<TraxDb>
{
    public DbSet<TraxProjectRow> Projects => Set<TraxProjectRow>();

    public DbSet<TraxBurnRow> Burns => Set<TraxBurnRow>();
}

/// <summary>A song a player keeps in the editor.</summary>
[Table("projects")]
[Index(nameof(PlayerId))]
public sealed class TraxProjectRow
{
    public const int NAME_MAX_LENGTH = 100;

    public int Id { get; set; }

    public int PlayerId { get; set; }

    [MaxLength(NAME_MAX_LENGTH)]
    public required string Name { get; set; }

    /// <summary>The cartridge in each slot, 0 for none: <c>1,0,12,0</c>.</summary>
    [MaxLength(255)]
    public required string Slots { get; set; }

    [Column(TypeName = "longtext")]
    public required string Track { get; set; }

    /// <summary>The hotel song it was last burned as; null before the first disk.</summary>
    public int? SongId { get; set; }

    /// <summary>Whether staff silenced a song burned from it: it makes no disks meanwhile.</summary>
    public bool Blocked { get; set; }
}

/// <summary>A disk burned: what staff moderate. Keeps the song's name and track while silenced.</summary>
[Table("burns")]
[Index(nameof(SongId))]
public sealed class TraxBurnRow
{
    public int Id { get; set; }

    public int PlayerId { get; set; }

    /// <summary>0 for a song staff burned in the panel, which has no project.</summary>
    public int ProjectId { get; set; }

    public int SongId { get; set; }

    [MaxLength(TraxProjectRow.NAME_MAX_LENGTH)]
    public required string Name { get; set; }

    [Column(TypeName = "longtext")]
    public required string Track { get; set; }

    public DateTime BurnedAt { get; set; }

    /// <summary>The staff member who silenced the song.</summary>
    public int? SilencedBy { get; set; }

    public DateTime? SilencedAt { get; set; }
}
