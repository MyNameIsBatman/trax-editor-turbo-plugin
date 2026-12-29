using System;
using System.Collections.Generic;
using System.Collections.Immutable;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Turbo.Primitives.Action;
using Turbo.Primitives.Furniture.Providers;
using Turbo.Primitives.Furniture.Snapshots;
using Turbo.Primitives.Furniture.Snapshots.StuffData;
using Turbo.Primitives.Inventory.Grains;
using Turbo.Primitives.Inventory.Snapshots;
using Turbo.Primitives.Moderation;
using Turbo.Primitives.Movements;
using Turbo.Primitives.Players;
using Turbo.Primitives.Players.Enums.Wallet;
using Turbo.Primitives.Players.Grains;
using Turbo.Primitives.Players.Grains.Settings;
using Turbo.Primitives.Players.Providers;
using Turbo.Primitives.Players.Snapshots.Settings;
using Turbo.Primitives.Players.Wallet;
using Turbo.Primitives.Plugins.Messages;
using Turbo.Primitives.Rooms;
using Turbo.Primitives.Rooms.Grains;
using Turbo.Primitives.Rooms.Object;
using Turbo.Primitives.Rooms.Snapshots.Furniture;
using Turbo.Primitives.Sound;
using Turbo.Primitives.Sound.Grains;
using Turbo.Primitives.Sound.Snapshots;
using Turbo.Testing;
using Xunit;

namespace Trax.Tests;

/// <summary>
/// A hotel with the plugin, where Alice stands in room 1 with her sound machine (furni 7) and owns
/// cartridges 1 and 2. The hotel's grains answer from the state kept here.
/// </summary>
internal sealed class Workshop : IAsyncDisposable
{
    public const int ROOM = 1;
    public const int MACHINE = 7;
    public const int CHAIR = 8;
    public const int OTHER_MACHINE = 9;

    /// <summary>One beat of cartridge 1's first sample, which lasts one cell.</summary>
    public const string TRACK = "1:1,1:2:0,1:3:0,1:4:0,1:";
    public const string OTHER_TRACK = "1:1,2:2:0,2:3:0,2:4:0,2:";

    private const int MACHINE_DEFINITION = 50;
    private const int CHAIR_DEFINITION = 51;
    private const int DISK_DEFINITION = 1018;

    private static readonly LegacyStuffSnapshot NoStuff = new() { StuffBitmask = 0, Data = "" };

    private readonly Dictionary<int, FurnitureDefinitionSnapshot> _definitions = [];

    private Workshop(TestHotel hotel, TestPlugin plugin)
    {
        Hotel = hotel;
        Plugin = plugin;
        Alice = hotel.Player("Alice").InRoom(ROOM);
    }

    public TestHotel Hotel { get; }
    public TestPlugin Plugin { get; }
    public TestPlayer Alice { get; }

    public List<string> Cartridges { get; } = ["sound_set_2", "sound_set_1", "sound_set_1"];
    public HashSet<string> BadWords { get; } = [];
    public Dictionary<int, string> States { get; } = [];
    public ImmutableArray<SongDiskSnapshot> MachineDisks { get; set; } = [];
    public List<(PlayerId Player, object Request)> MusicRequests { get; } = [];
    public int TraxVolume { get; set; } = 40;
    public static TraxCost[] Price => [new("credits", 25)];

    /// <summary>The hotel's currencies, by name, and what Alice has of each.</summary>
    public Dictionary<string, int> Purse { get; } =
        new(StringComparer.OrdinalIgnoreCase) { ["credits"] = 100, ["duckets"] = 100 };

    public int Credits
    {
        get => Purse["credits"];
        set => Purse["credits"] = value;
    }

    public Dictionary<int, SongSnapshot> Songs { get; } = [];
    public List<(string ExtraData, MovementCause Cause)> Disks { get; } = [];
    public List<PlayerId> DiskOwners { get; } = [];

