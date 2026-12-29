import { type ClientModuleWindowProps, defineModule } from '@nitrodevco/client-module-sdk';
import { Frame } from '@nitrodevco/client-module-sdk/theme';

import { closeAudio } from './audio.ts';
import { Dialog } from './Dialog.tsx';
import { WINDOW as SIZE } from './layout.ts';
import { isSoundMachine } from './machines.ts';
import { OPEN, OPENED, type Opened, REFUSED, type Refused, USED, type Used } from './messages.ts';
import { refusalText, text } from './texts.ts';
import { TraxEditorWindow } from './TraxEditorWindow.tsx';

const WINDOW = 'editor';
const NOTICE = 'notice';

const Editor = ({ params, close }: ClientModuleWindowProps) => <TraxEditorWindow opened={params.opened as Opened} close={close} />;

/** Why the editor did not open. */
const Notice = ({ params, close }: ClientModuleWindowProps) => (
    <Frame id="trax-notice" variant="none" centered resizeDirection="none" onClose={close} layout={{ width: SIZE.width, height: SIZE.height }}>
        <Dialog message={refusalText(params.refused as Refused)} close={close} />
    </Frame>
);

export default defineModule({
    activate(api) {
        let machine: number | undefined;
        let isOpening = false;

        const open = (itemId: number) => {
            isOpening = true;
            api.messages.send(OPEN, { itemId });
        };

        api.windows.register(WINDOW, Editor);
        api.windows.register(NOTICE, Notice);
        api.contextMenu.add({
            id: 'edit',
            menu: 'furni',
            label: text('menu'),
            when: furni => isSoundMachine(furni.type),
            onClick: furni => open(furni.id),
        });
        api.messages.on(USED, data => open((data as unknown as Used).itemId));
        api.messages.on(OPENED, (data) => {
            // The player left the room before the answer came.
            if (!isOpening) return;

            const opened = data as unknown as Opened;

            isOpening = false;
            machine = opened.itemId;
            api.windows.open(WINDOW, { opened });
        });
        api.messages.on(REFUSED, (refused) => {
            if (!isOpening) return;

            isOpening = false;
            api.windows.open(NOTICE, { refused });
        });
        api.events.on('room.left', () => {
            isOpening = false;
            api.windows.close(WINDOW);
        });
        api.events.on('room.furni.removed', (furni) => {
            if (furni.id === machine) api.windows.close(WINDOW);
        });
    },
    deactivate: closeAudio,
});
