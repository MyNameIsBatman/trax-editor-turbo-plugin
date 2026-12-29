using System.Linq;
using Xunit;

namespace Trax.Tests;

public sealed class TrackCodecTests
{
    // Samples 1 and 2 are cartridge 1's, 737 is cartridge 80's.
    private static readonly int One = Samples.Bars(1);
    private static readonly int LongSample = Enumerable.Range(1, 648).First(x => Samples.Bars(x) == 4);

    [Fact]
    public void Samples_belong_to_their_cartridge()
    {
        Assert.Equal(1, Samples.PackOf(9));
        Assert.Equal(2, Samples.PackOf(10));
        Assert.Equal(72, Samples.PackOf(648));
        Assert.Equal(80, Samples.PackOf(737));
        Assert.Equal(81, Samples.PackOf(754));
        Assert.Equal(0, Samples.PackOf(649));
        Assert.Equal(0, Samples.PackOf(0));
        Assert.Equal(0, Samples.Bars(9999));
        Assert.Contains(80, Samples.Packs);
        Assert.DoesNotContain(73, Samples.Packs);
    }

    [Fact]
    public void An_editors_track_is_read_with_its_cartridges_and_length()
    {
        var track = $"1:0,3;1,{One}:2:737,{Samples.Bars(737)}:";

        Assert.True(TrackCodec.TryRead(track, 150, out var info, out var error));
        Assert.Equal(TrackError.None, error);
        Assert.Equal([1, 80], info!.Packs);
        Assert.Equal(3 + One, info.Cells);
        Assert.Equal(8, info.LengthSeconds);
        Assert.Equal($"1:0,3;1,1:2:737,{Samples.Bars(737)};0,{4 - Samples.Bars(737)}:3:0,4:4:0,4:", info.Track);
    }

    [Fact]
    public void The_same_music_is_the_same_track_however_it_is_written()
    {
        TrackCodec.TryRead("1:0,1;0,2;1,2:2:0,9:", 150, out var a, out _);
        TrackCodec.TryRead("2:0,1:1:0,3;1,1;1,1;0,4:", 150, out var b, out _);

        Assert.Equal("1:0,3;1,1;1,1:2:0,5:3:0,5:4:0,5:", a!.Track);
        Assert.Equal(a.Track, b!.Track);
    }

    [Theory]
    [InlineData("", TrackError.Empty)]
    [InlineData("1:0,4:", TrackError.Empty)]
    [InlineData("1:1,1", TrackError.Malformed)]
    [InlineData("1:1:", TrackError.Malformed)]
    [InlineData("1:1,1;:", TrackError.Malformed)]
    [InlineData("5:1,1:", TrackError.Malformed)]
    [InlineData("1:1,1:1:1,1:", TrackError.Malformed)]
    [InlineData("1:1,-1:", TrackError.Malformed)]
    [InlineData("1:1,0:", TrackError.Malformed)]
    [InlineData("1:1,99999999999:", TrackError.Malformed)]
    [InlineData("1:1,1:meta,1;c,1", TrackError.Malformed)]
    [InlineData("1:649,1:", TrackError.UnknownSample)]
    [InlineData("1:9999,1:", TrackError.UnknownSample)]
    [InlineData("1:0,150;1,1:", TrackError.TooLong)]
    [InlineData("1:0,2147483647;1,2147483647:", TrackError.TooLong)]
    public void What_no_editor_writes_is_refused(string track, TrackError expected)
    {
        Assert.False(TrackCodec.TryRead(track, 150, out var info, out var error));
        Assert.Null(info);
        Assert.Equal(expected, error);
    }

    [Fact]
    public void A_sample_cut_short_is_refused()
    {
        Assert.False(TrackCodec.TryRead($"1:{LongSample},3:", 150, out _, out var error));
        Assert.Equal(TrackError.WrongLength, error);
    }

    [Fact]
    public void A_song_may_be_as_long_as_the_hotel_allows()
    {
        Assert.True(TrackCodec.TryRead("1:0,149;1,1:", 150, out var info, out _));
        Assert.Equal(300, info!.LengthSeconds);
    }

    [Fact]
    public void A_huge_text_is_refused_unread()
    {
        Assert.False(TrackCodec.TryRead(new string('1', 32_768), 150, out _, out var error));
        Assert.Equal(TrackError.TooBig, error);
    }

    [Theory]
    [InlineData("1:1,2147483647:")]
    [InlineData("1:1,8000:2:1,8000:")]
    public void A_song_with_more_sounds_than_a_packet_carries_is_refused(string track)
    {
        Assert.False(TrackCodec.TryRead(track, int.MaxValue, out _, out var error));
        Assert.Equal(TrackError.TooBig, error);
    }

    [Fact]
    public void A_song_of_hours_is_read()
    {
        Assert.True(TrackCodec.TryRead("1:0,3599;1,1:", 3600, out var info, out _));
        Assert.Equal(3600, info!.Cells);
    }
}