    /// <summary>What making a disk answers in place of a disk.</summary>
    public Func<Task<FurnitureItemSnapshot?>>? Granting { get; set; }
    public ChargeRefundResult RefundAnswer { get; set; } = ChargeRefundResult.Refunded;
    public bool RefusesSongs { get; set; }
    public TaskCompletionSource? ChargeGate { get; set; }
    public int Charges { get; private set; }

    public static CancellationToken Ct => TestContext.Current.CancellationToken;

    public static async Task<Workshop> OpenAsync()
    {
        var hotel = TestHotel.Create();
        var workshop = new Workshop(hotel, await hotel.LoadAsync<TraxPlugin>(ct: Ct));

        workshop.Furnish();

        return workshop;
    }

    public ValueTask DisposeAsync() => Hotel.DisposeAsync();

    public async Task<T> SendAsync<T>(TestPlayer player, IPluginMessage message)
    {
        await player.SendsAsync(message, Ct);

        return player.Received.OfType<T>().Last();
    }

    public Task<OpenedMessage> OpenedAsync() =>
        SendAsync<OpenedMessage>(Alice, new OpenMessage(MACHINE));

    /// <summary>Saves a new project of Alice's and answers its id.</summary>
    public async Task<int> SavedAsync(string name = "Song", string track = TRACK) =>
        (
            await SendAsync<ProjectsMessage>(
                Alice,
                new SaveMessage(MACHINE, 0, name, [1, 0, 0, 0], track)
            )
        ).SavedId;

    public async Task RefusedAsync(TestPlayer player, IPluginMessage message, string reason)
    {
        var before = player.Received.OfType<RefusedMessage>().Count();
        var refused = await SendAsync<RefusedMessage>(player, message);

        Assert.Equal(before + 1, player.Received.OfType<RefusedMessage>().Count());
        Assert.Equal(reason, refused.Reason);
    }

