import { TemplateWindow } from '@nitrodevco/client-module-sdk/theme';
import { useState } from 'react';

import { text } from './texts.ts';
import type { Asked, Subject } from './useTraxEditor.ts';

interface NameProps {
    /** Asks for a song's name, this one at first, in place of a question. */
    name: string;
    onSave: (name: string) => void;
}

export type ModernDialogProps = (Asked | NameProps) & { close: () => void };

/** What heads a question, and what its yes says; a red one throws something away. */
const wordsOf = (about: Subject | undefined): { title: string; yes: string; isRed?: boolean } => {
    switch (about) {
        case 'close': return { title: text('dialog.unsaved'), yes: text('dialog.close'), isRed: true };
        case 'discard': return { title: text('dialog.unsaved'), yes: text('dialog.continue'), isRed: true };
        case 'trash': return { title: text('dialog.trash'), yes: text('dialog.trash.yes'), isRed: true };
        case 'slot': return { title: text('slot.remove'), yes: text('dialog.slot.yes'), isRed: true };
        case 'delete': return { title: text('dialog.delete'), yes: text('dialog.delete.yes'), isRed: true };
        case 'burn': return { title: text('songs.disk'), yes: text('songs.burn') };
        default: return { title: text('title'), yes: text('yes') };
    }
};

/** A question, a notice or the song's name, over the modern window. */
export const ModernDialog = (props: ModernDialogProps) => {
    const { close } = props;
    const naming = ('onSave' in props) ? props : undefined;
    const asked = ('message' in props) ? props : undefined;
    const [ name, setName ] = useState(naming?.name ?? '');
    const { title, yes, isRed } = naming ? { title: text('dialog.save'), yes: text('save') } : wordsOf(asked?.about);
    const isAnswered = !!naming || !!asked?.onYes;

    const accept = () => {
        if (naming && !name.trim()) return;

        close();
        naming?.onSave(name.trim());
        asked?.onYes?.();
    };

    return (
        <TemplateWindow
            id="trax/windows/modern_dialog"
            bindings={{
                cover: { onPointerDown: () => undefined },
                dialog: { caption: title },
                dismiss: { onPointerTap: close },
                question: { visible: !naming, caption: asked?.message ?? '' },
                field: { visible: !!naming },
                field_label: { caption: text('name.question') },
                name: { caption: name, onChange: setName, onEnter: accept },
                yes_green: { visible: isAnswered && !isRed, caption: yes, disabled: !!naming && !name.trim(), onPointerTap: accept },
                yes_red: { visible: isAnswered && !!isRed, caption: yes, onPointerTap: accept },
                no: { visible: isAnswered, caption: text('cancel'), onPointerTap: close },
                ok: { visible: !isAnswered, caption: text('ok'), onPointerTap: close },
            }}
        />
    );
};
