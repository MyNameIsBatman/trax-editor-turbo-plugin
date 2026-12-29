# Trax Editor

A Turbo Cloud plugin that puts the sound machines' song editor in the game, in the classic window or a modern one. Players compose with the cartridges (`sound_set_<n>`) in their inventory, save their songs and burn a `song_disk`, which plays in the jukebox.

**Classic view**

![The classic Trax Editor window, with four cartridges inserted and a song on the timeline](docs/classic.png)

**Modern view**

![The modern Trax Editor window, with the same song](docs/modern.png)

## For players

1. In a room with a sound machine of yours, double-click it, or click it and choose **Trax Editor**. The double click also turns the machine's music on or off, as always.
2. Click a cartridge to insert it, a sound to pick it up and the timeline to place it. With no sound in hand, clicking a block deletes it; in the modern view, clicking an empty cell moves the needle there.
3. **Save** keeps the song. **Open** lists the saved songs, with **Burn** to make the disk.

A song takes all of the player's cartridges. In the classic window, with more than 4, the arrows below them show the others.

The **Modern view** and **Classic view** buttons switch windows without losing the song. The choice is each player's own and stays in their browser; the classic one is the default.

While the editor is open, the machine looks turned on only to the player composing. A machine with disks in it, or in a room where another machine is playing, stays as it is, because turning it on would change the music that player hears.

The preview plays at the player's **Music** volume, the same as the jukebox's, and follows the slider as it moves.

To move the window, drag it by its title bar; the classic one, by any free part. Leaving the room closes the editor. What was not saved stays in the browser and comes back the next time it opens.

## Configure

On the panel's Settings page, under `Trax`:

| Key | Default | What it is |
| --- | --- | --- |
| `Trax:DiskPrices` | `{ "credits": 25 }` | The disk's price, by currency; `{}` for free |
| `Trax:MaxProjects` | 20 | Saved songs per player |
| `Trax:MaxSongSeconds` | 300 | The longest a song can be, in seconds |

A new song length applies the next time a player opens the editor. Disks already burned keep playing whole; a saved project longer than the limit has to be shortened before it can be saved or burned again.

The price can be in any currency of the hotel and combine several: with `{ "credits": 25, "duckets": 10 }`, each disk costs 25 credits and 10 duckets. If the player is short of one of them, nothing is charged. The names are those in the `currency_types` table. With a name that is not in it, no disk is sold, and the server log says which ones exist.

Players see each currency's name from the text `trax.currency.<name>`, and `trax.currency.<name>.one` for a single unit. A currency without these texts shows its name from the table.

The `trax.*` texts can be changed in the panel, under External texts.

The sounds come from `flash.dynamic.download.url` + `flash.dynamic.download.samples.template`, the same variables as the jukebox's. In a hotel that uses the files at images.nitrodev.co, the template is `sounds/sound_machine_sample_%typeid%.mp3`; with `mp3/` in place of `sounds/`, nothing plays.

## Permissions

| Node | Allows |
| --- | --- |
| `plugin.trax.view` | Seeing the **Trax songs** page: the burned songs and, on opening one, its track text and the cartridges it uses |
| `plugin.trax.silence` | Disabling and enabling a song |
| `plugin.trax.burn` | Giving players disks for free: **Burn a disk**, under the songs, makes a new song from its track text, by any author, and **Send a disk** on a song's page sends one more of that song |

Disabling a song replaces its name and sound on all of its disks and stops that project from being burned again. Anyone who already loaded the song only stops hearing it when they reload the client.

**Trax songs**

![The panel's Trax songs page, with the burned songs and the Burn a disk form](docs/panel-songs.png)

**A song's page**

![A song's page in the panel, with its track, its cartridges, the Send a disk form and the Disable button](docs/panel-song.png)

## Install

1. Back up the database, also before updating. The plugin creates and updates the `trax_projects` and `trax_burns` tables by itself:

   ```sh
   mariadb-dump --single-transaction <database> > backup.sql
   ```

2. Copy the `dist/trax` folder to the hotel's plugin folder (`Turbo:Plugin:PluginFolderPath`), as `trax`, readable by the server's user. In the local test hotel, it is `/srv/turbo/server/.deploy/shared/plugins/trax`, inside the `turbo-try` container.
3. The external variable `client.modules.hosts` must contain the origin that serves the plugins. In the local hotel: `["http://hotel.localhost:8080"]`. Without it the client refuses the module and the button does not appear.
4. In the panel, under Plugins, click **Rescan** and reload the client.

The hotel needs the `song_disk` and `sound_set_<n>` furniture.

## Uninstall

Turn the plugin off in the panel and delete the `trax` folder. The tables stay in the database, and disks already burned keep playing.

## Develop

`scripts/box.sh` runs a command on a copy of this folder in the build container, which has .NET 11 and the hotel's SDK:

```sh
scripts/box.sh npm run check              # compiles the server as the hotel does
scripts/box.sh npm run typecheck          # client types
scripts/box.sh npm test                   # server and client tests
scripts/box.sh --out dist npm run package # builds dist/trax and the package
```

- `server/`: messages, projects, burning, moderation and reading the song format. `server/Database/Migrations` is generated by `npm run make migration <Name>`.
- `client/src/`: the editor's state (`useTraxEditor.ts`), the two views (`ClassicView.tsx` and `ModernView.tsx`) and the preview.
- `scripts/draw-art.mjs` draws the classic view's art and `scripts/build-window.mjs` writes its windows, from `client/src/layout.ts`. For the modern one they are `scripts/draw-modern.mjs` and `scripts/build-modern.mjs`, from `client/src/modernLayout.ts`.
- `scripts/measure-samples.mjs` measures the sounds and writes `server/SampleBars.cs` and `client/src/samples.json`.

## License

[MIT](LICENSE)
