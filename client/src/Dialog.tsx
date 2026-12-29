import { TemplateWindow } from '@nitrodevco/client-module-sdk/theme';

import { text } from './texts.ts';

export interface DialogProps {
    message: string;
    /** What yes does; a dialog without it only says something. */
    onYes?: () => void;
    close: () => void;
}

/** A question, or a notice, over the window. */
export const Dialog = ({ message, onYes, close }: DialogProps) => (
    <TemplateWindow
        id="trax/windows/dialog"
        bindings={{
            cover: { onPointerDown: () => undefined },
            question: { caption: message },
            yes: { visible: !!onYes },
            yes_text: { caption: text('yes') },
            yes_press: {
                onPointerTap: () => {
                    close();
                    onYes?.();
                },
            },
            no: { visible: !!onYes },
            no_text: { caption: text('no') },
            no_press: { onPointerTap: close },
            ok: { visible: !onYes },
            ok_text: { caption: text('ok') },
            ok_press: { onPointerTap: close },
        }}
    />
);
