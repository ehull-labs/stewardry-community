import type { SettingsStore } from './SettingsStore';

export interface IOptionDTO {
  key: string;
  value: string;
  group: string;
}

export interface ISettingsDTO {
  options: IOptionDTO[];
}

export const SETTINGS_PROVIDER = 'SETTINGS';

/**
 * `settings.onSaving`: the options about to be saved, checked and normalised,
 * and the store before they are applied. A subscriber may set more options
 * on the store; they are saved with the rest.
 */
export interface ISettingsSavingPayload {
  options: IOptionDTO[];
  settingsStore: SettingsStore;
}

export enum PreferencesAction {
  Mutate = 'Mutate',
}
