import { useApi } from '@nitrodevco/client-module-sdk';

import { type Cost, NOT_ENOUGH, type Refused } from './messages.ts';

/** A text of the plugin's gamedata/external_texts.txt. */
export const text = (key: string, replacements?: Record<string, string>): string => useApi().texts.get(`trax.${key}`, key, replacements);

/** A currency by the hotel's name for it, which shows as it is without a text of its own. */
const currencyText = (currency: string, form = ''): string => useApi().texts.get(`trax.currency.${currency.toLowerCase()}${form}`, currency);

/** 25 credits and 10 duckets as "25 credits + 10 duckets". */
export const priceText = (price: readonly Cost[]): string => price.map(({ currency, amount }) => `${amount} ${currencyText(currency, (amount === 1) ? '.one' : '')}`).join(' + ');

export const refusalText = ({ reason, detail }: Refused): string => text(`refused.${reason}`, { detail: (reason === NOT_ENOUGH) ? currencyText(detail) : detail });

/** 75 as 1:15. */
export const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
