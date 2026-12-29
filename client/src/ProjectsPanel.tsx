import { TemplateWindow } from '@nitrodevco/client-module-sdk/theme';
import { useState } from 'react';

import { SONGS } from './layout.ts';
import type { Project } from './messages.ts';
import { clock, text } from './texts.ts';

export interface ProjectsPanelProps {
    projects: readonly Project[];
    /** While the server is at an earlier request. */
    isWaiting: boolean;
    onOpen: (project: Project) => void;
    onBurn: (project: Project) => void;
    onDelete: (project: Project) => void;
    onNew: () => void;
    close: () => void;
}

/** The player's saved songs, the latest first. */
export const ProjectsPanel = ({ projects, isWaiting, onOpen, onBurn, onDelete, onNew, close }: ProjectsPanelProps) => {
    const [ wanted, setPage ] = useState(0);

    const pages = Math.max(1, Math.ceil(projects.length / SONGS.rows));
    // A delete can take the last page away.
    const page = Math.min(wanted, pages - 1);
    const shown = [ ...projects ].reverse().slice(page * SONGS.rows, (page + 1) * SONGS.rows);

    const bindings: Record<string, Record<string, unknown>> = {
        cover: { onPointerDown: () => undefined },
        title: { caption: text('songs') },
        empty: { visible: !projects.length, caption: text('songs.empty') },
        page: { caption: `${page + 1}/${pages}` },
        new_text: { caption: text('songs.new') },
        new_press: { onPointerTap: onNew },
        close_text: { caption: text('songs.close') },
        close_press: { onPointerTap: close },
    };

    const button = (name: string, isShown: boolean, isOn: boolean, caption: string, run: () => void, tooltip?: string) => {
        bindings[`${name}_on`] = { visible: isShown && isOn };
        bindings[`${name}_off`] = { visible: isShown && !isOn };
        bindings[`${name}_text`] = { visible: isShown, caption };
        bindings[name] = { visible: isShown, tooltip, onPointerTap: isOn ? run : undefined };
    };

    button('previous', pages > 1, page > 0, '<', () => setPage(page - 1));
    button('next', pages > 1, page < pages - 1, '>', () => setPage(page + 1));

    for (let row = 0; row < SONGS.rows; row++) {
        const project = shown[row];
        const isShown = !!project;

        bindings[`song_${row}`] = { visible: isShown, caption: project?.name ?? '' };
        bindings[`length_${row}`] = { visible: isShown, caption: project ? clock(project.lengthSeconds) : '' };
        button(`open_${row}`, isShown, true, text('songs.open'), () => onOpen(project));
        button(`burn_${row}`, isShown, !isWaiting && !project?.blocked, text('songs.burn'), () => onBurn(project), project?.blocked ? text('refused.blocked') : undefined);
        button(`delete_${row}`, isShown, !isWaiting, text('songs.delete'), () => onDelete(project));
    }

    return <TemplateWindow id="trax/windows/songs" bindings={bindings} />;
};
