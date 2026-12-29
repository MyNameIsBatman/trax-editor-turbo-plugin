import { TemplateWindow } from '@nitrodevco/client-module-sdk/theme';
import { useState } from 'react';

import { text } from './texts.ts';

export interface NamePanelProps {
    name: string;
    onSave: (name: string) => void;
    close: () => void;
}

/** Asks for the song's name before saving it. */
export const NamePanel = ({ name: saved, onSave, close }: NamePanelProps) => {
    const [ name, setName ] = useState(saved);

    const save = () => {
        if (!name.trim()) return;

        close();
        onSave(name.trim());
    };

    return (
        <TemplateWindow
            id="trax/windows/name"
            bindings={{
                cover: { onPointerDown: () => undefined },
                question: { caption: text('name.question') },
                name: { caption: name, onChange: setName, onEnter: save },
                yes_text: { caption: text('save') },
                yes_press: { onPointerTap: save },
                no_text: { caption: text('cancel') },
                no_press: { onPointerTap: close },
            }}
        />
    );
};