    private void Furnish()
    {
        Define(MACHINE_DEFINITION, "sound_machine*3");
        Define(CHAIR_DEFINITION, "chair_plasto");
        Define(DISK_DEFINITION, "song_disk");

        foreach (var pack in Enumerable.Range(1, 81))
            Define(200 + pack, $"sound_set_{pack}", $"Cartridge {pack}");

        var host = Hotel.Host;

        host.Answer<IFurnitureDefinitionProvider>(
            nameof(IFurnitureDefinitionProvider.TryGetDefinition),
            x => _definitions.GetValueOrDefault((int)x.Args[0]!)
        );
        host.Answer<IFurnitureDefinitionProvider>(
            nameof(IFurnitureDefinitionProvider.TryGetDefinitionByName),
            x => _definitions.Values.FirstOrDefault(y => y.Name == (string)x.Args[0]!)
        );
        host.Answer<ICurrencyTypeProvider>(
            nameof(ICurrencyTypeProvider.TryGetCurrencyKindByName),
            x =>
            {
                var name = (string)x.Args[0]!;

                x.Args[1] = Purse.ContainsKey(name) ? KindOf(name) : default(CurrencyKind);

                return Purse.ContainsKey(name);
            }
        );
        host.Answer<ICurrencyTypeProvider>(
            nameof(ICurrencyTypeProvider.GetEnabledCurrencyNames),
            _ => Purse.Keys
        );
        host.Answer<IWordFilter>(
            nameof(IWordFilter.IsClean),
            x => !BadWords.Contains((string)x.Args[0]!)
        );
        host.Answer<IPlayerSettingsGrain>(
            nameof(IPlayerSettingsGrain.GetSettingsAsync),
            _ => Task.FromResult(Settings())
        );
        host.Answer<IRoomGrain>(
            nameof(IRoomGrain.GetFloorItemSnapshotByIdAsync),
            x => Task.FromResult(FloorItem((RoomObjectId)x.Args[0]!))
        );
        host.Answer<IRoomGrain>(
            nameof(IRoomGrain.GetFloorItemSnapshotsAsync),
            _ =>
                Task.FromResult(
                    new[] { MACHINE, OTHER_MACHINE, CHAIR }
                        .Select(id => FloorItem(id)!)
                        .ToImmutableArray()
                )
        );
        host.Answer<IRoomGrain>(
            nameof(IRoomGrain.InteractWithMusicPlayerAsync),
            x =>
            {
                MusicRequests.Add((((ActionContext)x.Args[0]!).PlayerId, x.Args[1]!));

                return Task.FromResult(true);
            }
        );
        host.Answer<IJukeboxGrain>(
            nameof(IJukeboxGrain.GetDisksAsync),
            _ => Task.FromResult(MachineDisks)
        );
        host.Answer<IInventoryGrain>(
            nameof(IInventoryGrain.GetAllItemSnapshotsAsync),
            _ => Task.FromResult(Cartridges.Select(Item).ToImmutableArray())
        );
        host.Answer<IInventoryGrain>(nameof(IInventoryGrain.GrantFurnitureAsync), Grant);
        host.Answer<IPlayerWalletGrain>(nameof(IPlayerWalletGrain.ChargeAsync), Charge);
        host.Answer<IPlayerWalletGrain>(nameof(IPlayerWalletGrain.RefundChargeAsync), _ => Refund());
        host.Answer<ISongDirectoryGrain>(
            nameof(ISongDirectoryGrain.GetSongsAsync),
            x =>
                Task.FromResult(
                    ((ImmutableArray<int>)x.Args[0]!)
                        .Where(Songs.ContainsKey)
                        .Select(id => Songs[id])
                        .ToImmutableArray()
                )
        );
        host.Answer<ISongDirectoryGrain>(
            nameof(ISongDirectoryGrain.CreateSongAsync),
            x =>
                Task.FromResult(
                    RefusesSongs
                        ? SongEditResult.Refused("No.")
                        : Keep(Songs.Keys.DefaultIfEmpty(0).Max() + 1, (SongDraft)x.Args[0]!)
                )
        );
        host.Answer<ISongDirectoryGrain>(
            nameof(ISongDirectoryGrain.UpdateSongAsync),
            x =>
                Task.FromResult(
                    Songs.ContainsKey((int)x.Args[0]!)
                        ? Keep((int)x.Args[0]!, (SongDraft)x.Args[1]!)
                        : SongEditResult.Missing()
                )
        );
        host.Answer<ISongDirectoryGrain>(
            nameof(ISongDirectoryGrain.DeleteSongAsync),
            x =>
            {
                Songs.Remove((int)x.Args[0]!);

                return Task.FromResult(SongEditResult.Done(null));
            }
        );
    }

    private SongEditResult Keep(int id, SongDraft draft) =>
        SongEditResult.Done(
            Songs[id] = new SongSnapshot
            {
                Id = id,
                Code = draft.Code ?? "",
                Name = draft.Name,
                Author = draft.Author,
                Track = draft.Track,
                LengthSeconds = draft.LengthSeconds,
                IsOfficial = draft.IsOfficial,
            }
        );

    private static CurrencyKind KindOf(string currency) =>
        currency.Equals("credits", StringComparison.OrdinalIgnoreCase)
            ? CurrencyKind.Credits
            : CurrencyKind.ActivityPoints(0);

    private async Task<WalletDebitResult> ChargeNow(List<WalletDebitRequest> price)
    {
        if (ChargeGate is { } gate)
            await gate.Task;

        var taken = price.ToDictionary(
            x => Purse.Keys.Single(name => KindOf(name) == x.CurrencyKind),
            x => x.Amount
        );

        foreach (var (currency, amount) in taken)
            if (Purse[currency] < amount)
                return WalletDebitResult.InsufficientBalance(
                    new WalletDebitFailure { CurrencyKind = KindOf(currency), Amount = amount }
                );

        Charges++;
        _lastPrice = taken;

        foreach (var (currency, amount) in taken)
            Purse[currency] -= amount;

        return WalletDebitResult.Success() with
        {
            ChargeOpened = true,
        };
    }

    private Dictionary<string, int> _lastPrice = [];

