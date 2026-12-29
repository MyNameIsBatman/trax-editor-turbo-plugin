import { useApi } from '@nitrodevco/client-module-sdk';
import { useEffect, useState } from 'react';

import { ClassicView } from './ClassicView.tsx';
import { CLASSIC_TIMELINE } from './layout.ts';
import { EDITING, type Opened } from './messages.ts';
import { MODERN_TIMELINE } from './modernLayout.ts';
import { ModernView } from './ModernView.tsx';
import { useTraxEditor } from './useTraxEditor.ts';
import { createViewChoice, type View } from './viewChoice.ts';

export interface TraxEditorProps {
    opened: Opened;
    close: () => void;
}

/** The editor in the look its player chose; the song stays as it is when they change it. */
export const TraxEditorWindow = ({ opened, close }: TraxEditorProps) => {
    const api = useApi();
    const [ choice ] = useState(() => createViewChoice(() => localStorage, api.state.get().user.id));
    const [ view, setView ] = useState(choice.read);
    const editor = useTraxEditor(opened, close, (view === 'modern') ? MODERN_TIMELINE : CLASSIC_TIMELINE);

    // The machine looks on, to this player alone, while its editor is open.
    useEffect(() => {
        const { itemId } = opened;

        api.messages.send(EDITING, { itemId, isOpen: true });

        return () => api.messages.send(EDITING, { itemId, isOpen: false });
    }, [ api, opened.itemId ]);

    const show = (next: View) => {
        choice.keep(next);
        setView(next);
    };

    return (view === 'modern')
        ? <ModernView editor={editor} switchView={() => show('classic')} />
        : <ClassicView editor={editor} switchView={() => show('modern')} />;
};
