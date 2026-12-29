using Turbo.Primitives.Plugins.Messages;

namespace Trax;

// What the editor and the server say to each other (turbo-cloud docs/plugin-messages.md); the client
// reads the same fields in client/src/messages.ts.

/// <summary>A cartridge the editor can draw; the player composes with the ones they own.</summary>
public sealed record TraxPack(int Id, string Name, bool Owned);

public sealed record TraxProject(
    int Id,
    string Name,
    int[] Slots,
    string Track,
    int LengthSeconds,
    bool Blocked
);

/// <summary>A part of a price, in the currency of this name in the hotel.</summary>
public sealed record TraxCost(string Currency, int Amount);

[PluginMessage("trax.open")]
public sealed record OpenMessage(int ItemId) : IPluginMessage;

/// <summary>The project of id 0 is a new one; slot 0 is empty.</summary>
[PluginMessage("trax.save")]
public sealed record SaveMessage(int ItemId, int ProjectId, string Name, int[] Slots, string Track)
    : IPluginMessage;

[PluginMessage("trax.delete")]
public sealed record DeleteMessage(int ItemId, int ProjectId) : IPluginMessage;

/// <summary><paramref name="Price"/> is what the player agreed to pay.</summary>
[PluginMessage("trax.burn")]
public sealed record BurnMessage(int ItemId, int ProjectId, TraxCost[] Price)
    : IPluginMessage;

/// <summary>The player used their machine: the client asks to open its editor.</summary>
[PluginMessage("trax.used")]
public sealed record UsedMessage(int ItemId) : IPluginMessage;

/// <summary>The editor of a machine was shown or closed: the machine looks on meanwhile, to its player alone.</summary>
[PluginMessage("trax.editing")]
public sealed record EditingMessage(int ItemId, bool IsOpen) : IPluginMessage;

[PluginMessage("trax.opened")]
public sealed record OpenedMessage(
    int ItemId,
    TraxPack[] Packs,
    int Volume,
    int MaxCells,
    TraxCost[] Price,
    TraxProject[] Projects
) : IPluginMessage;

/// <summary>The player's projects after a change; <paramref name="SavedId"/> is 0 after a delete.</summary>
[PluginMessage("trax.projects")]
public sealed record ProjectsMessage(int SavedId, TraxProject[] Projects) : IPluginMessage;

[PluginMessage("trax.burned")]
public sealed record BurnedMessage(int ProjectId, string Name) : IPluginMessage;

/// <summary>Nothing was burned or charged: the price is no longer the one agreed to, but this.</summary>
[PluginMessage("trax.repriced")]
public sealed record RepricedMessage(TraxCost[] Price) : IPluginMessage;

/// <summary>
/// Why nothing was done: a <see cref="Refusals"/> code, with the numbers of missing cartridges or the
/// name of the currency the player is short of.
/// </summary>
[PluginMessage("trax.refused")]
public sealed record RefusedMessage(string Reason, string Detail = "") : IPluginMessage;

public static class Refusals
{
    public const string NOT_YOUR_MACHINE = "not_your_machine";
    public const string BAD_NAME = "bad_name";
    public const string BAD_TRACK = "bad_track";
    public const string TOO_MANY_PROJECTS = "too_many_projects";
    public const string NOT_FOUND = "not_found";
    public const string BLOCKED = "blocked";
    public const string MISSING_PACKS = "missing_packs";
    public const string NOT_ENOUGH = "not_enough";
    public const string BUSY = "busy";
    public const string FAILED = "failed";
}