    private Task<WalletDebitResult> Charge(StandInCall call) =>
        ChargeNow((List<WalletDebitRequest>)call.Args[0]!);

    private Task<ChargeRefundResult> Refund()
    {
        if (RefundAnswer == ChargeRefundResult.Refunded)
            foreach (var (currency, amount) in _lastPrice)
                Purse[currency] += amount;

        return Task.FromResult(RefundAnswer);
    }

    private Task<FurnitureItemSnapshot?> Grant(StandInCall call)
    {
        if (Granting is not null)
            return Granting();

        Assert.Equal(DISK_DEFINITION, (int)call.Args[0]!);
        Disks.Add(((string)call.Args[1]!, (MovementCause)call.Args[2]!));
        DiskOwners.Add(new PlayerId(Convert.ToInt32(call.Key)));

        return Task.FromResult<FurnitureItemSnapshot?>(Item("song_disk"));
    }

    private RoomFloorItemSnapshot? FloorItem(RoomObjectId id)
    {
        if (id.Value is not (MACHINE or OTHER_MACHINE or CHAIR))
            return null;

        var definition = id.Value == CHAIR ? CHAIR_DEFINITION : MACHINE_DEFINITION;

        return new RoomFloorItemSnapshot
        {
            ObjectId = id,
            OwnerId = Alice.Id,
            OwnerName = Alice.Name,
            DefinitionId = definition,
            SpriteId = definition,
            X = 0,
            Y = 0,
            Z = default,
            Rotation = default,
            StackHeight = default,
            StuffData = NoStuff with { Data = States.GetValueOrDefault(id.Value, "0") },
            ExtraData = "",
            UsagePolicy = default,
        };
    }

    private FurnitureItemSnapshot Item(string name) =>
        new()
        {
            ItemId = 1,
            SpriteId = 1,
            OwnerId = Alice.Id,
            OwnerName = Alice.Name,
            Definition = _definitions.Values.First(x => x.Name == name),
            StuffData = NoStuff,
            ExtraData = "",
            SecondsToExpiration = -1,
            HasRentPeriodStarted = false,
            RoomId = RoomId.Invalid,
        };

    private void Define(int id, string name, string? publicName = null) =>
        _definitions[id] = new FurnitureDefinitionSnapshot
        {
            Id = id,
            SpriteId = id,
            Name = name,
            PublicName = publicName,
            ProductType = default,
            FurniCategory = default,
            LogicName = "default",
            TotalStates = 1,
            Width = 1,
            Length = 1,
            StackHeight = default,
            CanStack = false,
            CanWalk = false,
            CanSit = false,
            CanLay = false,
            CanRecycle = false,
            CanTrade = true,
            CanGroup = true,
            CanSell = true,
            UsagePolicy = default,
            ExtraData = null,
        };

    private PlayerSettingsSnapshot Settings() =>
        new()
        {
            GenericVolume = 100,
            FurniVolume = 100,
            TraxVolume = TraxVolume,
            RoomInvitesIgnored = false,
            RoomCameraFollowDisabled = false,
            UIFlags = default,
            ChatStyleId = 0,
            ChatFontSize = default,
            ChatMode = default,
            ChatBubbleWidth = default,
            ChatScrollSpeed = default,
            WiredMenuButton = false,
            WiredInspectButton = false,
            WiredPlayTestMode = false,
            WiredVariableSyntaxMode = 0,
            WiredWhisperDisabled = false,
            WiredShowAllNotifications = false,
            WiredUIStyle = "",
            OnlineIndicatorPreference = 0,
            HomeRoomId = RoomId.Invalid,
            NavigatorWindowX = 0,
            NavigatorWindowY = 0,
            NavigatorWindowWidth = 0,
            NavigatorWindowHeight = 0,
            NavigatorLeftPaneHidden = false,
            NavigatorResultsMode = default,
            FriendRequestsDisabled = false,
            ProfileHidden = false,
            WiredVolume = 100,
            KeyboardLayout = default,
            GroupInvitationMode = default,
        };
}
